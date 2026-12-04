import { cn } from '../../utils/cn';
import { RANKING_ROW_GRID } from './UserRankingCard';

interface RankingsSkeletonProps {
  /** 用真实行高占位，切换筛选时列表不会塌成一行字 */
  rows?: number;
}

const BAR = 'animate-pulse rounded bg-surface-3';

/** 榜单的加载占位：与真实行同构（名次 / 头像 / 名称 / 两列数值） */
const RankingsSkeleton = ({ rows = 10 }: RankingsSkeletonProps) => {
  return (
    <div className="min-h-[560px]" aria-busy="true">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className={cn('h-14 items-center px-3 sm:px-4', RANKING_ROW_GRID)}
        >
          <div className={cn(BAR, 'h-3 w-6 justify-self-end')} />
          <div className={cn(BAR, 'h-9 w-9 justify-self-center rounded-full')} />
          <div className="min-w-0 space-y-2">
            <div className={cn(BAR, 'h-3 w-40 max-w-full')} />
            <div className={cn(BAR, 'h-2.5 w-24')} />
          </div>
          <div className={cn(BAR, 'hidden h-3 w-12 justify-self-end sm:block')} />
          <div className={cn(BAR, 'h-3 w-16 justify-self-end')} />
        </div>
      ))}
    </div>
  );
};

export default RankingsSkeleton;
