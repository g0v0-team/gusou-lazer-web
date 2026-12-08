import { api } from './client';
import { normalizeNotification } from '../notificationNormalize';
import type { APINotification, NotificationsResponse } from '@/types';

const fetchNotifications = async (): Promise<NotificationsResponse> => {
  const response = await api.get('/api/v2/notifications');
  const payload = response.data as Partial<NotificationsResponse> | null | undefined;
  const notifications = (payload?.notifications ?? [])
    .map((item: unknown) => normalizeNotification(item))
    .filter((item): item is APINotification => item !== null);

  return {
    has_more: payload?.has_more === true,
    notifications,
    unread_count:
      typeof payload?.unread_count === 'number' ? payload.unread_count : notifications.length,
    notification_endpoint:
      typeof payload?.notification_endpoint === 'string' ? payload.notification_endpoint : '',
  };
};

/**
 * 同一频道只保留一条通知。只有频道通知需要这样合并：团队申请、成就解锁
 * 虽然也可能共享 object_type，但各自代表独立事件，按 object 合并会吞掉条目
 * （同一团队多个申请只剩最后一个）。
 */
const groupChannelNotifications = (notifications: APINotification[]): APINotification[] => {
  const latestByChannel = new Map<string, APINotification>();
  const others: APINotification[] = [];

  const isPreferred = (candidate: APINotification, current: APINotification): boolean => {
    if (candidate.is_read !== current.is_read) {
      return !candidate.is_read;
    }
    return new Date(candidate.created_at).getTime() > new Date(current.created_at).getTime();
  };

  notifications.forEach((notification) => {
    if (notification.object_type !== 'channel') {
      others.push(notification);
      return;
    }

    const key = `${notification.object_type}-${notification.object_id}`;
    const current = latestByChannel.get(key);
    if (!current || isPreferred(notification, current)) {
      latestByChannel.set(key, notification);
    }
  });

  return [...latestByChannel.values(), ...others].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
};

export const notificationsAPI = {
  getNotifications: fetchNotifications,

  // 不要附带 `notifications: []`：realtime 服务把它当成"显式指定了空列表"，
  // 于是整段 identities 解析被跳过，标记已读变成空操作。只发 identities 两边后端都对
  // （Python 侧会把两个字段合并，缺省即为空列表）。
  markAsRead: async (notificationId: number) => {
    await api.post(
      '/api/v2/notifications/mark-read',
      {
        identities: [{ id: notificationId }],
      },
      {
        headers: { 'Content-Type': 'application/json' },
      }
    );
  },

  markMultipleAsRead: async (
    identities: Array<{ id?: number; object_id?: number; category?: string; object_type?: string }>
  ) => {
    if (!identities || identities.length === 0) return;
    const safeIdentities = identities.map((i) => ({
      ...(i.id !== undefined ? { id: i.id } : {}),
      ...(i.object_id !== undefined ? { object_id: Number(i.object_id) } : {}),
      ...(i.category ? { category: i.category } : {}),
      ...(i.object_type ? { object_type: i.object_type } : {}),
    }));
    await api.post(
      '/api/v2/notifications/mark-read',
      {
        identities: safeIdentities,
      },
      {
        headers: { 'Content-Type': 'application/json' },
      }
    );
  },

  getUnreadCount: async () => {
    const response = await api.get('/api/v2/notifications/unread-count');
    return response.data;
  },

  getTeamRequests: async () => {
    const response = await api.get('/api/private/team-requests');
    return response.data;
  },

  getGroupedNotifications: async (): Promise<NotificationsResponse> => {
    const response = await fetchNotifications();
    return { ...response, notifications: groupChannelNotifications(response.notifications) };
  },
};
