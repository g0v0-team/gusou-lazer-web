import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

interface ProfileSectionHeaderProps {
  title: string;
  /** 括号内的次要计数，例如最佳成绩条数、置顶条数 */
  count?: number | string;
  /** 右侧操作区 */
  action?: ReactNode;
  className?: string;
}

/**
 * 个人页分节标题。
 */
export default function ProfileSectionHeader({
  title,
  count,
  action,
  className,
}: ProfileSectionHeaderProps) {
  return (
    <div className={cn('mb-4 flex items-center gap-3', className)}>
      <div className="h-6 w-1 flex-shrink-0 rounded-full bg-profile-color" />
      <h3 className="text-xl font-bold text-fg">{title}</h3>
      {count !== undefined && <span className="text-sm text-fg-subtle">({count})</span>}
      {action && <div className="ml-auto flex items-center gap-2">{action}</div>}
    </div>
  );
}
