'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  Check,
  ChevronRight,
  Megaphone,
  MessageCircle,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { APINotification } from '../../types';
import { DEFAULT_AVATAR_URL, nextAvatarFallback } from '../../utils/avatar';
import {
  getNotificationAction,
  getNotificationDisplay,
  getNotificationSourceKind,
} from '../../utils/notificationText';

export interface NotificationSender {
  name?: string;
  avatarUrl?: string;
}

export interface NotificationCardProps {
  notification: APINotification;
  /** 发送者信息；类型语义上不需要来源时会被忽略 */
  sender?: NotificationSender;
  onMarkAsRead?: (notification: APINotification) => void;
  onTeamRequest?: (notification: APINotification, action: 'accept' | 'reject') => void;
  /** 点击卡片本体时的动作 */
  onActivate?: (notification: APINotification) => void;
}

type IconTone = 'orange' | 'yellow' | 'green' | 'red' | 'purple' | 'blue' | 'gray';

const ICON_TONE_CLASS: Record<IconTone, string> = {
  orange: 'bg-orange-500/20 text-orange-500',
  yellow: 'bg-yellow-500/20 text-yellow-500',
  green: 'bg-green-500/20 text-green-500',
  red: 'bg-red-500/20 text-red-500',
  purple: 'bg-purple-500/20 text-purple-500',
  blue: 'bg-blue-500/20 text-blue-500',
  gray: 'bg-gray-500/20 text-gray-500',
};

/** 类型图标：来源不可用或没有意义时用它兜底 */
const getTypeIcon = (name: string): { icon: typeof Bell; tone: IconTone } => {
  if (name === 'user_achievement_unlock') return { icon: Trophy, tone: 'yellow' };
  if (name === 'team_application_store') return { icon: UserPlus, tone: 'orange' };
  if (name === 'team_application_accept') return { icon: Check, tone: 'green' };
  if (name === 'team_application_reject') return { icon: X, tone: 'red' };
  if (name === 'channel_announce' || name === 'channel_announcement') {
    return { icon: Megaphone, tone: 'purple' };
  }
  if (name.includes('channel')) return { icon: MessageCircle, tone: 'blue' };
  return { icon: Bell, tone: 'gray' };
};

/**
 * 通知中心里单条通知的卡片，文案结构对齐 lazer：
 * 第一行是小字类型，第二行是主标题，第三行是内容。
 */
const NotificationCard = ({
  notification,
  sender,
  onMarkAsRead,
  onTeamRequest,
  onActivate,
}: NotificationCardProps) => {
  const { t } = useTranslation();

  const display = getNotificationDisplay(t, notification, sender?.name);
  // 由“人”产生的通知一定占头像位；没有真实头像时退回默认头像
  const sourceKind = getNotificationSourceKind(notification.name);
  const hasAvatarSlot = sourceKind !== 'none';
  // 频道类通知的 details.cover_url 就是发送者头像（服务端无头像时已写入默认头像），
  // 比用户缓存先到，也能覆盖缓存尚未预热的情况
  const detailAvatar =
    sourceKind === 'sender' && typeof notification.details?.cover_url === 'string'
      ? notification.details.cover_url
      : '';
  const primaryAvatar = detailAvatar || sender?.avatarUrl || DEFAULT_AVATAR_URL;
  const [avatarSrc, setAvatarSrc] = useState(primaryAvatar);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarSrc(primaryAvatar);
    setAvatarFailed(false);
  }, [primaryAvatar]);

  const showAvatar = hasAvatarSlot && !avatarFailed;
  const { icon: TypeIcon, tone } = getTypeIcon(notification.name);
  const action = getNotificationAction(notification);
  const isActionable = action.kind !== 'none' && !!onActivate;

  const handleAvatarError = () => {
    const fallback = nextAvatarFallback(avatarSrc);
    if (fallback) {
      setAvatarSrc(fallback);
      return;
    }
    setAvatarFailed(true);
  };

  // 图片可能在 hydration 之前就 404 了，那时 onError 已经错过，只能挂载时补一次
  const handleAvatarRef = (image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth === 0 && avatarSrc !== DEFAULT_AVATAR_URL) {
      setAvatarSrc(DEFAULT_AVATAR_URL);
    } else if (image?.complete && image.naturalWidth === 0) {
      setAvatarFailed(true);
    }
  };

  const handleActivate = () => {
    if (!isActionable) return;
    onActivate(notification);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      data-notification-id={notification.id}
      data-notification-name={notification.name}
      role={isActionable ? 'button' : undefined}
      tabIndex={isActionable ? 0 : undefined}
      onClick={handleActivate}
      onKeyDown={(event) => {
        if (!isActionable) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleActivate();
        }
      }}
      className={`p-3 rounded-lg border border-card bg-card transition-colors ${
        isActionable
          ? 'cursor-pointer hover:border-osu-pink/30 hover:bg-gray-50 dark:hover:bg-gray-700/40 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-osu-pink/40'
          : ''
      }`}
    >
      <div className="flex items-start space-x-3">
        <div className="shrink-0">
          {showAvatar && (
            <img
              ref={handleAvatarRef}
              src={avatarSrc}
              alt={t('messages.sidebar.avatarAlt')}
              className="w-10 h-10 rounded-lg bg-gray-100 object-cover dark:bg-gray-700"
              onError={handleAvatarError}
              draggable={false}
            />
          )}

          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center ${ICON_TONE_CLASS[tone]} ${
              showAvatar ? 'hidden' : ''
            }`}
          >
            <TypeIcon size={20} />
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              {display.label && (
                <p className="selectable-text text-[11px] font-semibold tracking-wide text-accent truncate">
                  <span className="uppercase">{display.label.type}</span>
                  {display.label.channel && (
                    <span className="font-normal"> · {display.label.channel}</span>
                  )}
                </p>
              )}

              <h3 className="selectable-text font-medium text-gray-900 dark:text-white wrap-break-word">
                {display.title}
              </h3>

              {display.body !== '' && (
                <p className="selectable-text text-sm text-gray-600 dark:text-gray-400 mt-1 wrap-break-word">
                  {display.body}
                </p>
              )}

              <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
                {new Date(notification.created_at).toLocaleString()}
              </p>
            </div>

            {isActionable && (
              <ChevronRight
                size={16}
                className="mt-1 shrink-0 text-gray-400 dark:text-gray-500"
                aria-hidden
              />
            )}
          </div>

          {notification.name === 'team_application_store' && onTeamRequest && (
            <div className="flex space-x-2 mt-3">
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  onTeamRequest(notification, 'accept');
                }}
                className="flex items-center space-x-1 px-3 py-1.5 bg-green-500 text-white text-sm rounded-md hover:bg-green-600 transition-colors"
              >
                <Check size={14} />
                <span>{t('messages.actions.accept')}</span>
              </button>
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  onTeamRequest(notification, 'reject');
                }}
                className="flex items-center space-x-1 px-3 py-1.5 bg-red-500 text-white text-sm rounded-md hover:bg-red-600 transition-colors"
              >
                <X size={14} />
                <span>{t('messages.actions.reject')}</span>
              </button>
            </div>
          )}

          {!notification.is_read && onMarkAsRead && (
            <button
              onClick={(event) => {
                event.stopPropagation();
                onMarkAsRead(notification);
              }}
              className="text-xs text-accent hover:text-accent/80 mt-2"
            >
              {t('messages.sidebar.markAsRead')}
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default NotificationCard;
