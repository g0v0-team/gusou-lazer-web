import type { ComponentType, ReactNode } from 'react';
import { cn } from '../../utils/cn';

interface EmptyStateProps {
  /** 40px 描边图标；不传则只排文字，用于行内小空态 */
  icon?: ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  /** 可选出口：“返回”“重试”“去创建” */
  action?: ReactNode;
  className?: string;
}

/**
 * 空态 / 错误态的统一出口。
 */
export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-1 px-4 py-10 text-center',
        className
      )}
    >
      {Icon && <Icon className="mb-1 h-10 w-10 text-fg-subtle" />}
      <p className="text-sm font-medium text-fg">{title}</p>
      {description && <p className="max-w-[42ch] text-xs text-fg-subtle">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
