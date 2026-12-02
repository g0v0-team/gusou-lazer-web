import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/cn';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  as?: ElementType;
  /** 内边距，默认开启 */
  padded?: boolean;
  /** 可点击/可跳转时才有 hover 反馈；静态卡片不该有 hover */
  interactive?: boolean;
  children?: ReactNode;
}

/**
 * 卡片：靠 1px 边框分层，不靠阴影。
 * 旧 .card 是「边框 + lg 阴影 + hover 上浮 4px」三者叠加，
 * 43 处同时用了边框与 lg/xl 阴影，视觉上等于双层描边。
 */
export default function Card({
  as: Tag = 'div',
  padded = true,
  interactive = false,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Tag
      className={cn(
        'rounded-lg border border-line bg-surface',
        padded && 'p-4 sm:p-5',
        interactive && 'transition-colors hover:border-line-strong hover:bg-surface-2',
        className
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** 卡片内的小标题：与 h1 拉开层级，不使用装饰竖条 */
export function CardTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2 className={cn('text-sm font-semibold tracking-wide text-fg-muted uppercase', className)}>
      {children}
    </h2>
  );
}
