import React from 'react';
import { Link } from 'react-router-dom';
import { FiUsers, FiTrendingUp } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import RankBadge from '../UI/RankBadge';
import Flag from '../primitives/Flag';
import { cn } from '../../utils/cn';
import type { TeamRanking, GameMode, RankingType } from '../../types';

interface Props {
  ranking: TeamRanking;
  rank: number;
  selectedMode: GameMode;
  rankingType: RankingType;
}

/**
 * 行与表头共用的列定义：名次 / 队旗 / 战队 / 主分数。
 * 与 `RANKING_ROW_GRID` 同一套行高（h-14），两个榜切来切去不会跳动。
 */
export const TEAM_RANKING_ROW_GRID =
  'grid grid-cols-[2.5rem_3.25rem_minmax(0,1fr)_5.5rem] items-center gap-2 ' +
  'sm:grid-cols-[3rem_4rem_minmax(0,1fr)_7.5rem] sm:gap-4';

/**
 * 战队榜的一行。
 */
const TeamRankingCard: React.FC<Props> = ({ ranking, rank, selectedMode, rankingType }) => {
  const { t } = useTranslation();
  const { team } = ranking;
  const teamPath = `/teams/${team.id}?mode=${selectedMode}`;

  const primary =
    rankingType === 'performance'
      ? `${Math.round(ranking.performance ?? 0).toLocaleString()}pp`
      : `${(ranking.ranked_score ?? 0).toLocaleString()}`;

  const secondary =
    rankingType === 'performance' ? (ranking.ranked_score ?? 0).toLocaleString() : null;

  return (
    <Link
      to={teamPath}
      className={cn(
        'h-14 px-3 transition-colors hover:bg-surface-2 sm:px-4',
        TEAM_RANKING_ROW_GRID
      )}
    >
      <RankBadge rank={rank} size="sm" className="justify-self-end" />

      <span className="flex h-6 w-12 items-center justify-center overflow-hidden rounded-[3px] bg-surface-2 ring-1 ring-black/[0.08] sm:h-7 sm:w-14 dark:ring-white/[0.12]">
        <Flag
          src={team.flag_url}
          alt={team.short_name || team.name}
          className="h-full w-full object-cover"
        />
      </span>

      <span className="min-w-0">
        <span className="block truncate text-md font-semibold text-fg">{team.name}</span>
        <span className="mt-1 flex items-center gap-3 text-xs tabular-nums text-fg-subtle">
          <span className="flex items-center gap-1">
            <FiUsers aria-hidden className="h-3 w-3" />
            {ranking.member_count ?? 0} {t('common.members')}
          </span>
          <span className="flex items-center gap-1">
            <FiTrendingUp aria-hidden className="h-3 w-3" />
            {(ranking.play_count ?? 0).toLocaleString()} {t('common.playCount')}
          </span>
        </span>
      </span>

      <span className="text-right">
        <span className="block text-md font-semibold tabular-nums text-accent">{primary}</span>
        {secondary && (
          <span className="mt-0.5 hidden text-sm tabular-nums text-fg-subtle sm:block">
            {secondary}
          </span>
        )}
      </span>
    </Link>
  );
};

export default TeamRankingCard;
