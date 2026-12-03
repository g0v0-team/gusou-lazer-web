import React from 'react';
import { Link } from 'react-router-dom';
import { Tooltip } from 'react-tooltip';
import { useTranslation } from 'react-i18next';
import RankBadge from '../UI/RankBadge';
import LazyAvatar from '../UI/LazyAvatar';
import { cn } from '../../utils/cn';
import Flag from '../primitives/Flag';
import type { UserRanking, GameMode, RankingType } from '../../types';

interface Props {
  ranking: UserRanking;
  rank: number;
  selectedMode: GameMode;
  rankingType: RankingType;
}

/**
 * 行与表头共用的列定义：名次 / 头像 / 玩家 / 准确率 / 主分数。
 * 行与表头必须用同一串 class，否则列会错位 —— 所以导出给 UserRankingsList 用。
 * 准确率在左、主分数在右：主分数是读得最多的数字，放最后一列贴住行尾最稳。
 * <sm 收起「准确率」列（并进身份列第二行），避免窄屏把名字挤没。
 */
export const RANKING_ROW_GRID =
  'grid grid-cols-[2.5rem_2rem_minmax(0,1fr)_4.75rem] items-center gap-2 ' +
  'sm:grid-cols-[3rem_2.5rem_minmax(0,1fr)_4.5rem_9rem] sm:gap-4';

/**
 * 排行榜的一行。
 */
const UserRankingCard: React.FC<Props> = ({ ranking, rank, selectedMode, rankingType }) => {
  const { t } = useTranslation();
  const user = ranking.user;
  const userPath = `/users/${user.id}?mode=${selectedMode}`;

  const accuracy =
    ranking.hit_accuracy === undefined ? '—' : `${ranking.hit_accuracy.toFixed(2)}%`;

  const primary =
    rankingType === 'performance'
      ? `${Math.round(ranking.pp ?? 0).toLocaleString()}pp`
      : `${(ranking.ranked_score ?? 0).toLocaleString()}`;

  // 另一个指标放在主分数下面一行，仍然右对齐、同一列宽，不参与列定义
  const secondary =
    rankingType === 'performance'
      ? ranking.ranked_score !== undefined
        ? `${t('common.score')} ${ranking.ranked_score.toLocaleString()}`
        : null
      : ranking.pp !== undefined
        ? `${Math.round(ranking.pp).toLocaleString()}pp`
        : null;

  return (
    <div className={cn('h-14 px-3 transition-colors hover:bg-surface-2 sm:px-4', RANKING_ROW_GRID)}>
      <RankBadge rank={rank} size="sm" className="justify-self-end" />

      <Link to={userPath} className="justify-self-center" tabIndex={-1} aria-hidden>
        <LazyAvatar src={user.avatar_url} alt={user.username} size="md" />
      </Link>

      <div className="min-w-0">
        <Link
          to={userPath}
          className="block truncate text-md font-semibold text-fg transition-colors hover:text-accent"
        >
          {user.username}
        </Link>
        <div className="mt-1 flex items-center gap-1.5 text-xs tabular-nums text-fg-subtle">
          {user.country_code && (
            <>
              <Flag
                code={user.country_code.toLowerCase()}
                alt={user.country_code}
                className="h-3"
                data-tooltip-id={`country-tooltip-${user.id}`}
                data-tooltip-content={user.country?.name || user.country_code}
              />
              <Tooltip id={`country-tooltip-${user.id}`} place="bottom" float={true} />
            </>
          )}
          {user.team && (
            <>
              <Flag
                src={user.team.flag_url}
                alt={user.team.short_name}
                className="h-3"
                data-tooltip-id={`team-tooltip-${user.id}`}
                data-tooltip-content={user.team.short_name}
              />
              <Tooltip id={`team-tooltip-${user.id}`} place="bottom" float={true} />
            </>
          )}
          <span className="sm:hidden">
            {(user.country_code || user.team) && (
              <span aria-hidden className="mr-1 opacity-50">
                ·
              </span>
            )}
            {accuracy}
          </span>
        </div>
      </div>

      <div className="hidden text-right text-sm tabular-nums text-fg-muted sm:block">
        {accuracy}
      </div>

      <div className="text-right">
        <div className="text-md font-semibold tabular-nums text-accent">{primary}</div>
        {secondary && (
          <div className="mt-0.5 hidden text-sm tabular-nums text-fg-subtle sm:block">
            {secondary}
          </div>
        )}
      </div>
    </div>
  );
};

export default UserRankingCard;
