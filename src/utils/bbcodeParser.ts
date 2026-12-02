/**
 * BBCode Parser for upstream style BBCode
 * 基于官方osu-web BBCodeFromDB.php实现，确保输出与官方网站一致
 */
import { t, type TranslationOptions } from './i18n';

// 用于翻译错误消息的便捷方法
function et(key: string, options?: TranslationOptions): string {
  return t(`${errorMessageNamespace}.${key}`, options);
}

const errorMessageNamespace = 'profile.bbcodeEditor.validation';

/** 结构错误的种类：后端 `validate_bbcode` 能报出来的全部情况 */
export type BBCodeIssueKind =
  | 'closingWithoutOpening'
  | 'mismatchedClosing'
  | 'unclosed'
  | 'onlyQuotes'
  | 'parsing';

export interface BBCodeIssue {
  kind: BBCodeIssueKind;
  /** 出问题的标签名（已转小写） */
  tag?: string;
  /** 栈顶期望的闭合标签 */
  expected?: string;
  /** 解析异常信息 */
  detail?: string;
}

export interface BBCodeParseResult {
  html: string;
  /** 会让后端保存失败的结构错误 */
  errors: BBCodeIssue[];
  /** 后端不校验、仍会保存成功的参数级提示 */
  warnings: BBCodeWarning[];
  valid: boolean;
}

/** 参数级提示的种类：warnings 也要结构化，才能在 Worker 里生成、回主线程再本地化 */
export interface BBCodeWarning {
  kind: 'content' | 'param';
  tag: string;
  /** kind === 'param' 时的参数原值 */
  param?: string;
  /** 校验器给出的原因 key（相对 validation 命名空间），缺失时只报「标签有问题」 */
  reasonKey?: string;
}

/** `escapeHtml` 的替换表，顺序无关，正则一次扫完 */
const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * 参数校验结果。
 *
 * `reasonKey` 存的是 i18n key（相对 `validation` 命名空间）而不是成品文案——
 * 解析要能在 Web Worker 里跑，那里没有 i18n 实例，文案统一留给主线程渲染。
 */
class TagValidationResult {
  success: boolean;
  reasonKey?: string;

  constructor(success: boolean, reasonKey?: string) {
    this.success = success;
    this.reasonKey = reasonKey;
  }
}

export interface BBCodeTag {
  name: string;
  openTag: string;
  closeTag: string;
  hasParam?: boolean;
  paramRequired?: boolean;
  allowNested?: boolean;
  isBlock?: boolean; // 标记是否为块级元素
  validator?: (param?: string, content?: string) => TagValidationResult;
  renderer: (content: string, param?: string) => string;
}

/** 与后端 `BBCodeService._remove_block_quotes` 对齐：去掉 [quote=…]…[/quote] 块 */
const stripBlockQuotes = (text: string): string =>
  text.replace(/\[quote(?:=[^\]]+)?\][\s\S]*?\[\/quote\]/gi, '').trim();

/**
 * 标签结构校验，逐条对齐 g0v0-server 的 `BBCodeService.validate_bbcode`。
 *
 * 后端保存时只认这一份规则：栈式匹配、报错文案、`[*]` 不参与配对。
 * 前端如果只做「能渲染就算对」的正则解析，会放行后端拒绝的内容（嵌套 [list] 里插 [imagemap]
 * 就是典型），保存时才 400。所以这里的判定必须和后端一字不差。
 *
 * 注意后端用的是 Unicode 感知的 `\w`（Python `regex` 模块），中文标签名也会被当成标签，
 * 因此这里用 `[\p{L}\p{M}\p{N}_]` 而不是 JS 的 `\w`。
 */
export const validateBBCodeStructure = (content: string): BBCodeIssue[] => {
  const issues: BBCodeIssue[] = [];

  if (content.trim() && !stripBlockQuotes(content)) {
    issues.push({ kind: 'onlyQuotes' });
  }

  const tagPattern = /\[(\/?)([\p{L}\p{M}\p{N}_]+)(?:=[^\]]+)?\]/giu;
  const stack: string[] = [];

  for (const match of content.matchAll(tagPattern)) {
    const isClosing = match[1] === '/';
    const tagName = (match[2] ?? '').toLowerCase();

    if (isClosing) {
      if (stack.length === 0) {
        issues.push({ kind: 'closingWithoutOpening', tag: tagName });
      } else if (stack[stack.length - 1] !== tagName) {
        // 与后端一致：配对失败时不弹栈，后续错误会连带着报出来
        issues.push({
          kind: 'mismatchedClosing',
          tag: tagName,
          expected: stack[stack.length - 1],
        });
      } else {
        stack.pop();
      }
    } else if (tagName !== '*') {
      stack.push(tagName);
    }
  }

  for (const unclosedTag of stack) {
    issues.push({ kind: 'unclosed', tag: unclosedTag });
  }

  return issues;
};

/** 把结构错误渲染成当前语言的一句话，编辑器、保存失败提示、调试页共用 */
export const formatBBCodeIssue = (issue: BBCodeIssue): string => {
  switch (issue.kind) {
    case 'closingWithoutOpening':
      return et('structure.closingWithoutOpening', { tag: issue.tag });
    case 'mismatchedClosing':
      return et('structure.mismatchedClosing', { tag: issue.tag, expected: issue.expected });
    case 'unclosed':
      return et('structure.unclosed', { tag: issue.tag });
    case 'onlyQuotes':
      return et('structure.onlyQuotes');
    case 'parsing':
      return et('parsingError', { error: issue.detail ?? '' });
    default:
      return et('structure.unknown');
  }
};

/** 把参数级提示渲染成当前语言的一句话；只在主线程调用 */
export const formatBBCodeWarning = (warning: BBCodeWarning): string => {
  const reason = warning.reasonKey ? et(warning.reasonKey) : '';
  return warning.kind === 'param'
    ? et('warningParam', { tag: warning.tag, param: warning.param ?? '', reason })
    : et('warningContent', { tag: warning.tag, reason });
};

export class BBCodeParser {
  private readonly tags: Map<string, BBCodeTag> = new Map();
  private readonly warnings: BBCodeWarning[] = [];
  private readonly warningKeys = new Set<string>();

  constructor() {
    this.initializeTags();
  }

  private initializeTags(): void {
    // === 基础格式化标签 ===

    // 粗体
    this.addTag({
      name: 'b',
      openTag: '[b]',
      closeTag: '[/b]',
      allowNested: true,
      renderer: (content: string) => `<strong>${content}</strong>`,
    });

    // 斜体
    this.addTag({
      name: 'i',
      openTag: '[i]',
      closeTag: '[/i]',
      allowNested: true,
      renderer: (content: string) => `<em>${content}</em>`,
    });

    // 下划线
    this.addTag({
      name: 'u',
      openTag: '[u]',
      closeTag: '[/u]',
      allowNested: true,
      renderer: (content: string) => `<u>${content}</u>`,
    });

    // 删除线 - 支持 [s] 和 [strike]
    this.addTag({
      name: 's',
      openTag: '[s]',
      closeTag: '[/s]',
      allowNested: true,
      renderer: (content: string) => `<del>${content}</del>`,
    });

    this.addTag({
      name: 'strike',
      openTag: '[strike]',
      closeTag: '[/strike]',
      allowNested: true,
      renderer: (content: string) => `<del>${content}</del>`,
    });

    // 颜色 - 按官方实现
    this.addTag({
      name: 'color',
      openTag: '[color=',
      closeTag: '[/color]',
      hasParam: true,
      paramRequired: true,
      allowNested: true,
      validator: (param?: string) => {
        if (!param) return new TagValidationResult(false, 'missingColor');
        // 支持十六进制颜色和HTML颜色名
        const hexPattern = /^#[0-9A-Fa-f]{3,6}$/;
        const htmlColors = [
          'red',
          'blue',
          'green',
          'yellow',
          'orange',
          'purple',
          'pink',
          'brown',
          'black',
          'white',
          'gray',
          'grey',
        ];
        return new TagValidationResult(
          hexPattern.test(param) || htmlColors.includes(param.toLowerCase()),
          'invalidColor'
        );
      },
      renderer: (content: string, param?: string) =>
        `<span style="color: ${param};">${content}</span>`,
    });

    // 字体大小 - 按官方限制在30-200%
    this.addTag({
      name: 'size',
      openTag: '[size=',
      closeTag: '[/size]',
      hasParam: true,
      paramRequired: true,
      allowNested: true,
      validator: (param?: string) => {
        if (!param) return new TagValidationResult(false, 'missingSize');
        const size = parseInt(param);
        return new TagValidationResult(!isNaN(size) && size >= 30 && size <= 200, 'invalidSize');
      },
      renderer: (content: string, param?: string) => {
        const size = Math.min(Math.max(parseInt(param || '100'), 30), 200);
        return `<span style="font-size: ${size}%;">${content}</span>`;
      },
    });

    // === 块级元素 ===

    // 居中
    this.addTag({
      name: 'centre',
      openTag: '[centre]',
      closeTag: '[/centre]',
      allowNested: true,
      isBlock: true,
      renderer: (content: string) => `<div style="text-align: center;">${content}</div>`,
    });

    // 标题
    this.addTag({
      name: 'heading',
      openTag: '[heading]',
      closeTag: '[/heading]',
      allowNested: false,
      isBlock: true,
      renderer: (content: string) => `<h2>${content}</h2>`,
    });

    // 通知框
    this.addTag({
      name: 'notice',
      openTag: '[notice]',
      closeTag: '[/notice]',
      allowNested: true,
      isBlock: true,
      renderer: (content: string) => `<div class="well">${content}</div>`,
    });

    // 引用 - 按官方实现
    this.addTag({
      name: 'quote',
      openTag: '[quote',
      closeTag: '[/quote]',
      hasParam: true,
      paramRequired: false,
      allowNested: true,
      isBlock: true,
      validator: (param?: string) => {
        if (!param) return new TagValidationResult(true);

        // 必须包围双引号
        const trimmed = param.trim();
        return new TagValidationResult(
          trimmed.startsWith('"') && trimmed.endsWith('"'),
          'missingQuotes'
        );
      },
      renderer: (content: string, param?: string) => {
        if (param) {
          // 去掉引号
          const author = param.replace(/^"?|"?$/g, '');
          return `<blockquote><h4>${this.escapeHtml(author)} wrote:</h4>${content}</blockquote>`;
        }
        return `<blockquote>${content}</blockquote>`;
      },
    });

    // 代码块
    this.addTag({
      name: 'code',
      openTag: '[code]',
      closeTag: '[/code]',
      allowNested: false,
      isBlock: true,
      renderer: (content: string) => `<pre>${content}</pre>`,
    });

    // 行内代码
    this.addTag({
      name: 'c',
      openTag: '[c]',
      closeTag: '[/c]',
      allowNested: false,
      renderer: (content: string) => `<code>${content}</code>`,
    });

    // 折叠框/剧透框 - 按官方实现
    this.addTag({
      name: 'box',
      openTag: '[box',
      closeTag: '[/box]',
      hasParam: true,
      paramRequired: false,
      allowNested: true,
      isBlock: true,
      renderer: (content: string, param?: string) => {
        const title = param ? param.replace(/^=/, '') : 'SPOILER';
        return `<div class="js-spoilerbox bbcode-spoilerbox"><button type="button" class="js-spoilerbox__link bbcode-spoilerbox__link"><span class="bbcode-spoilerbox__link-icon"></span>${this.escapeHtml(title)}</button><div class="js-spoilerbox__body bbcode-spoilerbox__body">${content}</div></div>`;
      },
    });

    this.addTag({
      name: 'spoilerbox',
      openTag: '[spoilerbox]',
      closeTag: '[/spoilerbox]',
      allowNested: true,
      isBlock: true,
      renderer: (content: string) =>
        `<div class="js-spoilerbox bbcode-spoilerbox"><button type="button" class="js-spoilerbox__link bbcode-spoilerbox__link"><span class="bbcode-spoilerbox__link-icon"></span>SPOILER</button><div class="js-spoilerbox__body bbcode-spoilerbox__body">${content}</div></div>`,
    });

    // 剧透条（涂黑）
    this.addTag({
      name: 'spoiler',
      openTag: '[spoiler]',
      closeTag: '[/spoiler]',
      allowNested: true,
      renderer: (content: string) => `<span class="spoiler">${content}</span>`,
    });

    // 列表 - 按官方实现
    this.addTag({
      name: 'list',
      openTag: '[list',
      closeTag: '[/list]',
      hasParam: true,
      paramRequired: false,
      // 避免整体递归破坏分隔符，由 renderer 逐项递归
      allowNested: false,
      isBlock: true,
      renderer: (content: string, param?: string): string => {
        const items = this.splitTopLevelListItems(content);
        const liHtml = items
          .map((item: string) => `<li>${this.parseRecursive(item)}</li>`)
          .join('');
        return param && param !== '=' ? `<ol>${liHtml}</ol>` : `<ul>${liHtml}</ul>`;
      },
    });

    // === 链接和媒体 ===

    // URL链接
    this.addTag({
      name: 'url',
      openTag: '[url',
      closeTag: '[/url]',
      hasParam: true,
      paramRequired: false,
      allowNested: false,
      validator: (param?: string) => {
        if (!param) return new TagValidationResult(true);
        const url = param.replace(/^=/, '');
        return new TagValidationResult(/^https?:\/\/.+/.test(url), 'invalidUrl');
      },
      renderer: (content: string, param?: string) => {
        // 无参时 url 就来自 content，已经转义过；有参时 param 是原始文本，需要转义一次
        const url = param ? this.escapeHtml(param.replace(/^=/, '')) : content;
        return `<a rel="nofollow" href="${url}">${content}</a>`;
      },
    });

    // 邮箱
    this.addTag({
      name: 'email',
      openTag: '[email',
      closeTag: '[/email]',
      hasParam: true,
      paramRequired: false,
      allowNested: false,
      validator: (param?: string, content?: string) => {
        const email = param ? param.replace(/^=/, '') : content;
        if (!email) return new TagValidationResult(false, 'missingEmail');
        return new TagValidationResult(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'invalidEmail');
      },
      renderer: (content: string, param?: string) => {
        const email = param ? this.escapeHtml(param.replace(/^=/, '')) : content;
        return `<a rel="nofollow" href="mailto:${email}">${content}</a>`;
      },
    });

    // 用户资料链接
    this.addTag({
      name: 'profile',
      openTag: '[profile',
      closeTag: '[/profile]',
      hasParam: true,
      paramRequired: false,
      allowNested: false,
      validator: (param?: string) => {
        if (!param) return new TagValidationResult(true);
        const userId = param.replace(/^=/, '');
        return new TagValidationResult(/^\d+$/.test(userId), 'invalidUserId');
      },
      renderer: (content: string, param?: string) => {
        if (param) {
          const userId = this.escapeHtml(param.replace(/^=/, ''));
          return `<a href="/users/${userId}" class="profile-link">${content}</a>`;
        }
        // 无参数时 content 就是用户名，已经转义过
        return `<a href="/users/${content}" class="profile-link">${content}</a>`;
      },
    });

    // 图片
    this.addTag({
      name: 'img',
      openTag: '[img]',
      closeTag: '[/img]',
      allowNested: false,
      isBlock: true,
      validator: (_param?: string, content?: string) => {
        if (!content) return new TagValidationResult(false, 'missingUrl');
        return new TagValidationResult(/^https?:\/\/.+$/i.test(content), 'invalidImageUrl');
      },
      renderer: (content: string) => {
        return `<img alt="" src="${content}" loading="lazy" />`;
      },
    });

    // YouTube视频
    this.addTag({
      name: 'youtube',
      openTag: '[youtube]',
      closeTag: '[/youtube]',
      allowNested: false,
      isBlock: true,
      validator: (_param?: string, content?: string) => {
        const videoId = content?.trim();
        return new TagValidationResult(
          !!videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId),
          'invalidYouTubeVideoId'
        );
      },
      renderer: (content: string) => {
        const videoId = content.trim();
        return `<iframe class="u-embed-wide u-embed-wide--bbcode" src="https://www.youtube.com/embed/${this.escapeHtml(videoId)}?rel=0" allowfullscreen></iframe>`;
      },
    });

    // 音频
    this.addTag({
      name: 'audio',
      openTag: '[audio]',
      closeTag: '[/audio]',
      allowNested: false,
      isBlock: true,
      validator: (_param?: string, content?: string) => {
        if (!content) return new TagValidationResult(false, 'missingUrl');
        return new TagValidationResult(/^https?:\/\/.+$/i.test(content), 'invalidAudioUrl');
      },
      renderer: (content: string) => {
        return `<audio controls preload="none" src="${content}"></audio>`;
      },
    });

    // 图片映射
    this.addTag({
      name: 'imagemap',
      openTag: '[imagemap]',
      closeTag: '[/imagemap]',
      allowNested: false,
      isBlock: true,
      renderer: (content: string) => {
        return this.parseImagemap(content);
      },
    });
  }

  private addTag(tag: BBCodeTag): void {
    this.tags.set(tag.name, tag);
  }

  // 仅在当前 list 顶层分割 [*]，支持嵌套 [list]
  private splitTopLevelListItems(source: string): string[] {
    const text = typeof source === 'string' ? source : String(source ?? '');
    const items: string[] = [];
    let depth = 1; // 顶层 [list] 的内容起始深度
    let i = 0;
    let current = '';
    const len = text.length;

    const pushCurrent = () => {
      const trimmed = current.trim();
      if (trimmed.length > 0) items.push(trimmed);
      current = '';
    };

    while (i < len) {
      const ch = text[i];
      if (ch === '[') {
        const close = text.indexOf(']', i + 1);
        if (close === -1) {
          current += ch;
          i += 1;
          continue;
        }
        const tagContent = text.slice(i + 1, close);
        const tagLower = tagContent.trim().toLowerCase();

        if (tagLower.startsWith('list')) {
          depth += 1;
          current += text.slice(i, close + 1);
          i = close + 1;
          continue;
        }
        if (tagLower === '/list') {
          depth = Math.max(0, depth - 1);
          current += text.slice(i, close + 1);
          i = close + 1;
          continue;
        }
        if (depth === 1 && tagLower === '*') {
          // 顶层项分隔符
          pushCurrent();
          i = close + 1;
          continue;
        }

        // 其他标签原样写入
        current += text.slice(i, close + 1);
        i = close + 1;
        continue;
      }

      current += ch;
      i += 1;
    }

    pushCurrent();
    return items;
  }

  /**
   * 转义 HTML。
   *
   * 以前走 `document.createElement('div').textContent → innerHTML`，每处调用都要建一个 DOM 节点
   * （2.5 万字内容实测 600 次），而且属性里的 `"` 不会被转义。换成替换表后既能在 Worker 里跑，
   * 也顺手堵上了 `href="${...}"` 的引号逃逸。
   */
  private escapeHtml(text: string): string {
    if (typeof text !== 'string') {
      text = String(text ?? '');
    }

    return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
  }

  /**
   * 解析 [imagemap] 标签
   * 基于 osu-web BBCodeFromDB.php 的实现
   */
  private parseImagemap(content: string): string {
    const lines = content.trim().split('\n');
    if (lines.length < 1) return '';

    const imageUrl = lines[0]?.trim();
    if (!imageUrl) return '';

    // 如果只有图片URL，没有链接数据，返回原始BBCode（按官方逻辑）
    if (lines.length < 2) {
      return `[imagemap]${this.escapeHtml(imageUrl)}[/imagemap]`;
    }

    const linksData = lines.slice(1);
    const links: string[] = [];

    // 解析链接数据
    for (const line of linksData) {
      const trimmedLine = line.trim();
      if (!trimmedLine) continue;

      // 使用官方的空格分割逻辑，最多分割6个部分
      const parts = trimmedLine.split(' ');
      if (parts.length >= 5) {
        try {
          const left = parseFloat(parts[0]);
          const top = parseFloat(parts[1]);
          const width = parseFloat(parts[2]);
          const height = parseFloat(parts[3]);
          const href = parts[4];
          // 第6个及之后的部分作为title（去掉#前缀如果存在）
          let title = parts.length > 5 ? parts.slice(5).join(' ') : '';
          if (title.startsWith('#')) {
            title = title.substring(1).trim();
          }

          // 验证数值
          if (isNaN(left) || isNaN(top) || isNaN(width) || isNaN(height)) {
            continue;
          }

          // 构建样式（按官方CSS）
          const style = `left:${left}%;top:${top}%;width:${width}%;height:${height}%;`;

          if (href === '#') {
            // 无链接区域，使用span（官方做法）
            links.push(
              `<span class="imagemap__link" style="${style}" title="${this.escapeHtml(title)}"></span>`
            );
          } else {
            // 有链接区域，使用a标签（官方做法）
            const safeHref = this.escapeHtml(href);
            const safeTitle = this.escapeHtml(title);
            links.push(
              `<a class="imagemap__link" href="${safeHref}" style="${style}" title="${safeTitle}"></a>`
            );
          }
        } catch {
          // 忽略解析错误的行
          continue;
        }
      }
    }

    // 获取图片文件名作为alt
    const imageUrlParts = imageUrl.split('/');
    const imageName = imageUrlParts[imageUrlParts.length - 1] || '';
    const altText = imageName.split('?')[0]; // 去掉查询参数

    // 构建HTML（按官方格式）
    const imageHtml = `<img class="imagemap__image" loading="lazy" src="${this.escapeHtml(imageUrl)}" width="1280" height="720" alt="${this.escapeHtml(altText)}" />`;
    const linksHtml = links.join('');

    return `<div class="imagemap">${imageHtml}${linksHtml}</div>`;
  }

  /**
   * 解析BBCode文本为HTML
   *
   * `errors` / `valid` 只反映后端 `validate_bbcode` 的结构判定，保证「前端说没问题」
   * 与「后端能保存」是同一件事；参数级问题（颜色值、URL 协议等）后端并不校验，
   * 这类问题进 `warnings`，只提示不拦截。
   */
  public parse(input: string): BBCodeParseResult {
    this.warnings.length = 0;
    this.warningKeys.clear();

    // 空输入检查
    if (!input || input.trim() === '') {
      return {
        html: `<div class="bbcode"></div>`,
        errors: [],
        warnings: [],
        valid: true,
      };
    }

    try {
      const html = this.parseRecursive(input);
      const wrappedHtml = `<div class="bbcode">${html}</div>`;
      const errors = validateBBCodeStructure(input);
      return {
        html: wrappedHtml,
        errors,
        warnings: [...this.warnings],
        valid: errors.length === 0,
      };
    } catch (error) {
      return {
        html: `<div class="bbcode">${this.escapeHtml(String(input))}</div>`,
        errors: [{ kind: 'parsing', detail: String(error) }],
        warnings: [],
        valid: false,
      };
    }
  }

  /** 同一条提示只记一次：同一个标签用十次不该刷出十行 */
  private warn(warning: BBCodeWarning): void {
    const key = `${warning.kind}|${warning.tag}|${warning.param ?? ''}|${warning.reasonKey ?? ''}`;
    if (this.warningKeys.has(key)) return;
    this.warningKeys.add(key);
    this.warnings.push(warning);
  }

  private parseRecursive(input: string): string {
    // 类型检查
    if (typeof input !== 'string') {
      return this.escapeHtml(String(input || ''));
    }

    let result = input;

    // 按官方顺序处理：先处理块级元素，再处理内联元素

    // 先单独处理可嵌套的同名块标签：list 需要平衡匹配
    result = this.processListsBalanced(result);

    // === 块级元素 ===
    const blockTags = ['imagemap', 'box', 'spoilerbox', 'code', 'notice', 'quote', 'heading'];
    for (const tagName of blockTags) {
      const tag = this.tags.get(tagName);
      if (tag) {
        result = this.processTag(result, tag);
      }
    }

    // === 内联元素 ===
    const inlineTags = [
      'audio',
      'b',
      'centre',
      'c',
      'color',
      'email',
      'img',
      'i',
      'size',
      'spoiler',
      's',
      'strike',
      'u',
      'url',
      'youtube',
      'profile',
    ];
    for (const tagName of inlineTags) {
      const tag = this.tags.get(tagName);
      if (tag) {
        result = this.processTag(result, tag);
      }
    }

    // 处理自动链接（纯URL转换为链接）- 在所有BBCode处理之后
    result = this.processAutoLinks(result);

    // 最后处理换行
    result = result.replace(/\n/g, '<br />');

    return result;
  }

  // 基于深度平衡的 [list]...[/list] 处理，支持嵌套
  private processListsBalanced(text: string): string {
    let i = 0;
    const len = text.length;
    let out = '';

    while (i < len) {
      const startList = text.indexOf('[list', i);
      if (startList === -1) {
        out += text.slice(i);
        break;
      }
      // 复制前置文本
      out += text.slice(i, startList);

      // 解析参数到右括号
      const openBracketEnd = text.indexOf(']', startList + 1);
      if (openBracketEnd === -1) {
        // 不完整，作为普通文本处理
        out += text.slice(startList);
        break;
      }

      // 提取 param（若有）
      const openContent = text.slice(startList + 1, openBracketEnd); // e.g. "list" 或 "list=1"
      let param: string | undefined;
      const eqIdx = openContent.indexOf('=');
      if (eqIdx !== -1) {
        param = openContent.slice(eqIdx + 1);
        // 保留原样（不去引号）——与现有 renderer 兼容
      }

      // 扫描寻找匹配的闭合 [/list]
      let depth = 1;
      let j = openBracketEnd + 1;
      let closingStart = -1;
      while (j < len) {
        const nextOpen = text.indexOf('[', j);
        if (nextOpen === -1) break;
        const nextClose = text.indexOf(']', nextOpen + 1);
        if (nextClose === -1) break;
        const tagContent = text
          .slice(nextOpen + 1, nextClose)
          .trim()
          .toLowerCase();
        if (tagContent.startsWith('list')) {
          depth += 1;
        } else if (tagContent === '/list') {
          depth -= 1;
          if (depth === 0) {
            closingStart = nextOpen;
            j = nextClose + 1;
            break;
          }
        }
        j = nextClose + 1;
      }

      if (depth !== 0 || closingStart === -1) {
        // 没有找到匹配闭合，当作普通文本
        out += text.slice(startList);
        break;
      }

      // 完整块：内容位于 openBracketEnd+1 ... (closing tag 的起始 '[')
      const inner = text.slice(openBracketEnd + 1, closingStart);

      // 使用现有 list 渲染器
      const listTag = this.tags.get('list');
      if (listTag) {
        // list 的 renderer 负责逐项递归解析
        const rendered = listTag.renderer(inner, param ? `=${param}` : undefined);
        out += rendered;
      } else {
        // 不应发生：保底原样输出
        out += text.slice(startList, j);
      }

      // 继续向后
      i = j;
    }

    return out;
  }

  private processAutoLinks(text: string): string {
    // 避免在已生成的 HTML 标签或属性中二次转换
    const urlRegex = /(https?:\/\/[^\s<>"]+)/g;

    return text.replace(urlRegex, (match: string, _p: string, offset: number) => {
      // 检查是否在标签内部（属性）
      const lastLt = text.lastIndexOf('<', offset);
      const lastGt = text.lastIndexOf('>', offset);

      // 位于未闭合标签内，跳过
      if (lastLt > lastGt) return match;

      // 链接元素检测
      const anchorStart = text.lastIndexOf('<a', offset);
      if (anchorStart !== -1) {
        const anchorEndTag = text.indexOf('</a>', anchorStart);
        const anchorOpenEnd = text.indexOf('>', anchorStart);

        // <a> 内
        if (
          anchorOpenEnd !== -1 &&
          anchorOpenEnd < offset &&
          anchorEndTag !== -1 &&
          anchorEndTag > offset
        ) {
          return match;
        }

        // href="..." 属性值中
        if (anchorOpenEnd === -1 || anchorOpenEnd > offset) return match;
      }

      // 跳过 code/pre 标签内容自动链接
      const isInside = (tagName: string) => {
        const start = text.lastIndexOf(`<${tagName}`, offset);
        if (start !== -1) {
          const close = text.indexOf(`</${tagName}>`, start);
          const openEnd = text.indexOf('>', start);
          return openEnd !== -1 && openEnd < offset && close !== -1 && close > offset;
        }
        return false;
      };
      if (isInside('code') || isInside('pre')) return match;

      return `<a rel="nofollow" href="${this.escapeHtml(match)}">${this.escapeHtml(match)}</a>`;
    });
  }

  private processTag(text: string, tag: BBCodeTag): string {
    if (tag.hasParam) {
      return this.processTagWithParam(text, tag);
    } else {
      return this.processSimpleTag(text, tag);
    }
  }

  private processSimpleTag(text: string, tag: BBCodeTag): string {
    const openPattern = this.escapeRegex(tag.openTag);
    const closePattern = this.escapeRegex(tag.closeTag);
    const regex = new RegExp(`${openPattern}(.*?)${closePattern}`, 'gis');

    return text.replace(regex, (match, content) => {
      if (tag.validator) {
        const result = tag.validator(undefined, content);
        if (!result.success) {
          // 后端不校验参数，这类问题只提示、不拦截，标签按原样输出
          this.warn({ kind: 'content', tag: tag.name, reasonKey: result.reasonKey });
          return match;
        }
      }

      const processedContent = tag.allowNested
        ? this.parseRecursive(content)
        : this.escapeHtml(content);
      return tag.renderer(processedContent);
    });
  }

  private processTagWithParam(text: string, tag: BBCodeTag): string {
    // 处理带参数的标签，如 [color=red]text[/color] 或 [quote="author"]text[/quote]
    const patterns = [
      // [tag=param]content[/tag]
      new RegExp(`\\[${tag.name}=([^\\]]+)\\](.*?)\\[\\/${tag.name}\\]`, 'gis'),
      // [tag="param"]content[/tag]
      new RegExp(`\\[${tag.name}="([^"]+)"\\](.*?)\\[\\/${tag.name}\\]`, 'gis'),
    ];

    // 如果参数不是必需的，也支持无参数形式
    if (!tag.paramRequired) {
      patterns.push(new RegExp(`\\[${tag.name}\\](.*?)\\[\\/${tag.name}\\]`, 'gis'));
    }

    let result = text;

    for (const pattern of patterns) {
      const isNoParam = pattern.source.includes(`\\[${tag.name}\\](.*?)\\[\\/${tag.name}\\]`);
      result = result.replace(
        pattern,
        (match: string, g1: string, g2: string | number | undefined) => {
          let param: string | undefined;
          let content: string;

          if (isNoParam) {
            // 无参：[tag]content[/tag] —— g1 即内容
            param = undefined;
            content = g1;
          } else {
            // 有参：g1=参数 g2=内容
            param = g1;
            content = typeof g2 === 'string' ? g2 : '';
          }

          if (tag.validator) {
            const result = tag.validator(param, content);
            if (!result.success) {
              this.warn({
                kind: param ? 'param' : 'content',
                tag: tag.name,
                param,
                reasonKey: result.reasonKey,
              });
              return match;
            }
          }

          // 不要处理 list
          const processedContent =
            tag.name === 'list'
              ? content
              : tag.allowNested
                ? this.parseRecursive(content)
                : this.escapeHtml(content);
          return tag.renderer(processedContent, param);
        }
      );
    }

    return result;
  }

  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

// 创建全局解析器实例
export const bbcodeParser = new BBCodeParser();

// 便捷函数
export function parseBBCode(input: unknown): BBCodeParseResult {
  // 确保输入是字符串
  if (typeof input !== 'string') {
    console.warn('parseBBCode: 输入不是字符串类型，尝试转换', { input, type: typeof input });
    // 尝试转换为字符串
    if (input === null || input === undefined) {
      input = '';
    } else {
      input = String(input);
    }
  }

  return bbcodeParser.parse(input as string);
}
