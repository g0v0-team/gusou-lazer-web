import { useState, useEffect, useCallback, useRef } from 'react';
import { notificationsAPI } from '@/utils/api';
import { apiCache } from '@/utils/apiCache';
import { isChannelNotification } from '@/utils/notificationNormalize';
import { useWebSocketNotifications } from './useWebSocketNotifications';
import type { UnreadCount, APINotification, User } from '@/types';

const EMPTY_UNREAD_COUNT: UnreadCount = {
  total: 0,
  team_requests: 0,
  private_messages: 0,
  friend_requests: 0,
};

/**
 * 未读数只从当前列表推导。以前每个改动点各写一份 switch，后端新增类型
 * （成就解锁、channel_team）必然漏加，`total` 又由三项相加得出，徽章会长期偏低。
 */
const computeUnreadCount = (notifications: APINotification[]): UnreadCount => {
  const unread = notifications.filter((notification) => !notification.is_read);
  const countOf = (predicate: (notification: APINotification) => boolean) =>
    unread.filter(predicate).length;

  const teamRequests = countOf((notification) => notification.name.startsWith('team_application'));
  const privateMessages = countOf(
    (notification) =>
      notification.name === 'channel_message' || notification.name === 'channel_team'
  );

  return {
    total: unread.length,
    team_requests: teamRequests,
    private_messages: privateMessages,
    friend_requests: 0,
  };
};

export const useNotifications = (isAuthenticated: boolean, currentUser?: User | null) => {
  const [unreadCount, setUnreadCount] = useState<UnreadCount>(EMPTY_UNREAD_COUNT);
  const [notifications, setNotifications] = useState<APINotification[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // 回调里要读最新列表/用户，但不能把它们塞进依赖数组：那会让 markAsRead
  // 等在每次列表变化后重建，并让 refresh 抓住首帧闭包（刷新直接清空的根因）。
  const notificationsRef = useRef<APINotification[]>([]);
  const currentUserIdRef = useRef<number | null>(currentUser?.id ?? null);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  useEffect(() => {
    currentUserIdRef.current = currentUser?.id ?? null;
  }, [currentUser?.id]);

  useEffect(() => {
    setUnreadCount(computeUnreadCount(notifications));
  }, [notifications]);

  const applyNotifications = useCallback(
    (updater: (previous: APINotification[]) => APINotification[]) => {
      setNotifications((previous) => {
        const next = updater(previous);
        notificationsRef.current = next;
        return next;
      });
    },
    []
  );

  const handleNewNotification = useCallback(
    (notification: APINotification) => {
      // 只过滤自己发出的频道消息回声。成就解锁、团队申请结果的通知
      // source_user_id 本来就是当前用户，过滤掉会让它们永远不实时出现。
      if (
        isChannelNotification(notification) &&
        notification.source_user_id !== undefined &&
        notification.source_user_id === currentUserIdRef.current
      ) {
        return;
      }

      if (
        notification.source_user_id !== undefined &&
        !apiCache.hasCachedUser(notification.source_user_id)
      ) {
        apiCache.getUser(notification.source_user_id).catch((error) => {
          console.error('预获取用户信息失败:', error);
        });
      }

      applyNotifications((previous) => {
        if (previous.some((item) => item.id === notification.id)) {
          return previous;
        }
        return [notification, ...previous];
      });
    },
    [applyNotifications]
  );

  const { isConnected, connectionError } = useWebSocketNotifications({
    isAuthenticated,
    currentUser,
    onNewNotification: handleNewNotification,
  });

  const fetchNotifications = useCallback(
    async (force: boolean = false, silent: boolean = false) => {
      if (!isAuthenticated) {
        return;
      }

      if (!force && notificationsRef.current.length > 0) {
        return;
      }

      // 静默拉取用于兜底轮询：不点亮界面上的加载态，否则每分钟闪一次
      if (!silent) {
        setIsLoading(true);
      }
      try {
        const response = await notificationsAPI.getGroupedNotifications();
        applyNotifications(() => response.notifications);

        const userIdsToFetch = new Set<number>();
        response.notifications.forEach((notification) => {
          if (
            notification.source_user_id !== undefined &&
            !apiCache.hasCachedUser(notification.source_user_id)
          ) {
            userIdsToFetch.add(notification.source_user_id);
          }
        });

        if (userIdsToFetch.size > 0) {
          apiCache.getUsers(Array.from(userIdsToFetch)).catch((error) => {
            console.error('批量获取通知用户信息失败:', error);
          });
        }
      } catch (error) {
        console.error('获取通知失败:', error);
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [isAuthenticated, applyNotifications]
  );

  // 初始加载
  useEffect(() => {
    if (isAuthenticated) {
      void fetchNotifications(true);
    }
  }, [isAuthenticated, fetchNotifications]);

  // 登出时清空。不要放在 fetchNotifications 里：isAuthenticated 的瞬时抖动
  // 会把列表整个抹掉，而刷新按钮又不会重新拉取。
  useEffect(() => {
    if (!isAuthenticated) {
      applyNotifications(() => []);
    }
  }, [isAuthenticated, applyNotifications]);

  // WebSocket 未连接时的兜底轮询
  useEffect(() => {
    if (isConnected || !isAuthenticated) {
      return;
    }
    const interval = setInterval(() => void fetchNotifications(true, true), 60000);
    return () => clearInterval(interval);
  }, [isConnected, isAuthenticated, fetchNotifications]);

  const refresh = useCallback(async () => {
    await fetchNotifications(true);
  }, [fetchNotifications]);

  // 标记已读：后端只返回未读，本地同步移除，卡片由页面做渐隐
  const markAsRead = useCallback(
    async (notificationId: number) => {
      const target = notificationsRef.current.find((item) => item.id === notificationId);
      if (target?.is_read) {
        return;
      }

      try {
        await notificationsAPI.markAsRead(notificationId);
        applyNotifications((previous) => previous.filter((item) => item.id !== notificationId));
      } catch (error) {
        console.error('标记通知已读失败:', error);
      }
    },
    [applyNotifications]
  );

  const removeNotification = useCallback(
    (notificationId: number) => {
      applyNotifications((previous) => previous.filter((item) => item.id !== notificationId));
    },
    [applyNotifications]
  );

  // 按对象标记已读（例如打开某个私聊），成功后同样从列表移除
  const removeNotificationByObject = useCallback(
    async (objectId: string, objectType: string) => {
      const targets = notificationsRef.current.filter(
        (item) => item.object_id === objectId && item.object_type === objectType
      );
      if (targets.length === 0) {
        return;
      }

      try {
        await notificationsAPI.markMultipleAsRead(
          targets.map((item) => ({
            object_id: Number(item.object_id),
            object_type: item.object_type,
          }))
        );
        applyNotifications((previous) =>
          previous.filter(
            (item) => !(item.object_id === objectId && item.object_type === objectType)
          )
        );
      } catch (error) {
        console.error('批量标记通知已读失败:', error);
      }
    },
    [applyNotifications]
  );

  return {
    unreadCount,
    notifications,
    isLoading,
    isConnected,
    connectionError,
    refresh,
    markAsRead,
    removeNotification,
    removeNotificationByObject,
  };
};
