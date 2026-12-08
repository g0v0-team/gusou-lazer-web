import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { FaChevronDown, FaChevronUp } from 'react-icons/fa';
import { Tooltip } from 'react-tooltip';
import Avatar from '../UI/Avatar';
import GameModeSelector from '../UI/GameModeSelector';
import RankHistoryChart from '../UI/RankHistoryChart';
import PlayerRankCard from './PlayerRankCard';
import StatsCard from './StatsCard';
import Flag from '../primitives/Flag';
import { useProfileColor } from '@/contexts/ProfileColorContext';
import { getCountryName } from '@/utils/countryName';
import { cn } from '@/utils/cn';
import type { GameMode, User } from '@/types';

/**
 * 资料页主卡片的上半部分：标题栏 + 模式选择、头图、头像与用户名、排名 / 折线 / 徽章 / 统计。
 */

interface ProfileHeroCardProps {
  user: User;
  selectedMode: GameMode;
  onModeChange: (mode: GameMode) => void;
  isCoverExpanded: boolean;
  onToggleCover: () => void;
  onAvatarUpdate?: (avatarUrl: string) => void;
  isRankHistoryUpdating?: boolean;
  rankHistoryAnimationKey?: number;
  /** 同一页面渲染多个实例时给 tooltip 加前缀，否则同 id 会抢同一份浮层内容 */
  tooltipScope?: string;
}

/** 卡片内所有区块共用的一条 gutter */
const SECTION_X = 'px-3 md:px-6';

const formatPlayTime = (seconds: number | undefined): string => {
  if (!seconds) return '0m';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts: string[] = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  return parts.join(' ') || '0m';
};

/** 头图懒加载 + blur 过渡 */
const CoverImage: React.FC<{ src?: string; alt?: string; isExpanded: boolean }> = ({
  src,
  alt = 'cover',
  isExpanded,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  // 默认背景图
  const defaultCover = '/image/backgrounds/layered-waves-haikei.svg';
  // 如果没有提供 src 或加载失败，使用默认背景
  const displaySrc = !src || error ? defaultCover : src;

  useEffect(() => {
    if (!ref.current) return;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setInView(true);
            io.disconnect();
          }
        });
      },
      { rootMargin: '200px' }
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  // 动态高度：展开时显示，收起时不显示
  const heightClass = isExpanded ? 'h-[180px] md:h-[288px]' : 'h-0';

  return (
    <div ref={ref} className={cn('relative w-full overflow-hidden transition-[height] duration-300', heightClass)}>
      {/* 兜底底色：图片还没到之前不至于是一块空白 */}
      <div className="absolute inset-0 bg-linear-to-br from-surface-2 via-surface to-surface-3" />

      {inView && displaySrc && (
        <img
          src={displaySrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 w-full h-full object-cover transition duration-500 ${loaded ? 'opacity-100 blur-0' : 'opacity-0 blur-md'}`}
          onLoad={() => setLoaded(true)}
          onError={() => {
            // 如果不是默认图片才设置错误状态
            if (displaySrc !== defaultCover) {
              setError(true);
            }
          }}
        />
      )}

      {/* 黑色顶层渐变，保证文字可读 */}
      <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/35 via-black/10 to-transparent" />
    </div>
  );
};

/** 排名入口：有排名时是真链接，没有排名时退化成不可点的占位，不再出现「#—」 */
const RankLink: React.FC<{
  label: string;
  value: number | null | undefined;
  to: string;
  emptyLabel: string;
  ariaLabel: string;
}> = ({ label, value, to, emptyLabel, ariaLabel }) => {
  const hasRank = typeof value === 'number' && value > 0;

  if (!hasRank) {
    return (
      <div className="flex min-w-[7.25rem] flex-col justify-center rounded-lg border border-line bg-surface-2 px-3 py-2">
        <span className="text-2xs text-fg-subtle">{label}</span>
        <span className="text-sm font-bold text-fg-subtle">{emptyLabel}</span>
      </div>
    );
  }

  return (
    <Link
      to={to}
      aria-label={ariaLabel}
      className="group flex min-w-[7.25rem] flex-col justify-center rounded-lg border border-line bg-surface-2 px-3 py-2 transition-colors hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span className="text-2xs text-fg-subtle">{label}</span>
      <span className="text-xl font-bold tabular-nums text-profile-color group-hover:text-accent">
        #{value.toLocaleString()}
      </span>
    </Link>
  );
};

const ProfileHeroCard: React.FC<ProfileHeroCardProps> = ({
  user,
  selectedMode,
  onModeChange,
  isCoverExpanded,
  onToggleCover,
  onAvatarUpdate,
  isRankHistoryUpdating = false,
  rankHistoryAnimationKey = 0,
  tooltipScope = '',
}) => {
  const { t } = useTranslation();
  const { profileColor } = useProfileColor();
  const scoped = (id: string) => `${tooltipScope}${id}`;

  const stats = user.statistics_rulesets?.[selectedMode] ?? user.statistics;
  const gradeCounts = stats?.grade_counts ?? { ssh: 0, ss: 0, sh: 0, s: 0, a: 0 };
  const playTime = formatPlayTime(stats?.play_time);
  const user_achievements = Array.isArray(user.user_achievements)
    ? user.user_achievements.filter((a): a is { achievement_id: number; achieved_at: string } => {
        if (typeof a !== 'object' || a === null) return false;
        const achievement = a as { achievement_id?: unknown; achieved_at?: unknown };
        return typeof achievement.achievement_id === 'number' && typeof achievement.achieved_at === 'string';
      })
    : undefined;

  const coverUrlRaw = user.cover_url || user.cover?.url || undefined;
  const coverUrl =
    coverUrlRaw === 'https://assets.ppy.sh/user-profile-covers/default.jpeg'
      ? '/image/backgrounds/bgcover.jpg'
      : coverUrlRaw;

  const countryCode = user.country?.code?.toUpperCase();
  const countryName = countryCode ? getCountryName(t, countryCode, user.country?.name) : undefined;
  const teamName = user.team?.name;
  const teamShortName = user.team?.short_name;
  // 战队名连同旗帜做成链接：点哪儿都能进战队页，模式一起带过去（战队页按模式看统计）
  const teamPath = user.team?.id ? `/teams/${user.team.id}?mode=${selectedMode}` : undefined;
  const teamLabel = (
    <>
      <Flag src={user.team?.flag_url} alt={t('common.media.teamFlag')} className="h-4 md:h-4.5" />
      {/* 简称是次要信息：淡色，且与全称重复时不再占位 */}
      {teamShortName && teamShortName !== teamName && (
        // 简称只在 md 以上出现：窄屏那点宽度留给全称，不然会被挤成一词一行
        <span className="hidden shrink-0 font-mono text-xs text-fg-subtle md:inline">{`[${teamShortName}]`}</span>
      )}
      <span className="wrap-break-word underline-offset-2 group-hover:underline">{teamName}</span>
    </>
  );

  // 展开头图时头像与右侧文本一起上浮。两者布局盒相同、位移相同，文本才会垂直居中于
  // 头像的可见区域；只移头像的话，头像越往上，文本相对它就越偏下（会低于头像底缘）。
  // 位移只走 transform，不进布局流，信息条高度恒定，开合不顶动下面内容。
  const heroLift = isCoverExpanded ? 'md:-translate-y-9' : 'md:translate-y-0';

  // 排名入口落到排行榜的对应视图：全球榜不带国家筛选，地区榜带上自己的国家代码
  const rankingBase = `/rankings?mode=${selectedMode}&tab=users&type=performance`;
  const globalRankPath = rankingBase;
  const countryRankPath = countryCode ? `${rankingBase}&country=${countryCode}` : globalRankPath;

  return (
    <>
      {/* 头部栏 + 模式选择 */}
      <div
        className={cn(
          'relative z-10 flex items-center justify-between gap-3 border-b border-card',
          'bg-transparent py-3 text-fg md:rounded-t-2xl md:bg-card md:py-4',
          SECTION_X
        )}
      >
        <div className="flex shrink-0 items-center gap-3">
          <div className="h-6 w-1 rounded-full bg-profile-color" />
          <div className="text-base font-bold whitespace-nowrap md:text-lg">{t('profile.info.title')}</div>
        </div>
        <GameModeSelector selectedMode={selectedMode} onModeChange={onModeChange} variant="compact" className="" />
      </div>

      {/* 头图懒加载 */}
      <div className="overflow-hidden">
        <CoverImage src={coverUrl} alt={`${user.username} cover`} isExpanded={isCoverExpanded} />
      </div>

      {/* 头像与基本信息条 */}
      <div
        className={cn(
          'flex items-center gap-3 border-b border-card bg-transparent py-4 md:gap-5 md:bg-card md:py-5',
          SECTION_X
        )}
      >
        {/* 头像与文本同一位移量，展开时一起骑到封面上 */}
        <div className={cn('shrink-0 transition-transform duration-300', heroLift)}>
          <Avatar
            userId={user.id}
            username={user.username}
            avatarUrl={user.avatar_url}
            size="xl"
            shape="rounded"
            editable={false}
            className="ring-1 ring-black/10 md:h-28! md:w-28! md:min-h-28! md:min-w-28! dark:ring-white/15"
            onAvatarUpdate={onAvatarUpdate}
          />
        </div>

        {/* 用户名 + 国家/地区 + 战队：跟头像同步上浮，否则展开时会沉到头像底缘以下 */}
        <div className={cn('min-w-0 flex-1 transition-transform duration-300', heroLift)}>
          <h1 className="wrap-break-word text-xl leading-tight font-bold text-fg md:text-3xl">{user.username}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-fg-muted">
            {countryCode && (
              <span className="flex min-w-0 items-center gap-2">
                <Flag
                  code={countryCode.toLowerCase()}
                  alt={countryName ?? countryCode}
                  className="h-4 cursor-help md:h-4.5"
                />
                <span className="wrap-break-word">{countryName}</span>
              </span>
            )}

            {teamName &&
              (teamPath ? (
                <Link
                  to={teamPath}
                  className="group flex min-w-0 items-center gap-2 rounded-sm transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {teamLabel}
                </Link>
              ) : (
                <span className="flex min-w-0 items-center gap-2">{teamLabel}</span>
              ))}
          </div>
        </div>

        {/* 展开/收起按钮 */}
        <button
          onClick={onToggleCover}
          className="grid h-8 w-8 shrink-0 place-items-center self-start rounded-full bg-surface-2 text-sm text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg md:h-10 md:w-10 md:text-base"
          aria-label={isCoverExpanded ? t('profile.userPage.collapseCover') : t('profile.userPage.expandCover')}
          data-tooltip-id={scoped('cover-toggle-tooltip')}
          data-tooltip-content={
            isCoverExpanded ? t('profile.userPage.collapseCover') : t('profile.userPage.expandCover')
          }
        >
          {isCoverExpanded ? <FaChevronUp /> : <FaChevronDown />}
        </button>
      </div>

      {/* Tooltips */}
      <Tooltip id={scoped('country-tooltip')} />
      <Tooltip id={scoped('team-tooltip')} />
      <Tooltip id={scoped('cover-toggle-tooltip')} />

      {/* 排名 + 折线 + 徽章 / 右侧统计列 */}
      <div className={cn('border-b border-card bg-transparent py-4 md:bg-card md:py-5', SECTION_X)}>
        <div className="flex flex-col gap-5 md:flex-row md:gap-6">
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            {/* 排名：两个可点入口，分别落到对应模式的全球榜 / 地区榜 */}
            <div className="flex flex-wrap gap-2">
              <RankLink
                label={t('profile.info.globalRank')}
                value={stats?.global_rank}
                to={globalRankPath}
                emptyLabel={t('profile.info.unranked')}
                ariaLabel={t('profile.info.viewGlobalRanking')}
              />
              <RankLink
                label={t('profile.info.countryRank')}
                value={stats?.country_rank}
                to={countryRankPath}
                emptyLabel={t('profile.info.unranked')}
                ariaLabel={t('profile.info.viewCountryRanking')}
              />
            </div>

            <RankHistoryChart
              rankHistory={user.rank_history}
              isUpdatingMode={isRankHistoryUpdating}
              refreshAnimationKey={rankHistoryAnimationKey}
              selectedModeColor={profileColor}
              delay={0.4}
              height="8rem"
            />

            <PlayerRankCard
              stats={stats}
              playTime={playTime}
              user_achievements={user_achievements}
              gradeCounts={gradeCounts}
            />
          </div>

          {/* 右侧统计：跟着自身内容走，不再撑满整列高度 */}
          <div className="w-full shrink-0 md:w-64">
            <div className="rounded-lg border border-line bg-surface-2 p-3">
              <StatsCard stats={stats} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ProfileHeroCard;
