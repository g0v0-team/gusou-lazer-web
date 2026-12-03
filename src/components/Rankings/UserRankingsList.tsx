import React from 'react';
import { FiAward } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import UserRankingCard from './UserRankingCard';
import EmptyState from '../primitives/EmptyState';
import type { TopUsersResponse, GameMode, RankingType, UserRanking } from '../../types';

interface Props {
  rankings: TopUsersResponse | null;
  currentPage: number;
  selectedMode: GameMode;
  rankingType: RankingType;
}

const UserRankingsList: React.FC<Props> = ({
  rankings,
  currentPage,
  selectedMode,
  rankingType,
}) => {
  const { t } = useTranslation();

  if (!rankings || !rankings.ranking.length) {
    return (
      <EmptyState
        icon={FiAward}
        title={t('rankings.errors.noData')}
        description={t('rankings.errors.noDataHint')}
        className="py-20"
      />
    );
  }

  const startRank = (currentPage - 1) * 50 + 1;

  return (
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
  );
};

export default UserRankingsList;
