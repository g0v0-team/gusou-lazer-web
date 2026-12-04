import { cn } from '../../utils/cn';
import { RANKING_ROW_GRID } from './UserRankingCard';
import { TEAM_RANKING_ROW_GRID } from './TeamRankingCard';

interface RankingsSkeletonProps {
  /** 用真实行高占位，切换筛选时列表不会塌成一行字 */
  rows?: number;
  /** 战队榜的列与玩家榜不同（队旗而非圆形头像），占位要跟着换 */
  variant?: 'user' | 'team';
  /** 首屏整页加载时撑满列表高度；只做三行预览时不要撑 */
  fixedHeight?: boolean;
}

const BAR = 'animate-pulse rounded bg-surface-3';

/** 榜单的加载占位：与真实行同构（名次 / 头像或队旗 / 名称 / 数值列） */
const RankingsSkeleton = ({
  rows = 10,
  variant = 'user',
  fixedHeight = true,
}: RankingsSkeletonProps) => {
  const grid = variant === 'team' ? TEAM_RANKING_ROW_GRID : RANKING_ROW_GRID;

  return (
    <div className={fixedHeight ? 'min-h-[560px]' : undefined} aria-busy="true">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className={cn('h-14 items-center px-3 sm:px-4', grid)}
        >
          <div className={cn(BAR, 'h-3 w-6 justify-self-end')} />
          {variant === 'team' ? (
            <div className={cn(BAR, 'h-6 w-12 rounded-[3px] sm:h-7 sm:w-14')} />
          ) : (
            <div className={cn(BAR, 'h-9 w-9 justify-self-center rounded-full')} />
          )}
          <div className="min-w-0 space-y-2">
            <div className={cn(BAR, 'h-3 w-40 max-w-full')} />
            <div className={cn(BAR, 'h-2.5 w-24')} />
          </div>
          {variant === 'user' && (
            <div className={cn(BAR, 'hidden h-3 w-12 justify-self-end sm:block')} />
          )}
          <div className={cn(BAR, 'h-3 w-16 justify-self-end')} />
        </div>
      ))}
    </div>
  );
};

export default RankingsSkeleton;
