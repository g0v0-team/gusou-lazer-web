import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Check, ChevronRight, ChevronUp, Info } from 'lucide-react';
import LoadingSpinner from '../UI/LoadingSpinner';

interface BBCodeIssueBarProps {
  errors: string[];
  warnings: string[];
  /** 结构校验是否通过；只看 errors，warnings 不参与 */
  valid: boolean;
  /** 是否已有一次校验结果，用于区分「空闲」与「语法正确」 */
  hasResult: boolean;
  loading: boolean;
  error: string | null;
  length: number;
  maxLength: number;
}

/** 计数条在接近上限时换色，让「快满了」在余光里也能看见 */
const getCounterTone = (ratio: number): string => {
  if (ratio >= 0.95) return 'bg-red-500';
  if (ratio >= 0.8) return 'bg-amber-500';
  return 'bg-osu-pink';
};

const EMPTY_LIST: string[] = [];

/**
 * 编辑器底部的「问题列表 + 状态栏」。
 *
 * 单独拆成 memo 组件是为了把展开/折叠的影响面收在一个 6 行高的条里：
 * 这个开关只该动它自己，不该牵动工具栏和右侧预览重新走一遍 reconciliation。
 * 组件自己持有折叠状态，父级不再为它保存任何 state。
 */
const BBCodeIssueBar: React.FC<BBCodeIssueBarProps> = ({
  errors = EMPTY_LIST,
  warnings = EMPTY_LIST,
  valid,
  hasResult,
  loading,
  error,
  length,
  maxLength,
}) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(true);

  const errorCount = errors.length;
  const warningCount = warnings.length;
  const hasErrors = !valid && errorCount > 0;
  const hasIssues = errorCount > 0 || warningCount > 0;
  const ratio = maxLength > 0 ? Math.min(length / maxLength, 1) : 0;

  const issueList = hasIssues && expanded && (
    <div
      className={`max-h-28 flex-shrink-0 overflow-y-auto overscroll-contain px-3.5 py-2 [contain:paint] ${
        errorCount > 0 ? 'bg-red-500/[0.07]' : 'bg-amber-500/[0.08]'
      }`}
      role="status"
    >
      <ul className="list-disc space-y-0.5 pl-4">
        {errors.map((message, index) => (
          <li key={`error-${index}`} className="text-sm text-red-600 dark:text-red-400">
            {message}
          </li>
        ))}
        {warningCount > 0 && errorCount > 0 && (
          <li className="list-none pt-1 text-xs font-medium text-amber-600 dark:text-amber-400">
            {t('profile.bbcodeEditor.validation.warningsTitle')}
          </li>
        )}
        {warnings.map((message, index) => (
          <li key={`warning-${index}`} className="text-sm text-amber-600 dark:text-amber-400">
            {message}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <>
      {issueList}
      <div className="flex flex-shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-black/[0.02] px-3.5 py-1.5 dark:bg-white/[0.03]">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          disabled={!hasIssues}
          className={`flex min-w-0 items-center gap-1.5 text-sm ${
            hasErrors
              ? 'text-red-600 hover:text-red-700 dark:text-red-400'
              : hasIssues
                ? 'text-amber-600 hover:text-amber-700 dark:text-amber-400'
                : 'cursor-default text-text-muted'
          }`}
          aria-expanded={hasIssues ? expanded : undefined}
        >
          {loading ? (
            <>
              <LoadingSpinner size="sm" />
              <span>{t('profile.bbcodeEditor.validation.validating')}</span>
            </>
          ) : error ? (
            <>
              <AlertCircle className="h-5 w-5 flex-shrink-0" />
              <span className="truncate">{error}</span>
            </>
          ) : hasIssues ? (
            <>
              {expanded ? (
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
          ) : hasResult ? (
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
            {length} / {maxLength}
          </span>
        </div>
      </div>
    </>
  );
};

export default React.memo(BBCodeIssueBar);
