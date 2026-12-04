import { FiBell, FiMessageCircle } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import { cn } from '../../utils/cn';

interface NavbarActivityProps {
  /** 聊天未读（频道消息/团队频道） */
  chatCount: number;
  /** 除聊天以外的通知未读 */
  notificationCount: number;
  /** 实时连接是否正常；断开时在右上角挂一个 warning 点 */
  connected: boolean;
  onOpenChat: () => void;
  onOpenNotifications: () => void;
}

const MAX = 99;

const format = (value: number) => (value > MAX ? `${MAX}+` : String(value));

/**
 * 顶栏的聊天 + 通知合体按钮：一个圆角容器、两半各自可点。
 */
export default function NavbarActivity({
  chatCount,
  notificationCount,
  connected,
  onOpenChat,
  onOpenNotifications,
}: NavbarActivityProps) {
  const { t } = useTranslation();

  const halves = [
    {
      key: 'chat',
      label: t('nav.chat'),
      icon: FiMessageCircle,
      count: chatCount,
      onClick: onOpenChat,
    },
    {
      key: 'notifications',
      label: t('nav.notifications'),
      icon: FiBell,
      count: notificationCount,
      onClick: onOpenNotifications,
    },
  ] as const;

  return (
    <div className="relative flex items-center rounded-md border border-line bg-surface-2/70">
      {halves.map((half, index) => {
        const unread = half.count > 0;
        const Icon = half.icon;

        return (
          <div key={half.key} className="flex items-center">
            {index > 0 && <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />}
            <button
              type="button"
              onClick={half.onClick}
              title={
                unread
                  ? `${half.label} · ${half.count}`
                  : `${half.label} · ${t('nav.activityNoUnread')}`
              }
              aria-label={
                unread
                  ? `${half.label}，${t('common.unreadCount', { count: half.count })}`
                  : half.label
              }
              className={cn(
                'flex h-8 items-center gap-1.5 px-2 transition-colors',
                'hover:bg-surface-3',
                index === 0 ? 'rounded-l-md' : 'rounded-r-md',
              )}
            >
              <Icon size={16} className={unread ? 'text-accent fill-accent' : 'text-fg-muted'} />
              <span
                className={cn(
                  // 窄屏（<1280）只留图标：登录/注册与语言切换需要这段宽度
                  'hidden min-w-[1.25rem] text-center text-sm font-semibold tabular-nums lg:inline-block',
                  unread ? 'text-accent' : 'text-fg-subtle opacity-50'
                )}
              >
                {format(half.count)}
              </span>
            </button>
          </div>
        );
      })}

      {!connected && (
        <span
          className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-warning ring-2 ring-[var(--navbar-bg)]"
          title={t('common.realtimeDisconnected')}
        />
      )}
    </div>
  );
}
