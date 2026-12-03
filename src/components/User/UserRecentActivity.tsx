import type { TFunction } from 'i18next';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { userAPI } from '../../utils/api';
import type { UserActivity } from '../../types';
import { getUserPageSsrActivityLimit } from '../../utils/userPageSsr';
import { getModeIconClass, getModeLabel } from '../../utils/modeIcon';
import { cn } from '../../utils/cn';
import { Button, EmptyState, Skeleton, Spinner } from '../primitives';
import BeatmapLink from '../UI/BeatmapLink';
import {
  ArrowDown,
  Check,
  Heart,
  Info,
  PenLine,
  RefreshCw,
  SquarePen,
  Trash,
  TrendingUp,
  Trophy,
  Upload,
  UserPen,
} from 'lucide-react';

interface UserRecentActivityProps {
  userId: number;
  className?: string;
  initialActivities?: UserActivity[];
  initialHasMore?: boolean;
  /** 列表最大高度（px）；传 null 表示不限高，仅设计台预览用 */
  maxHeight?: number | null;
}

/** 列表最大高度：超过就内部滚动，主列长度可预测（用户要求「原位 + 限高」） */
const LIST_MAX_HEIGHT = 420;

// 时间格式化函数
const formatTimeAgo = (dateString: string, t: TFunction): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) {
    return t('profile.activities.timeAgo.justNow');
  } else if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return t('profile.activities.timeAgo.minutesAgo', { count: minutes });
  } else if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return t('profile.activities.timeAgo.hoursAgo', { count: hours });
  } else if (diffInSeconds < 2592000) {
    const days = Math.floor(diffInSeconds / 86400);
    return t('profile.activities.timeAgo.daysAgo', { count: days });
  } else if (diffInSeconds < 31536000) {
    const months = Math.floor(diffInSeconds / 2592000);
    return t('profile.activities.timeAgo.monthsAgo', { count: months });
  } else {
    const years = Math.floor(diffInSeconds / 31536000);
    return t('profile.activities.timeAgo.yearsAgo', { count: years });
  }
};

// 评级图标映射
const getRankIcon = (rank: string) => {
  const rankImageMap: Record<string, string> = {
    SSH: '/image/grades/SS-Silver.svg', // SS-Silver
    SS: '/image/grades/SS.svg',
    SH: '/image/grades/S-Silver.svg', // S-Silver
    S: '/image/grades/S.svg',
    A: '/image/grades/A.svg',
    B: '/image/grades/B.svg',
    C: '/image/grades/C.svg',
    D: '/image/grades/D.svg',
    F: '/image/grades/F.svg',
  };
  return rankImageMap[rank] || rankImageMap['F'];
};

/**
 * 活动类型图标。
 */
const getActivityIcon = (type: string) => {
  const iconClass = 'h-4 w-4';

  switch (type) {
    case 'rank':
      return <TrendingUp className={`${iconClass} text-accent`} />;
    case 'rank_lost':
      return <ArrowDown className={`${iconClass} text-fg-subtle`} />;
    case 'achievement':
      return <Trophy className={`${iconClass} text-warning`} />;
    case 'beatmapset_upload':
      return <Upload className={`${iconClass} text-accent`} />;
    case 'beatmapset_approve':
      return <Check className={`${iconClass} text-success`} />;
    case 'beatmapset_revive':
      return <RefreshCw className={`${iconClass} text-accent`} />;
    case 'beatmapset_update':
      return <PenLine className={`${iconClass} text-accent`} />;
    case 'beatmapset_delete':
      return <Trash className={`${iconClass} text-fg-subtle`} />;
    case 'user_support_again':
    case 'user_support_first':
    case 'user_support_gift':
      return <Heart className={`${iconClass} text-danger`} />;
    case 'username_change':
      return <UserPen className={`${iconClass} text-accent`} />;
    case 'userpageUpdate':
      return <SquarePen className={`${iconClass} text-accent`} />;
    default:
      return <Info className={`${iconClass} text-fg-subtle`} />;
  }
};

/** 谱面集类事件取标题/链接：优先 beatmapset，回落到 beatmap（两种字段后端都用过） */
const getSetTitle = (activity: UserActivity) =>
  activity.beatmapset?.title ?? activity.beatmap?.title;
const getSetUrl = (activity: UserActivity) => activity.beatmapset?.url ?? activity.beatmap?.url;

/** 标题栏：加载 / 错误 / 正常三种状态共用，装饰条固定为 accent（不再随个人色闪变） */
const ActivityHeader: React.FC<{ title: string }> = ({ title }) => (
  <div className="mb-4 flex items-center gap-3">
    <div className="h-6 w-1 rounded-full bg-accent" />
    <h3 className="text-xl font-bold text-fg">{title}</h3>
  </div>
);

/** 谱面集类事件共用一条渲染：一句文案 + 谱面链接，避免五种类型各写一遍 */
const SetActivity: React.FC<{ label: string; activity: UserActivity }> = ({ label, activity }) => {
  const title = getSetTitle(activity);
  const url = getSetUrl(activity);

  return (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span>{label}</span>
      {title && (
        <BeatmapLink
          beatmapUrl={url}
          className="max-w-full truncate font-medium text-accent hover:underline"
          title={title}
        >
          {title}
        </BeatmapLink>
      )}
    </span>
  );
};

// 获取活动描述
const getActivityDescription = (activity: UserActivity, t: TFunction) => {
  switch (activity.type) {
    case 'rank':
      return (
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <span>{t('profile.activities.types.rank.prefix')}</span>
          <BeatmapLink
            beatmapUrl={activity.beatmap?.url}
            className="max-w-full truncate font-medium text-accent hover:underline"
            title={activity.beatmap?.title}
          >
            {activity.beatmap?.title}
          </BeatmapLink>
          <span>{t('profile.activities.types.rank.middle')}</span>
          {activity.scorerank && (
            /* 源文件 32 × 21.9（宽高比 ≈1.46）；原来写死 h-4 w-4 会压成方形、
               实际图案只有 11px 高。改成只给高度、宽度自动，撑满 24px 行高。 */
            <img
              src={getRankIcon(activity.scorerank || 'C')}
              alt={activity.scorerank}
              className="h-6 w-auto shrink-0 object-contain"
            />
          )}
          <span>{t('profile.activities.types.rank.grade')}</span>
          {activity.rank && (
            <span>
              {t('profile.activities.types.rank.rankPrefix')}
              <span className="font-semibold tabular-nums text-fg">{activity.rank}</span>
            </span>
          )}
        </span>
      );
    case 'rank_lost':
      return (
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <span>{t('profile.activities.types.rankLost.prefix')}</span>
          <BeatmapLink
            beatmapUrl={activity.beatmap?.url}
            className="max-w-full truncate font-medium text-accent hover:underline"
            title={activity.beatmap?.title}
          >
            {activity.beatmap?.title}
          </BeatmapLink>
          <span className="text-fg-muted">{t('profile.activities.types.rankLost.suffix')}</span>
        </span>
      );
    case 'achievement':
      return (
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <span>{t('profile.activities.types.achievement')}</span>
          {activity.achievement && (
            <a
              href={`https://inex.osekai.net/medals/${activity.achievement.name || activity.achievement.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="max-w-full truncate font-medium text-accent hover:underline"
              title={activity.achievement.name || activity.achievement.slug}
            >
              {activity.achievement.name || activity.achievement.slug}
            </a>
          )}
        </span>
      );
    case 'beatmapset_upload':
      return <SetActivity label={t('profile.activities.types.beatmapUpload')} activity={activity} />;
    case 'beatmapset_approve':
      return (
        <SetActivity
          label={`${t('profile.activities.types.beatmapRanked')}:`}
          activity={activity}
        />
      );
    case 'beatmapset_revive':
      return (
        <SetActivity label={t('profile.activities.types.beatmapRevived')} activity={activity} />
      );
    case 'beatmapset_update':
      return (
        <SetActivity label={t('profile.activities.types.beatmapUpdate')} activity={activity} />
      );
    case 'beatmapset_delete':
      return (
        <SetActivity label={t('profile.activities.types.beatmapDeleted')} activity={activity} />
      );
    case 'username_change':
      return <span>{t('profile.activities.types.usernameChange')}</span>;
    case 'userpageUpdate':
      return <span>{t('profile.activities.types.userpageUpdate')}</span>;
    case 'user_support_again':
      return <span>{t('profile.activities.types.supportAgain')}</span>;
    case 'user_support_first':
      return <span>{t('profile.activities.types.supportFirst')}</span>;
    case 'user_support_gift':
      return <span>{t('profile.activities.types.supportGift')}</span>;
    default:
      return <span>{t('profile.activities.types.activity')}</span>;
  }
};

/**
 * 一条活动的 meta：模式 + 相对时间。
 * 模式用仓库已有的 Extra 图标字体（`fa-extra-mode-*`），未知模式回落成文字；
 * 图标态用 sr-only 保留可读文本，屏幕阅读器不会只剩一个空 <i>。
 * 宽屏靠右成列（`hidden sm:flex`），窄屏落回描述下方（`sm:hidden`），共用同一份 DOM 内容。
 */
const ActivityMeta: React.FC<{ activity: UserActivity; className?: string }> = ({
  activity,
  className,
}) => {
  const { t } = useTranslation();
  const iconClass = getModeIconClass(activity.mode);

  return (
    <div className={cn('items-center gap-1.5 text-xs text-fg-subtle', className)}>
      {activity.mode && (
        <>
          {iconClass ? (
            <span
              className="inline-flex items-center text-sm text-fg-muted"
              title={getModeLabel(activity.mode)}
            >
              <i className={iconClass} aria-hidden />
              <span className="sr-only">{getModeLabel(activity.mode)}</span>
            </span>
          ) : (
            <span>{activity.mode}</span>
          )}
        </>
      )}
      <span className="tabular-nums">{formatTimeAgo(activity.createdAt, t)}</span>
    </div>
  );
};

const UserRecentActivity: React.FC<UserRecentActivityProps> = ({
  userId,
  className = '',
  initialActivities,
  initialHasMore,
  maxHeight = LIST_MAX_HEIGHT,
}) => {
  const { t } = useTranslation();
  const activityLimit = getUserPageSsrActivityLimit();
  const hasInitialActivities = initialActivities !== undefined;
  const [activities, setActivities] = useState<UserActivity[]>(() => initialActivities ?? []);
  const [loading, setLoading] = useState(!hasInitialActivities);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialHasMore ?? true);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(() => initialActivities?.length ?? 0);

  const initializedUserIdRef = useRef<number | null>(null);

  const loadActivities = useCallback(
    async (reset = false) => {
      try {
        const currentOffset = reset ? 0 : offset;

        if (reset) {
          setLoading(true);
          setError(null);
        } else {
          setLoadingMore(true);
        }

        const response = await userAPI.getRecentActivity(userId, activityLimit, currentOffset);

        // 假设 API 返回一个数组，没有 has_more 字段时，判断返回的数据是否小于请求的数量
        const newActivities = Array.isArray(response) ? response : [];
        const hasMoreData = newActivities.length === activityLimit; // 如果返回的数量等于请求的数量，可能还有更多

        if (reset) {
          setActivities(newActivities);
          setOffset(newActivities.length);
        } else {
          setActivities((prev) => [...prev, ...newActivities]);
          setOffset((prev) => prev + newActivities.length);
        }

        setHasMore(hasMoreData);
      } catch (err) {
        console.error('Failed to load user activities:', err);
        setError(t('profile.activities.loadFailed'));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [activityLimit, offset, t, userId]
  );

  useEffect(() => {
    if (!userId) return;

    if (initializedUserIdRef.current === userId) return;
    initializedUserIdRef.current = userId;

    setActivities(initialActivities ?? []);
    setOffset(initialActivities?.length ?? 0);
    setHasMore(initialHasMore ?? true);
    setError(null);

    if (initialActivities === undefined) {
      void loadActivities(true);
    } else {
      setLoading(false);
    }
  }, [initialActivities, initialHasMore, loadActivities, userId]);

  const handleLoadMore = () => {
    if (!loadingMore && hasMore) {
      loadActivities(false);
    }
  };

  const title = t('profile.activities.title');

  if (loading) {
    return (
      <div className={className}>
        <ActivityHeader title={title} />
        <div className="space-y-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} lines={2} />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={className}>
        <ActivityHeader title={title} />
        <EmptyState
          title={error}
          action={
            <Button variant="ghost" size="sm" onClick={() => void loadActivities(true)}>
              {t('common.retry')}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className={className}>
      <ActivityHeader title={title} />

      {activities.length === 0 ? (
        <EmptyState title={t('profile.activities.noActivities')} className="py-6" />
      ) : (
        <>
          <div
            className="overflow-y-auto pr-1"
            style={maxHeight === null ? undefined : { maxHeight }}
          >
            <ol className="relative space-y-3 pl-6">
              {/* 时间轴竖线：起止都落在首/末节点的圆心（圆心在 12px） */}
              <span aria-hidden className="absolute bottom-3 left-[2.5px] top-3 w-px bg-line" />

              {activities.map((activity) => (
                <li key={activity.id} className="relative">
                  {/* 节点圆点：6px，top 9px ⇒ 圆心 12px，与首行文字、图标、右侧 meta 同一水平线 */}
                  <span
                    aria-hidden
                    className="absolute -left-6 top-[9px] h-1.5 w-1.5 rounded-full bg-line-strong"
                  />

                  {/* 首行统一 24px（leading-6 + h-6）：图标、文字、右侧信息都在这条线上居中对齐 */}
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-6 shrink-0 items-center">
                      {getActivityIcon(activity.type)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="text-sm leading-6 text-fg">
                        {getActivityDescription(activity, t)}
                      </div>

                      {/* 一份 meta：窄屏落回描述下方，宽屏移到右侧 */}
                      <ActivityMeta activity={activity} className="mt-0.5 flex sm:hidden" />
                    </div>

                    <ActivityMeta
                      activity={activity}
                      className="hidden h-6 shrink-0 sm:flex"
                    />
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {hasMore && (
            <div className="mt-3 flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="min-w-24"
              >
                {loadingMore ? (
                  <>
                    <Spinner size="sm" />
                    <span>{t('profile.activities.loading')}</span>
                  </>
                ) : (
                  <span>{t('profile.activities.loadMore')}</span>
                )}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default UserRecentActivity;
