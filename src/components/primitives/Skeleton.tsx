import { cn } from '../../utils/cn';

interface SkeletonProps {
  /** 文本行数；每行高度由 `lineHeight` 决定 */
  lines?: number;
  /** 左侧是否留头像/图标位的占位 */
  avatar?: boolean;
  /** 单行占位块（忽略 lines），用于图表、封面等非文本区域 */
  block?: boolean;
  className?: string;
  lineClassName?: string;
}

/**
 * 骨架屏。
 * 列表/表格/详情首次加载应当占住真实高度 —— 用转圈替掉整块内容会让页面
 * 在加载完成瞬间跳一次；骨架屏与真实行同构，不跳。
 */
export default function Skeleton({
  lines = 3,
  avatar = false,
  block = false,
  className,
  lineClassName,
}: SkeletonProps) {
  const bar = cn('animate-pulse rounded bg-surface-3', lineClassName);

  if (block) {
    return <div className={cn(bar, 'h-full w-full', className)} aria-hidden />;
  }

  return (
    <div className={cn('flex gap-3', className)} aria-hidden>
      {avatar && <div className={cn(bar, 'h-9 w-9 shrink-0 rounded-full')} />}
      <div className="flex-1 space-y-2">
        {Array.from({ length: lines }, (_, index) => (
          <div key={index} className={cn(bar, 'h-3', index === lines - 1 ? 'w-2/3' : 'w-full')} />
        ))}
      </div>
    </div>
  );
}
