import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import type {
  RoomEventBeatmap,
  RoomEventBeatmapset,
  RoomEventPlaylistItem,
  RoomEventScore,
  RoomEventUser,
  TeamColour,
} from '@/types';
import { formatDateTimeShort } from '@/utils/format';
import { useGameModes } from '@/hooks/useGameModes';
import { buildScoreStatistics, resolveStatisticLabel } from '@/utils/scoreStatistics';
import { Puzzle } from 'lucide-react';
import Flag from '../primitives/Flag';
import LazyAvatar from '../UI/LazyAvatar';
import ModsDisplay from '../UI/ModsDisplay';
import StarRatingBadge from '../UI/StarRatingBadge';
import UserLink from '../UI/UserLink';

interface RoomGameCardProps {
  playlistItem: RoomEventPlaylistItem;
  beatmap?: RoomEventBeatmap;
  beatmapset?: RoomEventBeatmapset;
  users: Record<number, RoomEventUser>;
}

interface JudgementDefinition {
  key: string;
  labelKey: string;
}

const RULESET_CONFIG: Record<
  number,
  { mode: 'osu' | 'taiko' | 'fruits' | 'mania'; modeIconClass: string; labelKey: string }
> = {
  0: { mode: 'osu', modeIconClass: 'fa-extra-mode-osu', labelKey: 'score.mode.osu' },
  1: { mode: 'taiko', modeIconClass: 'fa-extra-mode-taiko', labelKey: 'score.mode.taiko' },
  2: { mode: 'fruits', modeIconClass: 'fa-extra-mode-fruits', labelKey: 'score.mode.fruits' },
  3: { mode: 'mania', modeIconClass: 'fa-extra-mode-mania', labelKey: 'score.mode.mania' },
};

const JUDGEMENT_CONFIG: Record<number, JudgementDefinition[]> = {
  0: [
    { key: 'great', labelKey: 'score.judgement.great' },
    { key: 'ok', labelKey: 'score.judgement.ok' },
    { key: 'meh', labelKey: 'score.judgement.meh' },
    { key: 'miss', labelKey: 'score.judgement.miss' },
    { key: 'large_tick_hit', labelKey: 'score.judgement.sliderTick' },
    { key: 'slider_tail_hit', labelKey: 'score.judgement.sliderEnd' },
    { key: 'small_bonus', labelKey: 'score.judgement.spinnerSpin' },
    { key: 'large_bonus', labelKey: 'score.judgement.spinnerBonus' },
  ],
  1: [
    { key: 'great', labelKey: 'score.judgement.great' },
    { key: 'ok', labelKey: 'score.judgement.ok' },
    { key: 'miss', labelKey: 'score.judgement.miss' },
    { key: 'small_bonus', labelKey: 'score.judgement.drumTick' },
    { key: 'large_bonus', labelKey: 'score.judgement.bonus' },
  ],
  2: [
    { key: 'great', labelKey: 'score.judgement.great' },
    { key: 'miss', labelKey: 'score.judgement.miss' },
    { key: 'large_tick_hit', labelKey: 'score.judgement.largeDroplet' },
    { key: 'small_tick_hit', labelKey: 'score.judgement.smallDroplet' },
    { key: 'large_bonus', labelKey: 'score.judgement.banana' },
  ],
  3: [
    { key: 'perfect', labelKey: 'score.judgement.perfect' },
    { key: 'great', labelKey: 'score.judgement.great' },
    { key: 'good', labelKey: 'score.judgement.good' },
    { key: 'ok', labelKey: 'score.judgement.ok' },
    { key: 'meh', labelKey: 'score.judgement.meh' },
    { key: 'miss', labelKey: 'score.judgement.miss' },
  ],
};

const RANK_IMAGE_MAP: Record<string, string> = {
  XH: '/image/grades/SS-Silver.svg',
  X: '/image/grades/SS.svg',
  SH: '/image/grades/S-Silver.svg',
  S: '/image/grades/S.svg',
  A: '/image/grades/A.svg',
  B: '/image/grades/B.svg',
  C: '/image/grades/C.svg',
  D: '/image/grades/D.svg',
  F: '/image/grades/F.svg',
};

const TEAM_ROW_CLASSES: Record<TeamColour, string> = {
  red: 'border-red-500/35 bg-red-500/10',
  blue: 'border-sky-500/35 bg-sky-500/10',
};

const TEAM_BAR_CLASSES: Record<TeamColour, string> = {
  red: 'bg-red-500',
  blue: 'bg-sky-500',
};

const getRankIcon = (rank: string): string => RANK_IMAGE_MAP[rank] ?? RANK_IMAGE_MAP.F;

const RoomGameCard = ({ playlistItem, beatmap, beatmapset, users }: RoomGameCardProps) => {
  const { t, i18n } = useTranslation();
  const { findModeById } = useGameModes();
  const { details } = playlistItem;
  const officialRuleset = RULESET_CONFIG[playlistItem.ruleset_id];
  const modeInfo = findModeById(playlistItem.ruleset_id);
  const modeLabel = officialRuleset
    ? t(officialRuleset.labelKey)
    : modeInfo?.readable || modeInfo?.name || `#${playlistItem.ruleset_id}`;
  const modeIconClass = officialRuleset?.modeIconClass;
  const isCustomRuleset = !officialRuleset && Boolean(modeInfo?.is_custom_ruleset);
  const showTeams = details.room_type === 'team_versus' || details.room_type === 'tag_team_versus';
  const teams = details.teams ?? {};
  const startedAt = details.started_at;
  const endedAt = playlistItem.expired ? playlistItem.played_at : null;

  const teamScores: Record<TeamColour, number> = { red: 0, blue: 0 };
  if (showTeams && playlistItem.expired) {
    for (const score of playlistItem.scores) {
      if (!score.passed) continue;
      const team = teams[String(score.user_id)];
      if (!team) continue;
      teamScores[team] += score.total_score;
    }
  }
  const winningTeam: TeamColour = teamScores.blue > teamScores.red ? 'blue' : 'red';
  const difference = Math.abs(teamScores.blue - teamScores.red);

  const sortedScores = [...playlistItem.scores].sort((first, second) => {
    const firstTeam = teams[String(first.user_id)] ?? '';
    const secondTeam = teams[String(second.user_id)] ?? '';
    if (firstTeam !== secondTeam) {
      return firstTeam === winningTeam ? -1 : 1;
    }
    return second.total_score - first.total_score;
  });
  const requiredMods = new Set(playlistItem.required_mods.map((mod) => mod.acronym.toUpperCase()));

  const artist = beatmapset ? beatmapset.artist_unicode || beatmapset.artist : '';
  const title = beatmapset ? beatmapset.title_unicode || beatmapset.title : '';
  const fullTitle = beatmapset ? `${artist} - ${title}` : t('roomEvents.game.deletedBeatmap');
  const cover = beatmapset?.covers?.['cover@2x'] ?? beatmapset?.covers?.cover;

  const titleContent: ReactNode = beatmap ? (
    <Link to={`/beatmaps/${beatmap.id}`} className="hover:text-accent transition-colors">
      {fullTitle}
    </Link>
  ) : (
    <span>{fullTitle}</span>
  );

  return (
    <section className="overflow-hidden rounded-lg border border-line bg-card shadow-sm">
      <div
        className="relative bg-surface-2 bg-cover bg-center"
        style={cover ? { backgroundImage: `url(${cover})` } : undefined}
      >
        <div className="absolute inset-0 bg-linear-to-r from-white/95 via-white/85 to-white/60 dark:from-black/90 dark:via-black/80 dark:to-black/55" />
        <div className="relative space-y-1.5 px-4 py-3 sm:px-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold text-gray-900 dark:text-white sm:text-base">
                {titleContent}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {beatmap && (
                  <>
                    <StarRatingBadge
                      stars={beatmap.difficulty_rating}
                      modeIconClass={modeIconClass}
                      title={modeLabel}
                    />
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-300">
                      {playlistItem.freestyle ? t('roomEvents.game.freestyle') : `[${beatmap.version}]`}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300">
                      {isCustomRuleset && <Puzzle className="h-3 w-3" aria-hidden="true" />}
                      {modeLabel}
                    </span>
                  </>
                )}
              </div>
            </div>
            {playlistItem.required_mods.length > 0 && (
              <ModsDisplay mods={playlistItem.required_mods} size="sm" showNoMod={false} className="shrink-0" />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-600 dark:text-gray-300">
            <span suppressHydrationWarning>
              {formatDateTimeShort(startedAt, i18n.language)}
              {endedAt ? ` - ${formatDateTimeShort(endedAt, i18n.language)}` : ` (${t('roomEvents.game.inProgress')})`}
            </span>
            <span>
              {t(`roomEvents.teamTypes.${details.room_type}`, {
                defaultValue: details.room_type,
              })}
            </span>
          </div>
        </div>
      </div>

      <div className="p-3 sm:p-4">
        {sortedScores.length === 0 ? (
          <div className="text-sm text-fg-muted">{t('roomEvents.game.noScores')}</div>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {sortedScores.map((score) => (
              <ScoreRow
                key={score.id}
                score={score}
                user={users[score.user_id]}
                team={showTeams ? teams[String(score.user_id)] : undefined}
                requiredMods={requiredMods}
              />
            ))}
          </div>
        )}
      </div>

      {showTeams && playlistItem.expired && (
        <div className="space-y-1.5 border-t border-line px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            {(['red', 'blue'] as const).map((team) => (
              <div
                key={team}
                className={`flex items-center gap-2 text-sm font-bold ${
                  team === 'red' ? 'text-red-600 dark:text-red-400' : 'text-sky-600 dark:text-sky-400'
                }`}
              >
                <span>{t(`roomEvents.game.team.${team}`)}</span>
                <span className="tabular-nums">{teamScores[team].toLocaleString()}</span>
              </div>
            ))}
          </div>
          <div className="text-xs text-fg-muted">
            {t('roomEvents.game.winnerBy', {
              winner: t(`roomEvents.game.team.${winningTeam}`),
              difference: difference.toLocaleString(),
            })}
          </div>
        </div>
      )}
    </section>
  );
};

interface ScoreRowProps {
  score: RoomEventScore;
  user?: RoomEventUser;
  team?: TeamColour;
  requiredMods: Set<string>;
}

const ScoreRow = ({ score, user, team, requiredMods }: ScoreRowProps) => {
  const { t } = useTranslation();
  const extraMods = score.mods.filter((mod) => !requiredMods.has(mod.acronym.toUpperCase()));
  const definitions = JUDGEMENT_CONFIG[score.ruleset_id];
  const statistics = score.statistics ?? {};
  const judgements = definitions
    ? definitions.flatMap((definition) => {
        const value = statistics[definition.key];
        return typeof value === 'number' ? [{ key: definition.key, label: t(definition.labelKey), value }] : [];
      })
    : (() => {
        const scoreStatistics = buildScoreStatistics(score.ruleset_id, score.statistics, score.maximum_statistics);
        return [...scoreStatistics.basic, ...scoreStatistics.extra].map((item) => ({
          key: item.key,
          label: resolveStatisticLabel(item, (key) => t(key)),
          value: item.value,
        }));
      })();

  return (
    <div
      className={`flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 ${
        team ? TEAM_ROW_CLASSES[team] : 'border-line bg-surface-2/60'
      }`}
    >
      {team && <span className={`h-8 w-1 shrink-0 rounded-full ${TEAM_BAR_CLASSES[team]}`} />}
      <LazyAvatar src={user?.avatar_url} alt={user?.username ?? ''} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {user && (
            <Flag
              code={user.country_code}
              alt={user.country_code}
              className="h-3"
              title={user.country?.name ?? user.country_code}
            />
          )}
          {user ? (
            <UserLink userId={user.id} username={user.username} className="truncate text-sm font-semibold text-fg" />
          ) : (
            <span className="truncate text-sm text-fg-muted">{t('roomEvents.events.unknownUser')}</span>
          )}
          {!score.passed && (
            <span className="shrink-0 rounded bg-danger-soft px-1.5 text-[10px] font-bold text-danger-fg">
              {t('roomEvents.game.failed')}
            </span>
          )}
          {extraMods.length > 0 && (
            <ModsDisplay mods={extraMods} size="sm" showNoMod={false} className="ml-auto shrink-0" />
          )}
        </div>
        {judgements.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-fg-subtle">
            {judgements.map((judgement) => (
              <span key={judgement.key}>
                {judgement.label}{' '}
                <span className="font-semibold tabular-nums text-fg">{judgement.value.toLocaleString()}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-3 text-right">
        <div>
          <div className="text-[10px] text-fg-subtle">{t('roomEvents.game.combo')}</div>
          <div className="text-xs font-bold tabular-nums text-fg">{score.max_combo.toLocaleString()}x</div>
        </div>
        <div>
          <div className="text-[10px] text-fg-subtle">{t('roomEvents.game.accuracy')}</div>
          <div className="text-xs font-bold tabular-nums text-fg">{(score.accuracy * 100).toFixed(2)}%</div>
        </div>
        <div>
          <div className="text-[10px] text-fg-subtle">{t('roomEvents.game.score')}</div>
          <Link to={`/scores/${score.id}`} className="text-sm font-extrabold tabular-nums text-fg hover:text-accent">
            {score.total_score.toLocaleString()}
          </Link>
        </div>
        <img src={getRankIcon(score.rank)} alt={score.rank} className="h-8 w-8 shrink-0 object-contain" />
      </div>
    </div>
  );
};

export default RoomGameCard;
