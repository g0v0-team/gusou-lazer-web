import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

interface PageHeaderProps {
  /** 页面标题。每页只有一个 h1，全站统一 2xl，左对齐 */
  title: ReactNode;
  /** 副标题：只写"这页能做什么"，不重复标题本身 */
  description?: ReactNode;
  /** 标题上方的小字（分组归属），可选 */
  eyebrow?: ReactNode;
  /** 右侧操作区：主按钮 / 切换器 */
  actions?: ReactNode;
  className?: string;
}

/**
 * 页面头：固定 h1 阶梯 + 左对齐 + 右侧操作区。
 * 改造前标题在 2xl~7xl 之间六档自由取值，居中/左对齐混用，
 * 且排行榜页标题与副标题取了同一个 i18n key，两行字完全一样。
 */
export default function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
    >
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1 text-2xs font-medium tracking-wide text-fg-subtle uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-xl font-semibold tracking-tight text-fg sm:text-2xl">{title}</h1>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-sm text-fg-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}
