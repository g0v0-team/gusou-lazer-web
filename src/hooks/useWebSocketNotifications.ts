import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { notificationsAPI } from '@/utils/api';
import { apiCache } from '@/utils/apiCache';
import { API_BASE_URL } from '@/utils/api';
import { isRecord } from '@/utils/typeGuards';
import { isChannelNotification, normalizeNotification } from '@/utils/notificationNormalize';
import { getNotificationDisplay, toToastText } from '@/utils/notificationText';
import type { SocketMessage, APINotification, ChatMessage, User } from '@/types';
import { showCustomToast } from '@/components/customToastUtils';

// 生成唯一通知 ID 的函数
let notificationIdCounter = 0;
const generateUniqueNotificationId = (): number => {
  return Date.now() * 10000 + (++notificationIdCounter % 10000);
};

// 相对 endpoint 必须解析到 API 源，而不是页面源：
// 前端与 API 可能不同域，用 window.location.host 会把 WebSocket 连到 Next 自己身上，
// 浏览器里看着“已连接”，实际永远收不到任何推送。
const buildWebSocketUrl = (endpoint: string, token: string): string => {
  const separator = (value: string) => (value.includes('?') ? '&' : '?');

  if (/^wss?:\/\//i.test(endpoint)) {
    return `${endpoint}${separator(endpoint)}access_token=${encodeURIComponent(token)}`;
  }

  if (/^https?:\/\//i.test(endpoint)) {
    const wsEndpoint = endpoint.replace(/^http/i, 'ws');
    return `${wsEndpoint}${separator(wsEndpoint)}access_token=${encodeURIComponent(token)}`;
  }

  let origin: string;
  try {
    const base = new URL(API_BASE_URL, window.location.origin);
    origin = base.protocol === 'https:' ? `wss://${base.host}` : `ws://${base.host}`;
  } catch {
    const protocol = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
    origin = `${protocol}${window.location.host}`;
  }

  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${origin}${path}${separator(path)}access_token=${encodeURIComponent(token)}`;
};

const toOptionalString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;
const toStringValue = (value: unknown): string =>
  typeof value === 'string' ? value : String(value ?? '');
const toNumberValue = (value: unknown): number =>
  typeof value === 'number' ? value : Number(value ?? 0);
const toBooleanValue = (value: unknown): boolean =>
  typeof value === 'boolean' ? value : Boolean(value);
const getCachedUserName = (userId: number | undefined): string | undefined =>
  userId === undefined ? undefined : apiCache.getCachedUser(userId)?.username;

const toChatMessage = (value: unknown): ChatMessage | null => {
  if (!isRecord(value)) return null;
  if (
    !('message_id' in value) ||
    !('channel_id' in value) ||
    !('content' in value) ||
    !('sender_id' in value) ||
    !('timestamp' in value)
  )
    return null;
  return {
    message_id: toNumberValue(value.message_id),
    channel_id: toNumberValue(value.channel_id),
    content: toStringValue(value.content),
    timestamp: toStringValue(value.timestamp),
    sender_id: toNumberValue(value.sender_id),
    is_action: toBooleanValue(value.is_action),
    sender: isRecord(value.sender) ? (value.sender as unknown as User) : undefined,
    uuid: toOptionalString(value.uuid),
  };
};

interface UseWebSocketNotificationsProps {
  isAuthenticated: boolean;
  currentUser?: User | null;
  onNewMessage?: (message: ChatMessage) => void;
  onNewNotification?: (notification: APINotification) => void;
  // 频道成员关系变化（chat.channel.join / chat.channel.part），用于同步服务端返回的频道权限
  onChannelEvent?: (event: string, data: unknown) => void;
}

// ---------------- 全局单例状态，防止重复建立多个 WebSocket 连接 ----------------
let globalWsRef: WebSocket | null = null; // 共享连接
let globalConnecting = false; // 连接中标记
let globalIsConnected = false; // 全局连接状态
let globalConnectionError: string | null = null; // 全局连接错误
const globalMessageListeners = new Set<(m: ChatMessage) => void>();
const globalNotificationListeners = new Set<(n: APINotification) => void>();
const globalChannelListeners = new Set<(event: string, data: unknown) => void>();
const globalConnectionStateListeners = new Set<
  (connected: boolean, error: string | null) => void
>(); // 连接状态监听器
let globalEndpointCache: string | null = null; // 端点缓存

// 分发函数
const dispatchChatMessage = (msg: ChatMessage) => {
  if (globalMessageListeners.size === 0) {
    messageBuffer.push(msg);
    return;
  }
  globalMessageListeners.forEach((fn) => {
    try {
      fn(msg);
    } catch (e) {
      console.error('分发聊天消息给监听器失败', e);
    }
  });
};
const dispatchNotification = (n: APINotification) => {
  if (globalNotificationListeners.size === 0) {
    notificationBuffer.push(n);
    return;
  }
  globalNotificationListeners.forEach((fn) => {
    try {
      fn(n);
    } catch (e) {
      console.error('分发通知给监听器失败', e);
    }
  });
};
const dispatchChannelEvent = (event: string, data: unknown) => {
  globalChannelListeners.forEach((fn) => {
    try {
      fn(event, data);
    } catch (e) {
      console.error('分发频道事件给监听器失败', e);
    }
  });
};
const dispatchConnectionState = (connected: boolean, error: string | null) => {
  globalIsConnected = connected;
  globalConnectionError = error;
  globalConnectionStateListeners.forEach((fn) => {
    try {
      fn(connected, error);
    } catch (e) {
      console.error('分发连接状态给监听器失败', e);
    }
  });
};

// 缓冲队列（在监听器尚未挂载时暂存）
const messageBuffer: ChatMessage[] = [];
const notificationBuffer: APINotification[] = [];

export const useWebSocketNotifications = ({
  isAuthenticated,
  currentUser,
  onNewMessage,
  onNewNotification,
  onChannelEvent,
}: UseWebSocketNotificationsProps) => {
  const { t } = useTranslation();
  const [isConnected, setIsConnected] = useState(globalIsConnected);
  const [connectionError, setConnectionError] = useState<string | null>(globalConnectionError);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 5;
  const reconnectDelayBase = 1000;
  const endpointCacheRef = useRef<string | null>(null);
  const lastConnectAttemptRef = useRef<number>(0);
  const connectionThrottleMs = 2000; // 2秒内不重复连接

  // 获取WebSocket端点（带缓存）
  const getWebSocketEndpoint = useCallback(async (): Promise<string | null> => {
    if (!isAuthenticated) {
      endpointCacheRef.current = null;
      globalEndpointCache = null;
      return null;
    }
    // 先用全局缓存
    if (globalEndpointCache) return globalEndpointCache;
    if (endpointCacheRef.current) return endpointCacheRef.current;
    try {
      const response = await notificationsAPI.getNotifications();
      endpointCacheRef.current = response.notification_endpoint || null;
      globalEndpointCache = endpointCacheRef.current;
      return endpointCacheRef.current;
    } catch (error) {
      console.error('Failed to get notification endpoint:', error);
      return null;
    }
  }, [isAuthenticated]);

  // 发送消息到WebSocket
  const sendMessage = useCallback((message: SocketMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  // 处理WebSocket消息
  const handleMessage = useCallback(
    (event: MessageEvent) => {
      try {
        const message: SocketMessage = JSON.parse(event.data);
        console.log('WebSocket收到原始消息:', message);

        // 频道成员关系变化：服务端在加入/退出后会推一份带 current_user_attributes 的频道数据
        if (message.event === 'chat.channel.join' || message.event === 'chat.channel.part') {
          dispatchChannelEvent(message.event, message.data);
        }

        // 处理各种聊天消息事件
        if (
          message.event === 'chat.message.new' ||
          message.event === 'new_message' ||
          message.event === 'message'
        ) {
          const chatData = message.data as
            | { messages?: ChatMessage[]; message?: unknown; users?: User[] }
            | undefined;
          console.log('聊天事件数据:', chatData);

          if (chatData?.messages) {
            console.log('处理消息数组:', chatData.messages);
            // 注意：不能再按 sender_id === 自己 过滤。
            // 同一账号在 lazer 与网页同时在线时，lazer 发出的消息 sender_id 就是自己，
            // 过滤掉会导致网页永远收不到 lazer 的发言。去重交给 message_id。
            chatData.messages.forEach((msg) => {
              dispatchChatMessage(msg);
            });
          } else if (chatData?.message) {
            // 可能是单个消息而不是数组
            const msg = toChatMessage(chatData.message);
            if (!msg) return;
            dispatchChatMessage(msg);
          } else if (chatData && typeof chatData === 'object') {
            // 可能消息数据直接在data中
            dispatchChatMessage(chatData as ChatMessage);
          }
        }
        // 处理直接的消息格式（服务器直接发送ChatMessage格式的数据）
        else if (
          message.data &&
          typeof message.data === 'object' &&
          'message_id' in message.data &&
          'channel_id' in message.data &&
          'content' in message.data &&
          'sender_id' in message.data &&
          'timestamp' in message.data
        ) {
          // 服务器直接发送ChatMessage格式的消息
          console.log('处理直接ChatMessage格式:', message.data);
          const chatMessage: ChatMessage = {
            message_id: message.data.message_id as number,
            channel_id: message.data.channel_id as number,
            content: message.data.content as string,
            timestamp: message.data.timestamp as string,
            sender_id: message.data.sender_id as number,
            is_action: (message.data.is_action as boolean) || false,
            sender: isRecord(message.data.sender)
              ? (message.data.sender as unknown as User)
              : undefined,
            uuid: message.data.uuid as string | undefined,
          };

          // 同样不按 sender_id 过滤：多端登录时自己发的消息也要落到消息列表（按 id 去重）
          dispatchChatMessage(chatMessage);
        }
        // 如果消息本身就是ChatMessage格式（没有嵌套在data中）
        else if (
          'message_id' in message &&
          'channel_id' in message &&
          'content' in message &&
          'sender_id' in message &&
          'timestamp' in message
        ) {
          // 消息直接是ChatMessage格式
          console.log('处理直接消息格式（无嵌套）:', message);
          const chatMessage = toChatMessage(message);
          if (!chatMessage) return;

          dispatchChatMessage(chatMessage);
        }

        // 处理新通知（旧事件名，data 形状与 new 一致）
        else if (message.event === 'new_private_notification') {
          const notification = normalizeNotification(message.data, {
            fallbackId: generateUniqueNotificationId(),
          });
          if (!notification) return;

          if (
            isChannelNotification(notification) &&
            notification.source_user_id !== undefined &&
            notification.source_user_id === currentUser?.id
          ) {
            return;
          }

          dispatchNotification(notification);
          const senderName = getCachedUserName(notification.source_user_id);
          showCustomToast({
            ...toToastText(getNotificationDisplay(t, notification, senderName)),
            sourceUserId: notification.source_user_id,
            type: 'default',
          });
        }

        // 处理新通知事件：私聊、团队消息、成就解锁、团队申请都在这里
        else if (message.event === 'new') {
          // 服务端推送的 data 带真实 notification id，必须原样保留：
          // 标记已读按这个 id 匹配 user_notifications.notification_id，
          // 以前用伪造 id，导致 mark-read 永远是空操作。
          const notification = normalizeNotification(message.data, {
            fallbackId: generateUniqueNotificationId(),
          });
          if (!notification) return;

          if (
            isChannelNotification(notification) &&
            notification.source_user_id !== undefined &&
            notification.source_user_id === currentUser?.id
          ) {
            return;
          }

          dispatchNotification(notification);

          const detailType = notification.details.type;
          const toastType: 'pm' | 'team' | 'default' =
            detailType === 'pm' ? 'pm' : detailType === 'team' ? 'team' : 'default';
          const senderName = getCachedUserName(notification.source_user_id);

          showCustomToast({
            ...toToastText(getNotificationDisplay(t, notification, senderName)),
            sourceUserId: notification.source_user_id,
            type: toastType,
          });
        }

        // 处理错误消息
        if (message.error) {
          console.error('WebSocket error:', message.error);
          setConnectionError(message.error);
        }
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    },
    [onNewMessage, onNewNotification, currentUser, t]
  );

  // 重新绑定处理函数（单例复用）
  useEffect(() => {
    if (globalWsRef) {
      console.log('[WebSocket] 重新绑定 onmessage 处理函数 (依赖更新, 单例)');
      globalWsRef.onmessage = handleMessage;
      wsRef.current = globalWsRef;
    }
  }, [handleMessage]);

  // 注册监听器（组件层）
  useEffect(() => {
    // 注册连接状态监听器
    const connectionStateListener = (connected: boolean, error: string | null) => {
      setIsConnected(connected);
      setConnectionError(error);
    };
    globalConnectionStateListeners.add(connectionStateListener);

    if (onNewMessage) {
      globalMessageListeners.add(onNewMessage);
    }
    if (onNewNotification) {
      globalNotificationListeners.add(onNewNotification);
    }
    if (onChannelEvent) {
      globalChannelListeners.add(onChannelEvent);
    }
    // 回放缓冲（只在新增监听器时执行一次）
    if (onNewMessage && messageBuffer.length) {
      console.log(`[WebSocket] 回放缓冲消息 ${messageBuffer.length} 条`);
      messageBuffer.splice(0).forEach((m) => {
        try {
          onNewMessage(m);
        } catch (error) {
          console.error('回放缓冲处理失败', error);
        }
      });
    }
    if (onNewNotification && notificationBuffer.length) {
      console.log(`[WebSocket] 回放缓冲通知 ${notificationBuffer.length} 条`);
      notificationBuffer.splice(0).forEach((n) => {
        try {
          onNewNotification(n);
        } catch (error) {
          console.error('回放缓冲处理失败', error);
        }
      });
    }
    return () => {
      globalConnectionStateListeners.delete(connectionStateListener);
      if (onNewMessage) globalMessageListeners.delete(onNewMessage);
      if (onNewNotification) globalNotificationListeners.delete(onNewNotification);
      if (onChannelEvent) globalChannelListeners.delete(onChannelEvent);
      // 不再在每次监听器清理时立即关闭连接，避免由于组件重渲染导致的闪断。
      // 连接关闭交由 disconnect()（认证失效或真正卸载）管理。
    };
  }, [onNewMessage, onNewNotification, onChannelEvent]);

  // WebSocket连接
  const connect = useCallback(async () => {
    if (!isAuthenticated) return;

    // 节流机制：避免频繁连接
    const now = Date.now();
    if (now - lastConnectAttemptRef.current < connectionThrottleMs) {
      console.log('连接请求过于频繁，已跳过');
      return;
    }
    lastConnectAttemptRef.current = now;

    // 若全局连接已存在并且未关闭，复用
    if (
      globalWsRef &&
      (globalWsRef.readyState === WebSocket.OPEN || globalWsRef.readyState === WebSocket.CONNECTING)
    ) {
      console.log('[WebSocket] 复用已有全局连接');
      wsRef.current = globalWsRef;
      if (globalWsRef.readyState === WebSocket.OPEN) {
        // 同步当前连接状态到本地状态
        setIsConnected(globalIsConnected);
        setConnectionError(globalConnectionError);
      }
      return;
    }
    if (globalConnecting) {
      console.log('[WebSocket] 已在建立连接中，跳过新建');
      return;
    }
    globalConnecting = true;

    const endpoint = await getWebSocketEndpoint();
    if (!endpoint) {
      dispatchConnectionState(false, 'Failed to get WebSocket endpoint');
      return;
    }

    try {
      dispatchConnectionState(false, null);

      // 构建WebSocket URL，添加认证参数
      const token = localStorage.getItem('access_token');
      if (!token) {
        dispatchConnectionState(false, 'No access token available');
        return;
      }

      // 确保endpoint是完整的WebSocket URL
      const wsUrl = buildWebSocketUrl(endpoint, token);
      const ws = new WebSocket(wsUrl);
      globalWsRef = ws;

      ws.onopen = () => {
        console.log('WebSocket connected (单例)');
        dispatchConnectionState(true, null);
        reconnectAttemptsRef.current = 0;
        globalConnecting = false;

        // 发送启动消息
        ws.send(
          JSON.stringify({
            event: 'chat.start',
          })
        );
      };
      ws.onmessage = handleMessage;

      ws.onclose = (event) => {
        console.log('WebSocket disconnected (单例):', event.code, event.reason);
        dispatchConnectionState(false, null);
        if (wsRef.current === ws) wsRef.current = null;
        if (globalWsRef === ws) globalWsRef = null;
        globalConnecting = false;

        // 自动重连
        if (
          isAuthenticated &&
          (globalMessageListeners.size > 0 || globalNotificationListeners.size > 0) &&
          reconnectAttemptsRef.current < maxReconnectAttempts
        ) {
          const delay = reconnectDelayBase * Math.pow(2, reconnectAttemptsRef.current);
          reconnectAttemptsRef.current++;

          console.log(
            `Attempting to reconnect in ${delay}ms (attempt ${reconnectAttemptsRef.current})`
          );

          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, delay);
        } else {
          dispatchConnectionState(false, 'Connection lost and max reconnect attempts reached');
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error (单例):', error);
        console.log('WebSocket URL:', wsUrl);
        console.log('Endpoint:', endpoint);
        dispatchConnectionState(false, `WebSocket connection error: ${endpoint}`);
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);
      dispatchConnectionState(false, 'Failed to create WebSocket connection');
      globalConnecting = false;
    }
  }, [isAuthenticated, getWebSocketEndpoint, handleMessage]);

  // 断开连接
  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    // 只有当没有剩余监听器时才真正关闭全局连接
    const shouldClose = globalMessageListeners.size === 0 && globalNotificationListeners.size === 0;
    if (shouldClose && globalWsRef) {
      try {
        if (globalWsRef.readyState === WebSocket.OPEN) {
          globalWsRef.send(JSON.stringify({ event: 'chat.end' }));
        }
        globalWsRef.close();
      } catch {
        /* ignore */
      }
      globalWsRef = null;
    }
    if (wsRef.current && wsRef.current !== globalWsRef) {
      try {
        wsRef.current.close();
      } catch {
        /* ignore */
      }
      wsRef.current = null;
    }
    globalConnecting = false;
    dispatchConnectionState(false, null);
    reconnectAttemptsRef.current = 0;

    // 清理缓存
    if (shouldClose) {
      endpointCacheRef.current = null;
      globalEndpointCache = null;
      lastConnectAttemptRef.current = 0;
    }
  }, []);

  // 管理连接状态
  useEffect(() => {
    if (isAuthenticated) {
      connect();
    } else {
      disconnect();
    }
    return () => {
      disconnect();
    };
  }, [isAuthenticated]);

  // 页面可见性变化时重连
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isAuthenticated && !isConnected) {
        connect();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, isConnected, connect]);

  return {
    isConnected,
    connectionError,
    sendMessage,
    reconnect: connect,
  };
};
