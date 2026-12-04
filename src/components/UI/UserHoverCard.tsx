import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  autoUpdate,
  flip,
  FloatingPortal,
  offset,
  shift,
  useDismiss,
  useFloating,
  useFocus,
  useHover,
  useInteractions,
  safePolygon,
} from '@floating-ui/react';
import toast from 'react-hot-toast';
import Avatar from './Avatar';
import Flag from '../primitives/Flag';
import { apiCache } from '../../utils/apiCache';
import { friendsAPI, handleApiError } from '../../utils/api';
import { useAuth } from '../../hooks/useAuth';
import { MessageCenterContext } from '../../contexts/messageCenterContextCore';
import type { User } from '../../types';
import { Bell, Check, CircleUser, Heart, MessageCircle, Plus } from 'lucide-react';

/**
 * 关注关系缓存：同一会话内反复开合卡片不再打关系接口。
 * 关注动作成功后就地更新，失败回滚。
 * `followsMe` 一并存下来，取消关注后重开仍能知道对方是否关注我。
 */
interface RelationshipSnapshot {
  following: boolean;
  followsMe: boolean;
}
const relationshipCache = new Map<number, RelationshipSnapshot>();

/** 三个视觉态：没关注 / 单向关注 / 互相关注 */
type FollowState = 'none' | 'following' | 'mutual';

interface UserHoverCardProps {
  userId?: number | null;
  username: string;
  avatarUrl?: string | null;
  /** 已知封面，省掉打开卡片后才发现是空的那一下 */
  coverUrl?: string | null;
  /** 已知作图关注者数（`mapping_follower_count`），卡片打开后仍以接口数据为准 */
  mappingFollowerCount?: number;
  /** 在轻量场景（例如列表内）关掉，避免一屏挂几十个浮层 */
  disabled?: boolean;
  children: React.ReactNode;
}

interface CardBodyProps {
  userId: number | null;
  username: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  mappingFollowerCount?: number;
  profile: User | null;
  isFollowing: boolean;
  /** 互相关注：对方也关注了我。视觉上要和单向「已关注」明显区分 */
  isMutual: boolean;
  isRelationshipReady: boolean;
  isBusy: boolean;
  isSelf: boolean;
  /** 能发私信才显示那颗按钮（未登录 / 自己 / 无 id 时不显示） */
  canMessage: boolean;
  onToggleFollow: () => void;
  onMessage: () => void;
  onNavigate?: () => void;
}

/** 无封面时用个人色相兜底 */
const bannerGradient = (hue: number): string =>
  `linear-gradient(135deg, hsl(${hue} 62% 46%) 0%, hsl(${(hue + 48) % 360} 58% 34%) 100%)`;

/**
 * 关注态图标，对齐资料页复合按钮的语言
 */
const FollowIcon: React.FC<{ state: FollowState }> = ({ state }) => {
  if (state === 'mutual') {
    return <Heart aria-hidden className="h-4 w-4 shrink-0" />;
  }
  if (state === 'following') {
    return <Check aria-hidden className="h-4 w-4 shrink-0" />;
  }
  return <Plus aria-hidden className="h-4 w-4 shrink-0" />;
};

const CardBody: React.FC<CardBodyProps> = ({
  userId,
  username,
  avatarUrl,
  coverUrl,
  mappingFollowerCount,
  profile,
  isFollowing,
  isMutual,
  isRelationshipReady,
  isBusy,
  isSelf,
  canMessage,
  onToggleFollow,
  onMessage,
  onNavigate,
}) => {
  const { t } = useTranslation();

  const displayName = profile?.username ?? username;
  const avatar = profile?.avatar_url ?? avatarUrl ?? null;
  const cover = profile?.cover_url || profile?.cover?.url || coverUrl || null;
  const mappingFollowers = profile?.mapping_follower_count ?? mappingFollowerCount;
  const hue = typeof profile?.profile_hue === 'number' ? profile.profile_hue : 205;
  const country = profile?.country;

  const followState: FollowState = isMutual ? 'mutual' : isFollowing ? 'following' : 'none';
  const followLabel =
    followState === 'mutual'
      ? t('common.hoverCard.mutual')
      : followState === 'following'
        ? t('common.hoverCard.following')
        : t('common.hoverCard.follow');
  const subscribeTitle =
    typeof mappingFollowers === 'number'
      ? t('common.hoverCard.subscribeMappingHint', { count: mappingFollowers })
      : t('common.hoverCard.subscribeMapping');

  return (
    <div className="w-72 overflow-hidden rounded-lg border border-line bg-surface shadow-lg">
      <div className="relative h-16 w-full overflow-hidden bg-surface-2">
        {cover ? (
          <img src={cover} alt="" className="h-full w-full object-cover" draggable={false} />
        ) : (
          <div className="h-full w-full" style={{ background: bannerGradient(hue) }} />
        )}
      </div>

      <div className="px-4 pb-4">
        <div className="-mt-8">
          <Avatar
            userId={userId ?? undefined}
            username={displayName}
            avatarUrl={avatar ?? undefined}
            size="lg"
            shape="circle"
            className="ring-4 ring-surface"
          />
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <span className="truncate text-base font-semibold text-fg">{displayName}</span>
          {country?.code && (
            <Flag
              src={undefined}
              code={country.code}
              alt={country.name ?? country.code}
              className="h-3 w-auto shrink-0"
            />
          )}
        </div>

        <div className="mt-3 flex gap-2">
          {!isSelf && (
            <button
              type="button"
              onClick={onToggleFollow}
              disabled={!isRelationshipReady || isBusy}
              title={
                followState === 'none'
                  ? undefined
                  : t('common.hoverCard.unfollowAction', { name: displayName })
              }
              className={`flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                followState === 'none'
                  ? 'bg-accent-solid text-accent-fg hover:opacity-90'
                  : followState === 'mutual'
                    ? 'border border-accent/30 bg-accent/10 text-accent hover:bg-accent/15'
                    : 'bg-surface-2 text-fg-muted hover:bg-surface-3'
              }`}
            >
              <FollowIcon state={followState} />
              <span className="truncate">{followLabel}</span>
            </button>
          )}
          {/*
            订阅作图：与关注按钮同一套「图标 + 文字」语言。
            TODO: 没有写接口（OpenAPI 里只有 `follow_user_mapping` 字段与计数，没有订阅端点），
            所以它不是切换按钮，点进去在资料页操作；人数放在 title / aria-label 里，
            不占按钮宽度。
          */}
          <Link
            to={`/users/${userId}`}
            onClick={onNavigate}
            title={subscribeTitle}
            aria-label={subscribeTitle}
            className="flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md bg-surface-2 px-2 text-xs font-semibold text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Bell aria-hidden className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t('common.hoverCard.subscribeMapping')}</span>
          </Link>
        </div>

        <div className="mt-2 flex gap-2">
          {canMessage && (
            <button
              type="button"
              onClick={onMessage}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-line text-xs font-medium text-fg-muted transition-colors hover:border-accent/40 hover:text-accent"
            >
              <MessageCircle aria-hidden className="h-4 w-4" />
              {t('common.hoverCard.message')}
            </button>
          )}
          <Link
            to={`/users/${userId}`}
            onClick={onNavigate}
            className="flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-line text-xs font-medium text-fg-muted transition-colors hover:border-accent/40 hover:text-accent"
          >
            <CircleUser aria-hidden className="h-4 w-4" />
            {t('common.hoverCard.viewProfile')}
          </Link>
        </div>
      </div>
    </div>
  );
};

/** 纯静态展示，供设计台离线截图（不挂任何浮层与请求） */
export const UserHoverCardPreview: React.FC<{
  username: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  mappingFollowerCount?: number;
  isFollowing?: boolean;
  isMutual?: boolean;
}> = ({
  username,
  avatarUrl,
  coverUrl,
  mappingFollowerCount = 0,
  isFollowing = false,
  isMutual = false,
}) => (
  <CardBody
    userId={null}
    username={username}
    avatarUrl={avatarUrl}
    coverUrl={coverUrl}
    mappingFollowerCount={mappingFollowerCount}
    profile={null}
    isFollowing={isFollowing}
    isMutual={isMutual}
    isRelationshipReady
    isBusy={false}
    isSelf={false}
    canMessage
    onToggleFollow={() => {}}
    onMessage={() => {}}
  />
);

/**
 * 悬停资料卡。
 *
 * 触发：鼠标停留 300ms，或键盘 Tab 到触发元素。触屏不启用——那里没有悬停，
 * 半屏卡片会挡住列表，用户想要的是直接进资料页。
 * 关闭：移开 150ms 后收起；`safePolygon` 让斜向移动到卡片上的路径不中断。
 *
 * 浮层挂在 `z-tooltip`：聊天的消息中心本身在 `z-modal`，普通 `z-pop` 会被它盖住。
 */
const UserHoverCard: React.FC<UserHoverCardProps> = ({
  userId,
  username,
  avatarUrl,
  coverUrl,
  mappingFollowerCount,
  disabled = false,
  children,
}) => {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  // 刻意不用 useMessageCenter：卡片可能被渲染在没有 Provider 的场景（设计台预览、单元渲染），
  // 那里整个私信入口直接不出现，而不是抛错。
  const messageCenter = useContext(MessageCenterContext);
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<User | null>(null);
  const [relationship, setRelationship] = useState<RelationshipSnapshot | null>(null);
  const isFollowing = relationship?.following ?? false;
  // 双方都关注才算互相关注；只我自己关注 = 单向关注
  const isMutual = isFollowing && Boolean(relationship?.followsMe);
  const isRelationshipReady = relationship !== null;
  const [isBusy, setIsBusy] = useState(false);
  // 触屏与「无精确指针」设备不挂 hover：SSR 首帧一律 false，避免水合不一致
  const [canHover, setCanHover] = useState(false);

  const linkable = typeof userId === 'number' && Number.isFinite(userId) && userId > 0;
  const isSelf = Boolean(linkable && user?.id === userId);
  const enabled = linkable && !disabled;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setCanHover(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  const { refs, floatingStyles, context } = useFloating({
    open: open && enabled,
    onOpenChange: setOpen,
    placement: 'bottom-start',
    strategy: 'fixed',
    middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })],
    whileElementsMounted: autoUpdate,
  });

  const hover = useHover(context, {
    enabled: canHover && enabled,
    move: false,
    restMs: 300,
    delay: { open: 300, close: 150 },
    handleClose: safePolygon({ blockPointerEvents: false }),
  });
  // 键盘用户：聚焦触发元素就展开，Esc 收起；卡片里的按钮仍可 Tab 进入
  const focus = useFocus(context, { enabled });
  const dismiss = useDismiss(context, { enabled, outsidePress: true, escapeKey: true });
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, focus, dismiss]);

  /**
   * 滚动即收起：卡片是 fixed 定位，跟随滚动会一直压在消息列表上方。
   * 延迟挂监听，避开「键盘 focus 触发的滚动」把刚打开的卡片立刻关掉。
   */
  useEffect(() => {
    if (!context.open) return;
    let detach = () => {};
    const timer = window.setTimeout(() => {
      const close = () => setOpen(false);
      window.addEventListener('scroll', close, true);
      detach = () => window.removeEventListener('scroll', close, true);
    }, 250);
    return () => {
      window.clearTimeout(timer);
      detach();
    };
  }, [context.open]);

  useEffect(() => {
    if (!context.open || !linkable) return;
    let alive = true;

    // 未登录时关系接口必然 401，且会连带触发 friends/blocks 兜底请求，直接跳过
    if (!isAuthenticated) {
      setRelationship(null);
    } else if (relationshipCache.has(userId)) {
      setRelationship(relationshipCache.get(userId) as RelationshipSnapshot);
    } else {
      setRelationship(null);
      friendsAPI
        .checkRelationship(userId)
        .then((result) => {
          if (!alive) return;
          const snapshot: RelationshipSnapshot = {
            following: Boolean(result?.is_following),
            followsMe: Boolean(result?.is_followed),
          };
          relationshipCache.set(userId, snapshot);
          setRelationship(snapshot);
        })
        .catch(() => {
          // 失败也不留空：给一个「未关注」快照，按钮至少可点
          if (alive) setRelationship({ following: false, followsMe: false });
        });
    }

    apiCache
      .getUser(userId)
      .then((data) => {
        if (alive && data) setProfile(data);
      })
      .catch(() => {
        /* 卡片有 props 兜底，拉不到就少两行信息 */
      });

    return () => {
      alive = false;
    };
  }, [context.open, isAuthenticated, linkable, userId]);

  const handleToggleFollow = useCallback(async () => {
    if (!linkable || isSelf || !isAuthenticated || isBusy) return;

    const previous = relationship ?? { following: false, followsMe: false };
    const next: RelationshipSnapshot = {
      // 关注成功时，如果对方本来就关注我，立刻就是互相关注
      following: !previous.following,
      followsMe: previous.followsMe,
    };
    setRelationship(next);
    setIsBusy(true);
    try {
      if (next.following) await friendsAPI.addFriend(userId);
      else await friendsAPI.removeFriend(userId);
      relationshipCache.set(userId, next);
      toast.success(
        next.following
          ? t('common.hoverCard.followed', { name: username })
          : t('common.hoverCard.unfollowed', { name: username })
      );
    } catch (error) {
      setRelationship(previous);
      handleApiError(error);
    } finally {
      setIsBusy(false);
    }
  }, [
    isAuthenticated,
    isBusy,
    isSelf,
    linkable,
    relationship,
    userId,
    username,
    t,
  ]);

  const canMessage = linkable && !isSelf && isAuthenticated && Boolean(messageCenter);

  /** 收起卡片再唤起消息中心：否则浮层会压在新打开的覆盖层上面 */
  const handleMessage = useCallback(() => {
    if (!linkable || isSelf || !messageCenter) return;
    setOpen(false);
    messageCenter.openMessageCenter('channels', {
      userId,
      username,
      avatarUrl: profile?.avatar_url ?? avatarUrl ?? null,
    });
  }, [avatarUrl, isSelf, linkable, messageCenter, profile?.avatar_url, userId, username]);

  const body = useMemo(
    () => (
      <CardBody
        userId={linkable ? userId : null}
        username={username}
        avatarUrl={avatarUrl}
        coverUrl={coverUrl}
        mappingFollowerCount={mappingFollowerCount}
        profile={profile}
        isFollowing={isFollowing}
        isMutual={isMutual}
        isRelationshipReady={isRelationshipReady}
        isBusy={isBusy}
        isSelf={isSelf}
        canMessage={canMessage}
        onToggleFollow={handleToggleFollow}
        onMessage={handleMessage}
        onNavigate={() => setOpen(false)}
      />
    ),
    [
      avatarUrl,
      canMessage,
      coverUrl,
      handleMessage,
      handleToggleFollow,
      isBusy,
      isFollowing,
      isMutual,
      isRelationshipReady,
      isSelf,
      linkable,
      mappingFollowerCount,
      profile,
      userId,
      username,
    ]
  );

  if (!enabled) return <>{children}</>;

  return (
    <>
      {/* 触发元素多带 `truncate`：包一层后必须自己也是块级裁剪容器，否则长昵称会撑破行宽 */}
      <span ref={refs.setReference} {...getReferenceProps()} className="block min-w-0 max-w-full truncate">
        {children}
      </span>
      {context.open && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
            className="z-tooltip"
          >
            {body}
          </div>
        </FloatingPortal>
      )}
    </>
  );
};

export default UserHoverCard;
