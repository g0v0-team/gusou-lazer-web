import React from 'react';
import { FiUsers } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import TeamRankingCard, { TEAM_RANKING_ROW_GRID } from './TeamRankingCard';
import EmptyState from '../primitives/EmptyState';
import { cn } from '../../utils/cn';
import type { TeamRankingsResponse, GameMode, RankingType, TeamRanking } from '../../types';

interface Props {
  rankings: TeamRankingsResponse | null;
  currentPage: number;
  selectedMode: GameMode;
  rankingType: RankingType;
}

const TeamRankingsList: React.FC<Props> = ({ rankings, currentPage, selectedMode, rankingType }) => {
  const { t } = useTranslation();

  if (!rankings || !rankings.ranking.length) {
    return (
      <EmptyState
        icon={FiUsers}
        title={t('rankings.errors.noData')}
        description={t('rankings.errors.noTeamsHint')}
        className="py-20"
      />
    );
  }

  const startRank = (currentPage - 1) * 50 + 1;

  return (
    <div>
      {/* 列定义与行一致；表头只做图例，不承担排序（接口没有排序参数） */}
      <div
        className={cn(
          'h-9 border-b border-line px-3 text-xs font-medium text-fg-subtle sm:px-4',
          TEAM_RANKING_ROW_GRID
        )}
      >
        <div className="justify-self-end">{t('rankings.table.rank')}</div>
        <div />
        <div>{t('rankings.table.team')}</div>
        <div className="text-right">
          {rankingType === 'performance'
            ? t('rankings.table.performance')
            : t('rankings.table.score')}
        </div>
      </div>

      <div className="divide-y divide-line">
        {rankings.ranking.map((ranking: TeamRanking, index: number) => (
          <TeamRankingCard
            key={ranking.team_id}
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

export default TeamRankingsList;
