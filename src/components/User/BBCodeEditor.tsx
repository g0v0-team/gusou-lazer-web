import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  AlignCenter,
  AudioLines,
  Bold,
  Check,
  ChevronRight,
  ChevronUp,
  Code,
  Eye,
  EyeClosed,
  Heading,
  HelpCircle,
  Image,
  Info,
  Italic,
  Link,
  List,
  ListCollapse,
  Mail,
  Map,
  Palette,
  Pencil,
  Quote,
  Strikethrough,
  Type,
  Underline,
  User,
  Video,
} from 'lucide-react';
import LoadingSpinner from '../UI/LoadingSpinner';
import AnchoredPopover from '../UI/AnchoredPopover';
import { formatBBCodeIssue, parseBBCode } from '../../utils/bbcodeParser';
import BBCodeRenderer from '../BBCode/BBCodeRenderer';
import BBCodeColorPicker from './BBCodeColorPicker';
import BBCodeHelpPanel from './BBCodeHelpPanel';

/** 编辑 / 预览 / 帮助：工具栏右侧唯一的视图开关，同时决定右栏是否出现 */
export type BBCodeView = 'edit' | 'preview' | 'help';

export interface BBCodeViewState {
  value: BBCodeView;
  onChange: (view: BBCodeView) => void;
}

interface BBCodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  maxLength?: number;
  disabled?: boolean;
  /** 受控视图状态；不传时按「编辑」处理 */
  view?: BBCodeViewState;
}

/** 本地校验结果：结构错误会挡住保存，参数级问题只是提示 */
interface LocalValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  preview: { html: string; raw: string };
}

type ToolGroupKey = 'format' | 'insert' | 'structure';

/** 需要弹出浮层而不是直接插入的工具 */
type ToolPopover = 'color' | 'size';

interface BBCodeTool {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  shortcut?: string;
  group: ToolGroupKey;
  /** 点击后直接执行的插入动作；带 popover 的工具不填 */
  action?: () => void;
  popover?: ToolPopover;
}

const TOOL_GROUP_ORDER: ToolGroupKey[] = ['format', 'insert', 'structure'];

const VIEW_OPTIONS: { key: BBCodeView; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'edit', icon: Pencil },
  { key: 'preview', icon: Eye },
  { key: 'help', icon: HelpCircle },
];

/** 字号档位：value 写进 [size=]，px 只用于浮层里的字号示意 */
const FONT_SIZES = [
  { value: 50, labelKey: 'extraSmall', px: 10 },
  { value: 85, labelKey: 'small', px: 11.5 },
  { value: 100, labelKey: 'normal', px: 13 },
  { value: 150, labelKey: 'large', px: 16 },
  { value: 200, labelKey: 'extraLarge', px: 19 },
] as const;

/** 计数条在接近上限时换色，让「快满了」在余光里也能看见 */
const getCounterTone = (ratio: number): string => {
  if (ratio >= 0.95) return 'bg-red-500';
  if (ratio >= 0.8) return 'bg-amber-500';
  return 'bg-osu-pink';
};

/** `ctrl+b` → `Ctrl+B`，只用于 tooltip */
const formatShortcut = (shortcut?: string): string => {
  if (!shortcut) return '';
  const [modifier, key] = shortcut.split('+');
  return `${modifier.charAt(0).toUpperCase()}${modifier.slice(1)}+${(key ?? '').toUpperCase()}`;
};

const BBCodeEditor: React.FC<BBCodeEditorProps> = ({
  value,
  onChange,
  placeholder,
  className = '',
  maxLength = 60000,
  disabled = false,
  view,
}) => {
  const { t } = useTranslation();
  const activeView = view?.value ?? 'edit';

  const defaultPlaceholder = placeholder || t('profile.bbcodeEditor.placeholder');
  const [validationResult, setValidationResult] = useState<LocalValidationResult | null>(null);
  const [validationLoading, setValidationLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [errorsExpanded, setErrorsExpanded] = useState(true);
  const [activePopover, setActivePopover] = useState<ToolPopover | null>(null);
  const [lastColor, setLastColor] = useState('#5CA9E5');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const popoverAnchors = useRef<Record<ToolPopover, HTMLButtonElement | null>>({
    color: null,
    size: null,
  });
  const debounceTimeout = useRef<NodeJS.Timeout | null>(null);

  // 防抖验证：本地解析器同步跑，300ms 内连续输入只解析一次
  const debouncedValidation = useCallback(
    (content: string) => {
      if (debounceTimeout.current) {
        clearTimeout(debounceTimeout.current);
      }

      debounceTimeout.current = setTimeout(() => {
        if (!content.trim()) {
          setValidationResult(null);
          setValidationLoading(false);
          setValidationError(null);
          return;
        }

        try {
          setValidationLoading(true);
          setValidationError(null);

          const localResult = parseBBCode(content);

          setValidationResult({
            valid: localResult.valid,
            errors: localResult.errors.map(formatBBCodeIssue),
            warnings: localResult.warnings,
            preview: {
              html: localResult.html,
              raw: content,
            },
          });
        } catch (error) {
          console.error('BBCode validation error:', error);
          setValidationError(t('profile.bbcodeEditor.validation.networkError'));
          setValidationResult(null);
        } finally {
          setValidationLoading(false);
        }
      }, 300);
    },
    [t]
  );

  useEffect(() => {
    debouncedValidation(value);
    return () => {
      if (debounceTimeout.current) {
        clearTimeout(debounceTimeout.current);
      }
    };
  }, [value, debouncedValidation]);

  // 插入 BBCode 标签的辅助函数
  const insertBBCode = useCallback(
    (openTag: string, closeTag: string, defaultContent: string = '') => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      // 窄视口下切到预览/帮助时编辑区是隐藏的，直接插入会「什么都没发生」，
      // 所以先切回编辑视图再落笔。隐藏状态下 selectionStart 仍然是有效的。
      if (textarea.offsetParent === null) {
        view?.onChange('edit');
      }

      // 保存当前焦点状态
      const wasActive = document.activeElement === textarea;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selectedText = value.substring(start, end);
      const contentToWrap = selectedText || defaultContent;

      const newText =
        value.substring(0, start) + openTag + contentToWrap + closeTag + value.substring(end);

      onChange(newText);

      // 使用requestAnimationFrame确保DOM更新后再设置光标位置
      requestAnimationFrame(() => {
        if (textarea && wasActive) {
          try {
            textarea.focus();
            if (selectedText) {
              textarea.setSelectionRange(
                start + openTag.length,
                start + openTag.length + selectedText.length
              );
            } else {
              textarea.setSelectionRange(
                start + openTag.length,
                start + openTag.length + defaultContent.length
              );
            }
          } catch (error) {
            // 忽略可能的焦点设置错误
            console.debug('Focus restoration failed:', error);
          }
        }
      });
    },
    [value, onChange, view]
  );

  const insertColor = useCallback(
    (color: string) => {
      insertBBCode(`[color=${color}]`, '[/color]', t('profile.bbcodeEditor.insertText.colorText'));
    },
    [insertBBCode, t]
  );

  const insertSize = useCallback(
    (size: number) => {
      insertBBCode(`[size=${size}]`, '[/size]', t('profile.bbcodeEditor.insertText.text'));
    },
    [insertBBCode, t]
  );

  // 工具栏配置：顺序即渲染顺序，group 只用来决定分组的间距
  const tools: BBCodeTool[] = useMemo(
    () => [
      {
        id: 'bold',
        icon: Bold,
        label: t('profile.bbcodeEditor.toolbar.bold'),
        shortcut: 'ctrl+b',
        group: 'format',
        action: () => insertBBCode('[b]', '[/b]', t('profile.bbcodeEditor.insertText.bold')),
      },
      {
        id: 'italic',
        icon: Italic,
        label: t('profile.bbcodeEditor.toolbar.italic'),
        shortcut: 'ctrl+i',
        group: 'format',
        action: () => insertBBCode('[i]', '[/i]', t('profile.bbcodeEditor.insertText.italic')),
      },
      {
        id: 'underline',
        icon: Underline,
        label: t('profile.bbcodeEditor.toolbar.underline'),
        shortcut: 'ctrl+u',
        group: 'format',
        action: () => insertBBCode('[u]', '[/u]', t('profile.bbcodeEditor.insertText.underline')),
      },
      {
        id: 'strikethrough',
        icon: Strikethrough,
        label: t('profile.bbcodeEditor.toolbar.strikethrough'),
        group: 'format',
        action: () =>
          insertBBCode('[strike]', '[/strike]', t('profile.bbcodeEditor.insertText.strikethrough')),
      },
      {
        id: 'color',
        icon: Palette,
        label: t('profile.bbcodeEditor.toolbar.color'),
        group: 'format',
        popover: 'color',
      },
      {
        id: 'size',
        icon: Type,
        label: t('profile.bbcodeEditor.toolbar.fontSize'),
        group: 'format',
        popover: 'size',
      },
      {
        id: 'image',
        icon: Image,
        label: t('profile.bbcodeEditor.toolbar.image'),
        group: 'insert',
        action: () => insertBBCode('[img]', '[/img]', 'https://example.com/image.jpg'),
      },
      {
        id: 'link',
        icon: Link,
        label: t('profile.bbcodeEditor.toolbar.link'),
        group: 'insert',
        action: () =>
          insertBBCode(
            '[url=',
            `]${t('profile.bbcodeEditor.insertText.linkText')}[/url]`,
            'https://example.com'
          ),
      },
      {
        id: 'profile',
        icon: User,
        label: t('profile.bbcodeEditor.toolbar.userProfile'),
        group: 'insert',
        action: () =>
          insertBBCode(
            '[profile=',
            `]${t('profile.bbcodeEditor.insertText.username')}[/profile]`,
            '123456'
          ),
      },
      {
        id: 'email',
        icon: Mail,
        label: t('profile.bbcodeEditor.toolbar.email'),
        group: 'insert',
        action: () =>
          insertBBCode(
            '[email=',
            `]${t('profile.bbcodeEditor.insertText.emailLink')}[/email]`,
            'example@example.com'
          ),
      },
      {
        id: 'youtube',
        icon: Video,
        label: t('profile.bbcodeEditor.toolbar.youtube'),
        group: 'insert',
        action: () => insertBBCode('[youtube]', '[/youtube]', 'dQw4w9WgXcQ'),
      },
      {
        id: 'audio',
        icon: AudioLines,
        label: t('profile.bbcodeEditor.toolbar.audio'),
        group: 'insert',
        action: () => insertBBCode('[audio]', '[/audio]', 'https://example.com/audio.mp3'),
      },
      {
        id: 'imagemap',
        icon: Map,
        label: t('profile.bbcodeEditor.toolbar.imagemap'),
        group: 'insert',
        action: () =>
          insertBBCode(
            '[imagemap]\n',
            `\n10.0 10.0 30.0 20.0 https://example.com ${t('profile.bbcodeEditor.insertText.clickToVisit')}\n50.0 30.0 40.0 25.0 # ${t('profile.bbcodeEditor.insertText.infoArea')}\n[/imagemap]`,
            'https://example.com/image.jpg'
          ),
      },
      {
        id: 'quote',
        icon: Quote,
        label: t('profile.bbcodeEditor.toolbar.quote'),
        group: 'structure',
        action: () =>
          insertBBCode('[quote]', '[/quote]', t('profile.bbcodeEditor.insertText.quoteContent')),
      },
      {
        id: 'code',
        icon: Code,
        label: t('profile.bbcodeEditor.toolbar.code'),
        group: 'structure',
        action: () =>
          insertBBCode('[code]', '[/code]', t('profile.bbcodeEditor.insertText.codeContent')),
      },
      {
        id: 'list',
        icon: List,
        label: t('profile.bbcodeEditor.toolbar.list'),
        group: 'structure',
        action: () =>
          insertBBCode(
            '[list]\n[*]',
            `\n[*]${t('profile.bbcodeEditor.insertText.item2')}\n[/list]`,
            t('profile.bbcodeEditor.insertText.item1')
          ),
      },
      {
        id: 'box',
        icon: ListCollapse,
        label: t('profile.bbcodeEditor.toolbar.box'),
        group: 'structure',
        action: () =>
          insertBBCode(
            `[box=${t('profile.bbcodeEditor.insertText.title')}]`,
            '[/box]',
            t('profile.bbcodeEditor.insertText.collapsibleContent')
          ),
      },
      {
        id: 'spoiler',
        icon: EyeClosed,
        label: t('profile.bbcodeEditor.toolbar.spoiler'),
        group: 'structure',
        action: () =>
          insertBBCode(
            '[spoiler]',
            '[/spoiler]',
            t('profile.bbcodeEditor.insertText.spoilerContent')
          ),
      },
      {
        id: 'center',
        icon: AlignCenter,
        label: t('profile.bbcodeEditor.toolbar.center'),
        group: 'structure',
        action: () =>
          insertBBCode('[centre]', '[/centre]', t('profile.bbcodeEditor.insertText.centerText')),
      },
      {
        id: 'heading',
        icon: Heading,
        label: t('profile.bbcodeEditor.toolbar.heading'),
        group: 'structure',
        action: () =>
          insertBBCode('[heading]', '[/heading]', t('profile.bbcodeEditor.insertText.headingText')),
      },
      {
        id: 'notice',
        icon: Info,
        label: t('profile.bbcodeEditor.toolbar.notice'),
        group: 'structure',
        action: () =>
          insertBBCode(
            '[notice]',
            '[/notice]',
            t('profile.bbcodeEditor.insertText.importantNotice')
          ),
      },
    ],
    [insertBBCode, t]
  );

  const groupedTools = useMemo(
    () =>
      TOOL_GROUP_ORDER.map((key) => ({
        key,
        tools: tools.filter((tool) => tool.group === key),
      })).filter((group) => group.tools.length > 0),
    [tools]
  );

  // 工具栏按钮点击处理
  const handleToolClick = useCallback((e: React.MouseEvent, action: () => void) => {
    e.preventDefault();
    e.stopPropagation();
    action();
  }, []);

  // 键盘快捷键处理
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        const tool = tools.find((item) => item.shortcut === `ctrl+${e.key.toLowerCase()}`);
        if (tool?.action) {
          e.preventDefault();
          tool.action();
        }
      }
    },
    [tools]
  );

  const errorCount = validationResult?.errors.length ?? 0;
  const warningCount = validationResult?.warnings.length ?? 0;
  const hasErrors = Boolean(validationResult && !validationResult.valid && errorCount > 0);
  const hasIssues = errorCount > 0 || warningCount > 0;
  const ratio = maxLength > 0 ? Math.min(value.length / maxLength, 1) : 0;

  const renderToolButton = (tool: BBCodeTool) => {
    const isPopoverActive = Boolean(tool.popover && activePopover === tool.popover);

    return (
      <button
        key={tool.id}
        ref={(node) => {
          if (tool.popover) popoverAnchors.current[tool.popover] = node;
        }}
        type="button"
        onClick={(e) => {
          if (tool.popover) {
            e.preventDefault();
            e.stopPropagation();
            setActivePopover(isPopoverActive ? null : tool.popover);
            return;
          }
          if (tool.action) handleToolClick(e, tool.action);
        }}
        disabled={disabled}
        title={tool.shortcut ? `${tool.label} (${formatShortcut(tool.shortcut)})` : tool.label}
        aria-label={tool.label}
        aria-expanded={tool.popover ? isPopoverActive : undefined}
        className={`relative flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
          isPopoverActive
            ? 'bg-osu-pink/12 text-osu-pink'
            : 'text-text-secondary hover:bg-black/[0.05] hover:text-text-primary dark:hover:bg-white/[0.07]'
        }`}
      >
        <tool.icon className="h-5 w-5" />
        {/* 颜色按钮底部带一条当前色，省掉一排常驻色块 */}
        {tool.id === 'color' && (
          <span
            className="absolute bottom-0.5 left-1/2 h-[2px] w-4 -translate-x-1/2 rounded-full"
            style={{ backgroundColor: lastColor }}
          />
        )}
      </button>
    );
  };

  const viewSwitcher = view && (
    // 窄视口下工具栏是可横向滚动的，这里必须是不透明的一层，否则图标会从切换器底下透出来
    <div className="relative z-10 flex flex-shrink-0 items-center bg-card pl-1.5">
      <div className="flex items-center gap-0.5 rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.04]">
        {VIEW_OPTIONS.map(({ key, icon: Icon }) => {
          const active = activeView === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => view.onChange(key)}
              aria-pressed={active}
              title={t(`profile.bbcodeEditor.views.${key}`)}
              className={`flex h-7 items-center gap-1.5 rounded-md px-2 text-sm font-medium transition-colors ${
                active
                  ? 'bg-card text-text-primary shadow-sm dark:bg-white/[0.1] dark:shadow-none'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="hidden sm:inline">{t(`profile.bbcodeEditor.views.${key}`)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const toolbar = (
    <div className="flex flex-shrink-0 items-center gap-1.5 rounded-xl bg-card p-1.5 ring-1 ring-black/[0.04] dark:ring-white/[0.05]">
      <div className="flex min-w-0 flex-1 items-center overflow-x-auto [mask-image:linear-gradient(to_right,#000_calc(100%-18px),transparent)] [scrollbar-width:none] lg:flex-wrap lg:overflow-visible lg:[mask-image:none] [&::-webkit-scrollbar]:hidden">
        {groupedTools.map((group, index) => (
          <div
            key={group.key}
            className={`flex flex-shrink-0 items-center gap-0.5 ${index > 0 ? 'ml-2' : ''}`}
          >
            {group.tools.map(renderToolButton)}
          </div>
        ))}
      </div>
      {viewSwitcher}
    </div>
  );

  const errorList = hasIssues && errorsExpanded && (
    <div
      className={`max-h-28 flex-shrink-0 overflow-y-auto px-3.5 py-2 ${
        errorCount > 0 ? 'bg-red-500/[0.07]' : 'bg-amber-500/[0.08]'
      }`}
      role="status"
    >
      <ul className="list-disc space-y-0.5 pl-4">
        {validationResult?.errors.map((error, index) => (
          <li key={`error-${index}`} className="text-sm text-red-600 dark:text-red-400">
            {error}
          </li>
        ))}
        {warningCount > 0 && errorCount > 0 && (
          <li className="list-none pt-1 text-xs font-medium text-amber-600 dark:text-amber-400">
            {t('profile.bbcodeEditor.validation.warningsTitle')}
          </li>
        )}
        {validationResult?.warnings.map((warning, index) => (
          <li key={`warning-${index}`} className="text-sm text-amber-600 dark:text-amber-400">
            {warning}
          </li>
        ))}
      </ul>
    </div>
  );

  const statusBar = (
    <div className="flex flex-shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-black/[0.02] px-3.5 py-1.5 dark:bg-white/[0.03]">
      <button
        type="button"
        onClick={() => setErrorsExpanded((expanded) => !expanded)}
        disabled={!hasIssues}
        className={`flex min-w-0 items-center gap-1.5 text-sm ${
          hasErrors
            ? 'text-red-600 hover:text-red-700 dark:text-red-400'
            : hasIssues
              ? 'text-amber-600 hover:text-amber-700 dark:text-amber-400'
              : 'cursor-default text-text-muted'
        }`}
        aria-expanded={hasIssues ? errorsExpanded : undefined}
      >
        {validationLoading ? (
          <>
            <LoadingSpinner size="sm" />
            <span>{t('profile.bbcodeEditor.validation.validating')}</span>
          </>
        ) : validationError ? (
          <>
            <AlertCircle className="h-5 w-5 flex-shrink-0" />
            <span className="truncate">{validationError}</span>
          </>
        ) : hasIssues ? (
          <>
            {errorsExpanded ? (
              <ChevronUp className="h-4 w-4 flex-shrink-0" />
            ) : (
              <ChevronRight className="h-4 w-4 flex-shrink-0" />
            )}
            {hasErrors ? (
              <>
                <AlertCircle className="h-5 w-5 flex-shrink-0" />
                <span>
                  {t('profile.bbcodeEditor.validation.errorCount', { count: errorCount })}
                </span>
              </>
            ) : (
              <>
                <Info className="h-5 w-5 flex-shrink-0" />
                <span>
                  {t('profile.bbcodeEditor.validation.warningCount', { count: warningCount })}
                </span>
              </>
            )}
          </>
        ) : validationResult ? (
          <>
            <Check className="h-5 w-5 flex-shrink-0 text-emerald-500" />
            <span>{t('profile.bbcodeEditor.validation.syntaxCorrect')}</span>
          </>
        ) : (
          <>
            <Info className="h-5 w-5 flex-shrink-0" />
            <span>{t('profile.bbcodeEditor.validation.idle')}</span>
          </>
        )}
      </button>

      <div className="flex items-center gap-2">
        <div className="hidden h-1 w-20 overflow-hidden rounded-full bg-black/10 sm:block dark:bg-white/15">
          <div
            className={`h-full rounded-full transition-all ${getCounterTone(ratio)}`}
            style={{ width: `${Math.max(ratio * 100, ratio > 0 ? 2 : 0)}%` }}
          />
        </div>
        <span className="whitespace-nowrap font-mono text-[10.5px] tabular-nums text-text-muted">
          {value.length} / {maxLength}
        </span>
      </div>
    </div>
  );

  const editorBody = (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={handleKeyDown}
      placeholder={defaultPlaceholder}
      disabled={disabled}
      maxLength={maxLength}
      className="min-h-0 w-full flex-1 resize-none bg-transparent p-4 font-mono text-[16px] leading-[1.75] text-text-primary outline-none placeholder:text-text-muted disabled:cursor-not-allowed disabled:opacity-50 sm:p-5 sm:text-[13px] sm:leading-[1.85]"
    />
  );

  const previewPanel = validationLoading ? (
    <div className="flex items-center justify-center gap-2 py-10 text-xs text-text-muted">
      <LoadingSpinner size="sm" />
      <span>{t('profile.bbcodeEditor.preview.generating')}</span>
    </div>
  ) : validationError ? (
    <div className="py-10 text-center text-xs text-red-500 dark:text-red-400">
      {validationError}
    </div>
  ) : validationResult?.preview ? (
    <BBCodeRenderer
      html={validationResult.preview.html}
      className="prose prose-sm max-w-none dark:prose-invert"
    />
  ) : (
    <div className="flex h-full items-center justify-center text-xs text-text-muted">
      {value.trim()
        ? t('profile.bbcodeEditor.preview.generateFailed')
        : t('profile.bbcodeEditor.preview.noContent')}
    </div>
  );

  const surfaceRing = 'ring-1 ring-black/[0.04] dark:ring-white/[0.05]';

  return (
    <div
      className={`flex h-full min-h-0 flex-col gap-2 bg-bg-secondary p-2 sm:gap-2.5 sm:p-3 ${className}`}
    >
      {toolbar}

      <div className="flex min-h-0 flex-1 gap-2 sm:gap-2.5">
        {/* 编辑区：宽视口下即使切到预览/帮助也保留，窄视口才让位 */}
        <section
          className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-card transition-shadow ${surfaceRing} focus-within:ring-osu-pink/25 ${
            activeView === 'edit' ? 'flex' : 'hidden xl:flex'
          }`}
        >
          {editorBody}
          {errorList}
          {statusBar}
        </section>

        {activeView !== 'edit' && (
          <aside
            className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-card ${surfaceRing} xl:w-[400px] xl:flex-none 2xl:w-[440px]`}
          >
            <div className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-3">
              {activeView === 'help' ? <BBCodeHelpPanel /> : previewPanel}
            </div>
          </aside>
        )}
      </div>

      <BBCodeColorPicker
        open={activePopover === 'color'}
        anchor={popoverAnchors.current.color}
        initialColor={lastColor}
        onClose={() => setActivePopover(null)}
        onConfirm={(hex) => {
          setLastColor(hex);
          insertColor(hex);
        }}
      />

      <AnchoredPopover
        open={activePopover === 'size'}
        anchor={popoverAnchors.current.size}
        onClose={() => setActivePopover(null)}
        width={184}
      >
        <div className="p-1">
          {FONT_SIZES.map((size) => (
            <button
              key={size.value}
              type="button"
              onClick={() => {
                insertSize(size.value);
                setActivePopover(null);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            >
              <span
                className="w-7 flex-shrink-0 font-semibold leading-none text-text-secondary"
                style={{ fontSize: size.px }}
              >
                Aa
              </span>
              <span className="text-sm text-text-primary">
                {t(`profile.bbcodeEditor.fontSize.${size.labelKey}`)}
              </span>
              <span className="ml-auto font-mono text-[10px] text-text-muted">{size.value}</span>
            </button>
          ))}
        </div>
      </AnchoredPopover>
    </div>
  );
};

export default BBCodeEditor;
