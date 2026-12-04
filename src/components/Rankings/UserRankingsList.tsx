import React from 'react';
import { FiAward } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import UserRankingCard, { RANKING_ROW_GRID } from './UserRankingCard';
import EmptyState from '../primitives/EmptyState';
import { Button } from '../primitives';
import { cn } from '../../utils/cn';
import type { TopUsersResponse, GameMode, RankingType, UserRanking } from '../../types';

interface Props {
  rankings: TopUsersResponse | null;
  currentPage: number;
  selectedMode: GameMode;
  rankingType: RankingType;
  /** 有筛选条件时给空态一个出口 */
  onClearFilters?: () => void;
}

const UserRankingsList: React.FC<Props> = ({
  rankings,
  currentPage,
  selectedMode,
  rankingType,
  onClearFilters,
}) => {
  const { t } = useTranslation();

  if (!rankings || !rankings.ranking.length) {
    return (
      <EmptyState
        icon={FiAward}
        title={t('rankings.errors.noData')}
        description={t('rankings.errors.noDataHint')}
        className="py-20"
        action={
          onClearFilters ? (
            <Button variant="secondary" size="sm" onClick={onClearFilters}>
              {t('rankings.filters.clearFilters')}
            </Button>
          ) : undefined
        }
      />
    );
  }

  const startRank = (currentPage - 1) * 50 + 1;

  return (
    <div>
      {/* 列定义与行一致；表头只做图例，不承担排序（当前接口没有排序参数） */}
      <div
        className={cn(
          'h-9 border-b border-line px-3 text-xs font-medium text-fg-subtle sm:px-4',
          RANKING_ROW_GRID
        )}
      >
        <div className="justify-self-end">{t('rankings.table.rank')}</div>
        <div />
        <div>{t('rankings.table.player')}</div>
        <div className="hidden text-right sm:block">{t('rankings.table.accuracy')}</div>
        <div className="text-right">
          {rankingType === 'performance'
            ? t('rankings.table.performance')
            : t('rankings.table.score')}
        </div>
      </div>

      <div className="divide-y divide-line">
        {rankings.ranking.map((ranking: UserRanking, index: number) => (
          <UserRankingCard
            key={ranking.user.id}
            ranking={ranking}
            rank={startRank + index}
            selectedMode={selectedMode}
            rankingType={rankingType}
          />
        ))}
      </div>
    </div>
  );
};

export default UserRankingsList;
