import React from 'react';
import { cn } from '../../utils/cn';

export type RankBadgeSize = 'sm' | 'md' | 'lg';

interface RankBadgeProps {
  rank: number;
  size?: RankBadgeSize;
  /** 数字前是否加 `#`。列表里整列都是名次时不需要，单独出现的分数排名需要 */
  hash?: boolean;
  className?: string;
}

const sizes: Record<RankBadgeSize, string> = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-base',
};

/** 前三名的奖牌点颜色；只做提示，不承担"这是第几"的唯一编码 */
const medalTone: Record<number, string> = {
  1: 'bg-medal-1',
  2: 'bg-medal-2',
  3: 'bg-medal-3',
};

/**
 * 名次。
 * 旧实现是「渐变底 + 白字 + 投影 + hover 放大」的色块：白字压黄 500 只有 1.92:1，
 * 是全站对比度最低的一处，而它表达的恰好是最需要读清的数字。
 * 现在回归数字本身：等宽数字右对齐，前三名只加一个 6px 奖牌点。
 */
const RankBadge: React.FC<RankBadgeProps> = ({ rank, size = 'md', hash = false, className }) => {
  const medal = medalTone[rank];

  return (
    <span
      className={cn(
        'inline-flex min-w-10 items-baseline justify-end gap-1.5 font-semibold tabular-nums text-fg-muted',
        sizes[size],
        rank <= 3 && 'text-fg',
        className
      )}
    >
      {medal && <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', medal)} aria-hidden />}
      <span>
        {hash && '#'}
        {rank.toLocaleString()}
      </span>
    </span>
  );
};

export default RankBadge;
