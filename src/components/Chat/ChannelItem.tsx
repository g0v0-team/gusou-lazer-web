import React from 'react';
import { Hash, Lock, MessageCircle, Users } from 'lucide-react';
import type { ChatChannel } from '../../types';
import { DEFAULT_AVATAR_URL, nextAvatarFallback } from '../../utils/avatar';
import UnreadCount from '../primitives/UnreadCount';

interface ChannelItemProps {
  channel: ChatChannel;
  isSelected: boolean;
  onClick: () => void;
  /** 未读私信通知条数；公共频道不显示数字，只用圆点 */
  notificationUnread?: number;
}

/** 私聊频道名里可能带前缀，取首字母时先剥掉 */
const getInitial = (name: string): string => {
  const cleaned = name.replace(/^\s*(私聊|PM|DM)\s*[:：]\s*/i, '').trim();
  return cleaned.charAt(0).toUpperCase() || '?';
};

/**
 * 侧栏频道行：单行显示，不再展示消息概要。
 *
 * 图标位统一 24px——
 * - 公频/团队：圆角方形底 + `#` / 团队图标（选中时底色换主题色）；
 * - 私聊：对方圆形头像。
 * 未读：私信显示条数（来源是未读通知，与铃铛同口径），
 * 公共频道只点一个圆点——频道列表拿不到可信的按频道条数。
 */
const ChannelItem: React.FC<ChannelItemProps> = ({
  channel,
  isSelected,
  onClick,
  notificationUnread = 0,
}) => {
  // 私聊头像来源优先级：用户资料 > 服务端给的 icon > 默认头像
  const primaryAvatar = React.useMemo(() => {
    if (channel.type !== 'PM') return null;
    return channel.user_info?.avatar_url || channel.icon || DEFAULT_AVATAR_URL;
  }, [channel.type, channel.user_info?.avatar_url, channel.icon]);

  const [avatarSrc, setAvatarSrc] = React.useState<string | null>(primaryAvatar);
  const [avatarFailed, setAvatarFailed] = React.useState(false);

  React.useEffect(() => {
    setAvatarSrc(primaryAvatar);
    setAvatarFailed(false);
  }, [primaryAvatar]);

  // 有没有新消息只看「最后一条是否已读」，绝不做 ID 相减
  const hasUnreadMessages = React.useMemo(() => {
    const lastReadId = channel.last_read_id;
    const lastMessageId = channel.last_message_id;
    if (typeof lastMessageId !== 'number') return false;
    if (typeof lastReadId !== 'number') return true;
    return lastMessageId > lastReadId;
  }, [channel.last_read_id, channel.last_message_id]);

  const isPrivate = channel.type === 'PM';
  const privateUnread = isPrivate ? Math.max(notificationUnread, 0) : 0;
  // 私信有可信条数就显示条数；通知被别处清掉但确实有新消息时退回圆点
  const unreadValue = privateUnread > 0 ? privateUnread : hasUnreadMessages ? 1 : 0;
  const unreadVariant = privateUnread > 0 ? 'badge' : 'dot';

  const handleAvatarError = () => {
    // 自定义头像 404 时退到默认头像；默认头像也挂了就放弃，改画首字母
    const fallback = avatarSrc ? nextAvatarFallback(avatarSrc) : null;
    if (fallback) {
      setAvatarSrc(fallback);
      return;
    }
    setAvatarFailed(true);
  };

  const iconTileClass = `flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md transition-colors ${
    isSelected ? 'bg-osu-pink text-white' : 'bg-black/[0.06] text-text-muted dark:bg-white/[0.09]'
  }`;

  const renderChannelIcon = () => {
    switch (channel.type) {
      case 'TEAM':
        return (
          <span className={iconTileClass}>
            <Users size={13} strokeWidth={2.4} />
          </span>
        );
      case 'PRIVATE':
        return (
          <span className={iconTileClass}>
            <Lock size={12} strokeWidth={2.4} />
          </span>
        );
      case 'PUBLIC':
        return (
          <span className={iconTileClass}>
            <Hash size={14} strokeWidth={2.6} />
          </span>
        );
      default:
        return (
          <span className={iconTileClass}>
            <MessageCircle size={13} strokeWidth={2.4} />
          </span>
        );
    }
  };

  const renderIcon = () => {
    if (channel.type !== 'PM') return renderChannelIcon();

    if (avatarSrc && !avatarFailed) {
      return (
        <img
          src={avatarSrc}
          alt={channel.name}
          className="h-6 w-6 flex-shrink-0 rounded-full bg-black/[0.06] object-cover dark:bg-white/[0.09]"
          onError={handleAvatarError}
          draggable={false}
        />
      );
    }

    return (
      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-[11px] font-semibold text-text-secondary dark:bg-white/[0.09]">
        {getInitial(channel.name)}
      </span>
    );
  };

  // 私信用红色（更重要），其余频道用主题色圆点
  const badgeTone = channel.type === 'TEAM' || channel.type === 'PM' ? 'danger' : 'accent';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={isSelected ? 'true' : undefined}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
        isSelected ? 'bg-osu-pink/20' : 'hover:bg-black/[0.035] dark:hover:bg-white/[0.05]'
      }`}
    >
      {renderIcon()}

      <span
        className={`min-w-0 flex-1 truncate text-[13px] leading-4 ${
          isSelected
            ? 'font-semibold text-text-primary'
            : unreadValue > 0
              ? 'font-semibold text-text-primary'
              : 'font-medium text-text-secondary'
        }`}
      >
        {channel.name}
      </span>

      <UnreadCount
        value={unreadValue}
        variant={unreadVariant}
        tone={badgeTone}
        className="flex-shrink-0"
      />
    </button>
  );
};

export default ChannelItem;
