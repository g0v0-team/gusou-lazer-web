import type { ElementType, ReactNode } from 'react';
import { cn } from '../../utils/cn';

export type ShellWidth = 'wide' | 'default' | 'narrow' | 'prose';

/**
 * 全站唯一的页面内容宽度阶梯。
 * 改造前有 1280 / 1024 / 896 / 448 四种宽度被各页随手挑，
 * 且 5 种页面骨架各写一遍外层容器 —— 这里把它们收成 4 个具名档位：
 *
 *   wide    1280  列表 / 数据表（排行榜、战队、谱面集）
 *   default 1120  常规内容页（详情页、个人页）
 *   narrow   768  设置 / 长文阅读
 *   prose    448  认证 / 单列表单
 */
const widths: Record<ShellWidth, string> = {
  wide: 'max-w-wide',
  default: 'max-w-default',
  narrow: 'max-w-narrow',
  prose: 'max-w-prose',
};

interface PageShellProps {
  width?: ShellWidth;
  as?: ElementType;
  /** 关闭上下内边距（少数需要内容贴边的页面） */
  flush?: boolean;
  className?: string;
  children: ReactNode;
}

export default function PageShell({
  width = 'default',
  as: Tag = 'div',
  flush = false,
  className,
  children,
}: PageShellProps) {
  return (
    <Tag
      className={cn(
        'mx-auto w-full px-4 sm:px-6 lg:px-8',
        flush ? 'py-0' : 'py-6 sm:py-8',
        widths[width],
        className
      )}
    >
      {children}
    </Tag>
  );
}
