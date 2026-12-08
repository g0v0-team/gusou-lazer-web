import type { TFunction } from 'i18next';
import type { APINotification } from '@/types';

const readDetail = (details: Record<string, unknown>, key: string): string | undefined => {
  const value = details[key];
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
};

/** 第一行的类型标签：类型大写，频道名保留原始大小写 */
export interface NotificationLabel {
  /** 类型本身，渲染时大写 */
  type: string;
  /** 频道名等补充信息，保持原始大小写 */
  channel?: string;
}

/**
 * 卡片要渲染的三行文字，结构对齐 lazer 的聊天通知：
 * `私聊消息` / `mrekk` / `今晚打不打多人？`
 */
export interface NotificationDisplay {
  /** 第一行：通知类型，小字主题色；团队申请这类没有次级信息的不给 */
  label?: NotificationLabel;
  /** 第二行：主标题——谁发的、成就名等 */
  title: string;
  /** 第三行：具体内容 */
  body: string;
}

/**
 * 通知的“来源”在后端语义上属于谁：
 * - `sender`：真实发送者（私聊、团队频道、提及），头像有意义
 * - `applicant`：团队申请的申请人，头像有意义
 * - `none`：来源不可用或没有意义（成就、申请结果由系统产生；公告以频道为准）
 */
export type NotificationSourceKind = 'sender' | 'applicant' | 'none';

export const getNotificationSourceKind = (name: string): NotificationSourceKind => {
  switch (name) {
    case 'channel_message':
    case 'channel_team':
    case 'channel_mention':
      return 'sender';
    case 'team_application_store':
      return 'applicant';
    default:
      return 'none';
  }
};

/**
 * 通知的三行文案。覆盖 realtime 实际会产生的类型，
 * 未识别的类型退回通知名本身，方便发现后端新增类型。
 *
 * @param sourceUserName 发送者用户名（调用方从用户缓存解析），缺省时显示“未知用户”。
 */
export const getNotificationDisplay = (
  t: TFunction,
  notification: APINotification,
  sourceUserName?: string
): NotificationDisplay => {
  const fallback = (key: string) => t(`messages.notificationsPanel.fallbacks.${key}`);
  const labels = (key: string) => t(`messages.notificationsPanel.labels.${key}`);
  const details = notification.details;
  // realtime 在 details 里带了发送者用户名，比用户缓存可靠（缓存可能尚未预热）
  const userName =
    readDetail(details, 'username') ?? sourceUserName ?? t('messages.sidebar.unknownUser');
  const message = readDetail(details, 'title');
  const channel = readDetail(details, 'name');
  // 频道名只做第一行的补充信息，不能跟着类型一起大写
  const labeled = (type: string): NotificationLabel => (channel ? { type, channel } : { type });

  switch (notification.name) {
    case 'channel_message': {
      // 历史数据里团队频道也可能落到 channel_message，按 details.type 区分
      const isTeam = details.type === 'team';
      return {
        label: isTeam ? labeled(labels('teamMessage')) : { type: labels('privateMessage') },
        title: userName,
        body: message ?? t('messages.notificationsPanel.bodies.privateMessageFallback'),
      };
    }
    case 'channel_team':
      return {
        label: labeled(labels('teamMessage')),
        title: userName,
        body: message ?? fallback('message'),
      };
    case 'channel_mention':
      return {
        label: labeled(labels('mention')),
        title: t('messages.notificationsPanel.titles.mention', { userName }),
        body: message ?? fallback('message'),
      };
    // 后端枚举是 channel_announcement，channel_announce 是早期别名
    case 'channel_announce':
    case 'channel_announcement':
      return {
        label: { type: labels('announcement') },
        title: channel ?? fallback('announcement'),
        body: message ?? fallback('message'),
      };
    case 'user_achievement_unlock':
      return {
        label: { type: labels('achievement') },
        title: readDetail(details, 'title') ?? fallback('achievement'),
        body: readDetail(details, 'description') ?? fallback('achievementDescription'),
      };
    case 'team_application_store':
      return {
        title: t('messages.notificationsPanel.titles.teamApplication'),
        body: t('messages.notificationsPanel.bodies.teamApplication', {
          userName: readDetail(details, 'title') ?? userName,
        }),
      };
    case 'team_application_accept':
      return {
        title: t('messages.notificationsPanel.titles.teamApplicationAccept'),
        body: t('messages.notificationsPanel.bodies.teamApplicationAccept', {
          teamName: readDetail(details, 'title') ?? fallback('teamChannel'),
        }),
      };
    case 'team_application_reject':
      return {
        title: t('messages.notificationsPanel.titles.teamApplicationReject'),
        body: t('messages.notificationsPanel.bodies.teamApplicationReject'),
      };
    default:
      return {
        title: notification.name,
        body: t('messages.notificationsPanel.bodies.unknown'),
      };
  }
};

/** 实时 toast 只有标题和正文两行，把类型并进标题里 */
const formatNotificationLabel = (label: NotificationLabel): string =>
  label.channel ? `${label.type} · ${label.channel}` : label.type;

export const toToastText = (display: NotificationDisplay): { title: string; message: string } => ({
  title: display.label
    ? `${formatNotificationLabel(display.label)} · ${display.title}`
    : display.title,
  message: display.body,
});

/**
 * 点击通知卡片时该做什么。后端在 details 里已经给全了定位信息：
 * - 频道通知：`object_id` / `details.channel_id` 是频道 ID
 * - 成就通知：`details.slug` 是 osekai 的奖牌 slug
 * - 团队申请：`object_id` 是团队 ID
 */
export type NotificationAction =
  | { kind: 'channel'; channelId: number }
  | { kind: 'team'; teamId: number }
  | { kind: 'achievement'; url: string }
  | { kind: 'none' };

/** osekai 的奖牌页，与个人动态里的成就链接保持一致 */
const OSEKAI_MEDAL_BASE = 'https://inex.osekai.net/medals/';

export const getNotificationAction = (notification: APINotification): NotificationAction => {
  const details = notification.details ?? {};
  // details.channel_id 是数字，object_id 被 normalize 成了字符串
  const channelId = Number(details.channel_id ?? notification.object_id);

  switch (notification.name) {
    case 'channel_message':
    case 'channel_team':
    case 'channel_mention':
    case 'channel_announce':
    case 'channel_announcement':
      return Number.isFinite(channelId) && channelId > 0
        ? { kind: 'channel', channelId }
        : { kind: 'none' };

    case 'user_achievement_unlock': {
      const slug = readDetail(details, 'slug') ?? readDetail(details, 'title');
      return slug
        ? { kind: 'achievement', url: `${OSEKAI_MEDAL_BASE}${encodeURIComponent(slug)}` }
        : { kind: 'none' };
    }

    case 'team_application_store':
    case 'team_application_accept':
    case 'team_application_reject': {
      const teamId = Number(notification.object_id);
      return Number.isFinite(teamId) && teamId > 0 ? { kind: 'team', teamId } : { kind: 'none' };
    }

    default:
      return { kind: 'none' };
  }
};
