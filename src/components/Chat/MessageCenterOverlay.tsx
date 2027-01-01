import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import {
  FiMessageCircle,
  FiBell,
  FiChevronLeft,
  FiX,
  FiCheck,
  FiRefreshCw,
  FiAlertTriangle,
} from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
// 使用全局通知上下文，避免与 Navbar 各自实例不同步
import { useNotificationContext } from '@/contexts/useNotificationContext';
import { useMessageCenter } from '@/contexts/useMessageCenter';
import type { MessageCenterTarget } from '@/contexts/messageCenterContextCore';
import { useWebSocketNotifications } from '@/hooks/useWebSocketNotifications';
import { chatAPI, teamsAPI, resolveApiError } from '@/utils/api';
import { apiCache } from '@/utils/apiCache';
import { DEFAULT_AVATAR_URL } from '@/utils/avatar';
import { useTranslation } from 'react-i18next';

import MessageRow from './MessageRow';
import { shouldGroupWithPrevious } from './messageGrouping';
import ChannelItem from './ChannelItem';
import ChannelSection from './ChannelSection';
import MessageInput from './MessageInput';
import NotificationCard from '../Notification/NotificationCard';
import ChatLoadingOverlay from './ChatLoadingOverlay';
import PrivateMessageModal from './PrivateMessageModal';
import type { ChatChannel, ChatMessage, APINotification } from '@/types';
import { getNotificationAction } from '@/utils/notificationText';
import toast from 'react-hot-toast';
import Spinner from '../primitives/Spinner';
import EmptyState from '../primitives/EmptyState';
import Skeleton from '../primitives/Skeleton';
import Button from '../primitives/Button';
import Tabs, { tabId, tabPanelId } from '../primitives/Tabs';

// UTC时间转换为本地时间
const convertUTCToLocal = (utcTimeString: string): string => {
  try {
    const utcDate = new Date(utcTimeString);
    return utcDate.toISOString(); // 这会自动转换为本地时区显示
  } catch (error) {
    console.error('时间转换错误:', error);
    return utcTimeString;
  }
};

type TokenizedCallback = ((...args: never[]) => unknown) & { currentToken?: symbol };
type WindowWithMessageFallbackTimers = Window & { messageFallbackTimers?: Set<NodeJS.Timeout> };

// 频道列表接口只返回基础字段，权限相关字段以详情接口和 chat.channel.join 事件为准。
// 只合并这些字段，避免覆盖前端维护的展示信息（例如私聊频道的自定义标题）。
const mergeChannelMetadata = (
  channel: ChatChannel,
  serverChannel: Partial<ChatChannel>
): ChatChannel => ({
  ...channel,
  description: serverChannel.description ?? channel.description,
  icon: serverChannel.icon ?? channel.icon,
  moderated: serverChannel.moderated ?? channel.moderated,
  message_length_limit: serverChannel.message_length_limit ?? channel.message_length_limit,
  current_user_attributes: serverChannel.current_user_attributes ?? channel.current_user_attributes,
  last_read_id: serverChannel.last_read_id ?? channel.last_read_id,
  last_message_id: serverChannel.last_message_id ?? channel.last_message_id,
  users: serverChannel.users ?? channel.users,
  recent_messages: serverChannel.recent_messages ?? channel.recent_messages,
});

// 保活间隔：服务端 ActivityTimeoutSeconds 默认 60s，取 1/3 留三次余量，
// 这样即使后台标签被浏览器节流掉一拍也不会掉出接收者集合。
const CHAT_ACK_INTERVAL_MS = 20000;

/** 侧栏每节内部的顺序：最近活跃的在前，其次按名字 */
const sortChannels = (list: ChatChannel[]): ChatChannel[] =>
  [...list].sort((a, b) => {
    const byActivity = (b.last_message_id ?? 0) - (a.last_message_id ?? 0);
    return byActivity !== 0 ? byActivity : a.name.localeCompare(b.name);
  });

/**
 * 草稿私聊：频道还不存在，但用户想立刻开始写第一句话。
 *
 * `POST /chat/new` 是唯一能建私聊的接口，而且必须带正文；用户却可能想先写正文再发。
 * 所以先在侧栏插一个本地频道，首条消息发送时再换成服务端真正建好的那个。
 * 用递减的负数 id，与真实频道（正整数）永不相撞，也便于一眼认出「这是本地草稿」。
 */
const DRAFT_CHANNEL_ID_BASE = -1_000_000;
const draftChannelId = (targetUserId: number) => DRAFT_CHANNEL_ID_BASE - targetUserId;
const isDraftChannel = (channel: ChatChannel | null | undefined): boolean =>
  typeof channel?.channel_id === 'number' && channel.channel_id <= DRAFT_CHANNEL_ID_BASE;

/**
 * 频道列表由两个接口拼出来：
 * - `GET /chat/presence`：用户参与的全部频道（公有 + 团队 + 私聊），带最近消息
 * - `GET /chat/channels`：全部公有频道（含未加入的），只用来补齐列表
 *
 * 私聊/团队**只有** presence 会给，`/chat/channels` 在任何情况下都不会返回它们。
 */
const mergeChannelSources = (
  presence: ChatChannel[] | null,
  publicChannels: ChatChannel[] | null
): ChatChannel[] => {
  const byId = new Map<number, ChatChannel>();

  (publicChannels ?? []).forEach((channel) => {
    if (typeof channel?.channel_id === 'number') byId.set(channel.channel_id, channel);
  });

  (presence ?? []).forEach((channel) => {
    if (typeof channel?.channel_id !== 'number') return;
    const existing = byId.get(channel.channel_id);
    byId.set(channel.channel_id, {
      ...existing,
      ...channel,
      recent_messages: channel.recent_messages ?? existing?.recent_messages ?? [],
    });
  });

  return sortChannels([...byId.values()]);
};

// 记录每个频道已见的最大消息 ID，作为增量补拉的游标（重连/切后台/轮询都依赖它）
const raiseMessageCursor = (store: Map<number, number>, channelId: number, messageId: number) => {
  if (!Number.isFinite(channelId) || !Number.isFinite(messageId) || messageId <= 0) return;
  if (messageId > (store.get(channelId) ?? 0)) store.set(channelId, messageId);
};

type ActiveTab = 'channels' | 'notifications';

/** tab / tabpanel 的 id 基名 */
const MESSAGES_TABS_ID = 'message-center';
type ChannelSectionKey = 'public' | 'team' | 'private';

const MessageCenterContent: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { closeMessageCenter, requestedTab, requestedTarget, clearRequestedTarget } =
    useMessageCenter();
  const { user, isAuthenticated } = useAuth();
  // 内容组件在 overlay 关闭时卸载，所以直接用本次请求的标签做初值即可
  const [activeTab, setActiveTab] = useState<ActiveTab>(requestedTab);
  const [channels, _setChannels] = useState<ChatChannel[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<ChatChannel | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // 保存最新消息数组避免 WebSocket 回调闭包使用过期的 messages
  const messagesRef = useRef<ChatMessage[]>([]);
  // 每个频道的增量补拉游标（channelId -> 已见最大 message_id）
  const lastMessageIdRef = useRef<Map<number, number>>(new Map());
  // WebSocket 连接状态的前一帧，用于识别「重连成功」这一跳变
  const prevChatConnectedRef = useRef<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshingChannels, setIsRefreshingChannels] = useState(false);
  // 手动刷新通知的进行中标记（与首次加载区分，避免按钮一进页面就显示“刷新中”）
  const [isRefreshingNotifications, setIsRefreshingNotifications] = useState(false);
  // 三节的展开状态：默认全开，收起只影响当前会话
  const [collapsedSections, setCollapsedSections] = useState<Record<ChannelSectionKey, boolean>>({
    public: false,
    team: false,
    private: false,
  });
  const [isMobile, setIsMobile] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showNewPMModal, setShowNewPMModal] = useState(false);
  /**
   * 本地草稿私聊：侧栏里多出一条只有名字、没有消息的会话。
   * 首条消息发送成功后立刻换成服务端频道，发送失败则保留，方便直接重发。
   */
  const [draftChannel, setDraftChannel] = useState<ChatChannel | null>(null);
  // 频道切换/加载中：遮罩消息区与发送区，避免用户在旧内容上误操作
  const [channelLoading, setChannelLoading] = useState(false);
  const [showChannelOverlay, setShowChannelOverlay] = useState(false);
  // 当前频道历史加载失败：主区要给出「重试」，不能只剩一条 toast
  const [channelError, setChannelError] = useState(false);

  // 聊天里点用户名会跳到资料页，overlay 是全屏面板，不跟随路由就会盖住目标页面
  const openingPathRef = useRef(location.pathname);
  useEffect(() => {
    if (openingPathRef.current === location.pathname) return;
    openingPathRef.current = location.pathname;
    closeMessageCenter();
  }, [location.pathname, closeMessageCenter]);

  // 加载很快时不闪遮罩，超过 150ms 才显示
  useEffect(() => {
    if (!channelLoading) {
      setShowChannelOverlay(false);
      return;
    }
    const timer = window.setTimeout(() => setShowChannelOverlay(true), 150);
    return () => window.clearTimeout(timer);
  }, [channelLoading]);

  // 区分网络异常（无响应/超时）与服务端返回的错误
  const notifyLoadFailure = useCallback(
    (error?: unknown) => {
      toast.error(resolveApiError(error, t('messages.toasts.loadMessagesFailed')).message);
    },
    [t]
  );

  // 频道消息加载：错误向上抛出，由调用方区分「网络异常 / 其他失败」并提示
  const loadChannelMessages = useCallback(async (channelId: number): Promise<ChatMessage[]> => {
    console.log(`开始加载频道 ${channelId} 的消息`);

    const channelMessages = (await chatAPI.getChannelMessages(
      channelId,
      50,
      0,
      undefined,
      15000
    )) as ChatMessage[];

    if (!Array.isArray(channelMessages) || channelMessages.length === 0) return [];

    const messagesWithLocalTime = channelMessages.map((msg) => ({
      ...msg,
      timestamp: convertUTCToLocal(msg.timestamp),
    }));

    // 首屏数据同时作为增量补拉的起点
    messagesWithLocalTime.forEach((msg) =>
      raiseMessageCursor(lastMessageIdRef.current, channelId, msg.message_id)
    );

    console.log(`频道 ${channelId} 消息加载完成: ${messagesWithLocalTime.length} 条`);
    return messagesWithLocalTime;
  }, []);

  // 其他必要的refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const selectedChannelRef = useRef<ChatChannel | null>(null);
  const channelsRef = useRef<ChatChannel[]>([]);
  const initialLoadRef = useRef<boolean>(true); // 首次加载标记
  const userScrolledUpRef = useRef<boolean>(false); // 用户是否向上滚动离开底部
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // 同时更新状态和 ref 的 setChannels 函数
  const setChannels = useCallback(
    (value: ChatChannel[] | ((prev: ChatChannel[]) => ChatChannel[])) => {
      _setChannels((prev) => {
        const newChannels = typeof value === 'function' ? value(prev) : value;
        channelsRef.current = newChannels;
        return newChannels;
      });
    },
    []
  );

  // 把频道插入/更新到列表（同 id 覆盖元数据，但保留前端维护的私有字段）
  const upsertChannels = useCallback(
    (incoming: ChatChannel[]) => {
      if (incoming.length === 0) return;
      setChannels((prev) => {
        const byId = new Map<number, ChatChannel>();
        prev.forEach((channel) => byId.set(channel.channel_id, channel));
        incoming.forEach((channel) => {
          if (typeof channel?.channel_id !== 'number') return;
          const existing = byId.get(channel.channel_id);
          byId.set(
            channel.channel_id,
            existing ? { ...existing, ...mergeChannelMetadata(existing, channel) } : channel
          );
        });
        return sortChannels([...byId.values()]);
      });
    },
    [setChannels]
  );

  /**
   * 拉一次完整频道快照。
   *
   * `GET /chat/channels` 只返回公有频道（realtime 的实现如此），私聊和团队频道
   * 只能从 presence 拿到；所以这里必须以 presence 为主、公有列表为辅。
   */
  const loadChannelSnapshot = useCallback(async (): Promise<ChatChannel[]> => {
    const [presence, publicChannels] = await Promise.all([
      chatAPI.getPresence(15000).catch((error) => {
        console.warn('获取频道 presence 失败:', error);
        return null;
      }),
      chatAPI.getChannels().catch((error) => {
        console.warn('获取公有频道列表失败:', error);
        return null;
      }),
    ]);

    const merged = mergeChannelSources(presence, publicChannels);
    if (merged.length === 0) return merged;

    // 私聊频道补齐对方头像/昵称；presence 的 name 已经是对方用户名
    const pmTargets = merged
      .filter((channel) => channel.type === 'PM')
      .map((channel) => channel.users?.find((id) => id !== user?.id))
      .filter((id): id is number => typeof id === 'number' && id > 0);

    if (pmTargets.length === 0) return merged;

    const profiles = await apiCache
      .getUsers([...new Set(pmTargets)])
      .catch(() => new Map<number, never>());

    return merged.map((channel) => {
      if (channel.type !== 'PM') return channel;
      const targetId = channel.users?.find((id) => id !== user?.id);
      const info = targetId ? profiles.get(targetId) : undefined;
      if (!info) return channel;

      return {
        ...channel,
        name: info.username || channel.name,
        user_info: {
          id: info.id,
          username: info.username,
          avatar_url: info.avatar_url || DEFAULT_AVATAR_URL,
          cover_url: info.cover_url || info.cover?.url || '',
        },
      };
    });
  }, [user?.id]);

  // 更新频道已读状态
  const updateChannelReadStatus = useCallback((channelId: number, messageId: number) => {
    setChannels((prev) =>
      prev.map((channel) => {
        if (channel.channel_id === channelId) {
          // 更新已读ID，确保它不小于当前消息ID
          const newLastReadId = Math.max(channel.last_read_id || 0, messageId);
          console.log(
            `更新频道 ${channel.name} 已读ID: ${channel.last_read_id} -> ${newLastReadId}`
          );
          return {
            ...channel,
            last_read_id: newLastReadId,
          };
        }
        return channel;
      })
    );
  }, []);

  // 非当前频道收到新消息时推进 last_message_id，让侧栏未读角标亮起来。
  // last_read_id 缺失（列表接口不返回该字段）时用「上一条已知消息」补位，
  // 否则 ChannelItem 会因两侧字段不齐而永远判定为无未读。
  const bumpChannelLastMessage = useCallback(
    (channelId: number, messageId: number) => {
      setChannels((prev) =>
        prev.map((channel) => {
          if (channel.channel_id !== channelId) return channel;
          const previousLast = channel.last_message_id ?? 0;
          return {
            ...channel,
            last_message_id: Math.max(previousLast, messageId),
            last_read_id: channel.last_read_id ?? previousLast,
          };
        })
      );
    },
    [setChannels]
  );

  // 增量补拉：只取 since 之后的消息。WebSocket 静默失效（例如同账号多端登录时
  // 旧连接被服务端替换）或断线期间漏掉的消息，都靠这里收敛。
  const syncChannelSince = useCallback(
    async (channelId: number): Promise<{ added: number; ok: boolean }> => {
      // 草稿频道在服务端不存在，补拉必然 404：重连与轮询都会走到这里
      if (channelId <= DRAFT_CHANNEL_ID_BASE) return { added: 0, ok: true };

      const since = lastMessageIdRef.current.get(channelId) ?? 0;
      try {
        const incoming = (await chatAPI.getChannelMessages(
          channelId,
          50,
          since,
          undefined,
          10000
        )) as ChatMessage[];
        if (!Array.isArray(incoming) || incoming.length === 0) return { added: 0, ok: true };

        const normalized = incoming.map((msg) => ({
          ...msg,
          timestamp: convertUTCToLocal(msg.timestamp),
        }));
        normalized.forEach((msg) =>
          raiseMessageCursor(lastMessageIdRef.current, channelId, msg.message_id)
        );

        const maxId = normalized.reduce((max, msg) => Math.max(max, msg.message_id), 0);

        // 不是当前频道：只推进游标与未读标记，不动消息列表
        if (selectedChannelRef.current?.channel_id !== channelId) {
          bumpChannelLastMessage(channelId, maxId);
          return { added: normalized.length, ok: true };
        }

        setMessages((prev) => {
          const merged = new Map<number, ChatMessage>();
          prev.forEach((msg) => merged.set(msg.message_id, msg));
          normalized.forEach((msg) => merged.set(msg.message_id, msg));
          const all = Array.from(merged.values()).sort(
            (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          );
          messagesRef.current = all;
          return all;
        });

        return { added: normalized.length, ok: true };
      } catch (error) {
        console.warn(`增量同步频道 ${channelId} 失败:`, error);
        return { added: 0, ok: false };
      }
    },
    [bumpChannelLastMessage]
  );

  // 一次请求拿到所有已加入频道的游标（与 lazer 的 GetUpdatesRequest 同源）。
  // 仅靠推送时，同账号多端登录会让网页 socket 被顶掉且不触发 onclose，
  // 非当前频道的新消息就完全感知不到；这里用它补齐侧栏未读。
  //
  // 这个接口返回的是「用户参与的全部频道」（含私聊/团队），所以它同时是
  // 侧栏的数据补充来源：本地没有的频道要 upsert 进来（首屏之前只有公有频道）。
  const syncChannelPresence = useCallback(async (): Promise<boolean> => {
    try {
      const updates = await chatAPI.getChannelUpdates();
      const presence = updates?.presence;
      if (!Array.isArray(presence) || presence.length === 0) return true;

      setChannels((prev) => {
        const byId = new Map<number, ChatChannel>();
        prev.forEach((channel) => byId.set(channel.channel_id, channel));

        let changed = false;
        presence.forEach((serverChannel) => {
          if (typeof serverChannel?.channel_id !== 'number') return;
          const local = byId.get(serverChannel.channel_id);

          if (!local) {
            // 本地没有 → 这是从另一个客户端（lazer）新建的私聊/团队频道
            byId.set(serverChannel.channel_id, serverChannel);
            changed = true;
            return;
          }

          // 游标只前进不后退：本地已收到更新的消息时，服务端快照可能更旧
          const localLast = local.last_message_id ?? 0;
          const serverLast = serverChannel.last_message_id ?? 0;
          const lastMessageId = Math.max(localLast, serverLast);
          const lastReadId = Math.max(local.last_read_id ?? 0, serverChannel.last_read_id ?? 0);
          if (lastMessageId === localLast && lastReadId === (local.last_read_id ?? 0)) return;

          byId.set(serverChannel.channel_id, {
            ...local,
            last_message_id: lastMessageId,
            last_read_id: lastReadId,
          });
          changed = true;
        });

        return changed ? sortChannels([...byId.values()]) : prev;
      });

      return true;
    } catch (error) {
      console.warn('同步频道 presence 失败:', error);
      return false;
    }
  }, [setChannels]);

  // 使用通知系统
  const {
    notifications,
    unreadCount,
    markAsRead,
    refresh,
    removeNotification,
    removeNotificationByObject,
    isLoading: isNotificationsLoading,
  } = useNotificationContext();

  // 使用WebSocket处理实时消息
  // chatConnected 当前未在 UI 中使用，改名为 _chatConnected 以消除未使用警告
  const { isConnected: chatConnected } = useWebSocketNotifications({
    isAuthenticated,
    currentUser: user,
    onNewMessage: (message) => {
      console.log('WebSocket收到消息（处理前）:', {
        messageId: message.message_id,
        channelId: message.channel_id,
        senderId: message.sender_id,
        userId: user?.id,
        content: message.content.substring(0, 50),
        selectedChannelId: selectedChannelRef.current?.channel_id,
        selectedChannelName: selectedChannelRef.current?.name,
      });

      // 多端登录时，同账号在 lazer 发出的消息 sender_id 也等于自己，
      // 不能按 sender_id 直接丢弃（旧逻辑会导致“lazer 发言前端永远收不到”）。
      // 改为依赖 message_id 去重，只在未读标记上区分是不是自己发的。
      const isOwnMessage = message.sender_id === user?.id;

      // 只要收到就推进游标，避免补拉时把这些消息再取一遍
      raiseMessageCursor(lastMessageIdRef.current, message.channel_id, message.message_id);

      console.log('WebSocket收到消息（处理后）:', {
        messageId: message.message_id,
        channelId: message.channel_id,
        senderId: message.sender_id,
        content: message.content.substring(0, 50),
        selectedChannelId: selectedChannelRef.current?.channel_id,
        selectedChannelName: selectedChannelRef.current?.name,
      });

      // messageWithLocalTime变量在此处不再使用，因为我们直接传递原始message给addMessageToList

      // 检查是否应该添加到当前频道（使用ref确保获取最新状态）
      const currentSelectedChannel = selectedChannelRef.current;
      const shouldAddToCurrentChannel =
        currentSelectedChannel && message.channel_id === currentSelectedChannel.channel_id;

      if (shouldAddToCurrentChannel) {
        console.log('添加消息到当前频道，当前列表长度:', messagesRef.current.length);
        addMessageToList(message, 'websocket');
      } else if (currentSelectedChannel) {
        // 其他频道的新消息：推进 last_message_id 触发侧栏未读，而不是直接丢弃
        if (!isOwnMessage) {
          bumpChannelLastMessage(message.channel_id, message.message_id);
        }
        console.log(
          '消息不属于当前频道，当前频道:',
          currentSelectedChannel.channel_id,
          '消息频道:',
          message.channel_id
        );
      } else {
        if (!isOwnMessage) {
          bumpChannelLastMessage(message.channel_id, message.message_id);
        }
        console.log('没有选中的频道，尝试找到对应频道并自动选择');
        console.log('当前频道列表长度:', channelsRef.current.length);
        console.log('目标频道ID:', message.channel_id);
        console.log(
          '频道列表:',
          channelsRef.current.map((ch) => ({ id: ch.channel_id, name: ch.name }))
        );

        // 如果没有选中频道，尝试找到对应的频道并自动选择
        const targetChannel = channelsRef.current.find(
          (ch) => ch.channel_id === message.channel_id
        );
        if (targetChannel) {
          console.log('找到对应频道，自动选择:', targetChannel.name);

          // 调用selectChannel来加载历史消息和设置频道
          // 在加载完成后再添加新消息
          selectChannelAndAddMessage(targetChannel, message);
        } else {
          console.log('未找到对应频道，频道ID:', message.channel_id);

          // 如果没找到频道，可能是频道列表还没加载完，尝试重新加载频道列表
          if (channelsRef.current.length === 0) {
            console.log('频道列表为空，尝试重新加载频道');
            chatAPI
              .getChannels()
              .then((channelsData) => {
                console.log('重新加载频道完成，频道数量:', channelsData?.length || 0);
                if (channelsData) {
                  setChannels(channelsData);
                  const retryChannel = channelsData.find(
                    (ch: ChatChannel) => ch.channel_id === message.channel_id
                  );
                  if (retryChannel) {
                    console.log('重新加载后找到频道，自动选择:', retryChannel.name);
                    // 调用selectChannelAndAddMessage来处理频道选择和消息添加
                    selectChannelAndAddMessage(retryChannel, message);
                  }
                }
              })
              .catch((error) => {
                console.error('重新加载频道失败:', error);
              });
          }
        }
      }
    },
    onChannelEvent: (event, data) => {
      if (event !== 'chat.channel.join' || !data || typeof data !== 'object') return;
      const serverChannel = data as Partial<ChatChannel>;
      if (typeof serverChannel.channel_id !== 'number') return;

      setChannels((prev) =>
        prev.map((ch) =>
          ch.channel_id === serverChannel.channel_id ? mergeChannelMetadata(ch, serverChannel) : ch
        )
      );
      setSelectedChannel((prev) =>
        prev && prev.channel_id === serverChannel.channel_id
          ? mergeChannelMetadata(prev, serverChannel)
          : prev
      );
      if (selectedChannelRef.current?.channel_id === serverChannel.channel_id) {
        selectedChannelRef.current = mergeChannelMetadata(
          selectedChannelRef.current,
          serverChannel
        );
      }
    },
  });

  // 实时通道自愈：可见时按游标补拉当前频道，同时同步全部频道的 presence。
  // WebSocket 可能「假连接」（同账号多端登录时旧 socket 被服务端替换后不会触发 onclose），
  // 因此不能只依赖推送。连续失败时退避，避免服务端异常期间每 5s 打一次。
  useEffect(() => {
    if (!isAuthenticated) return;

    let stopped = false;
    let timer: number | null = null;
    let running = false;
    let failures = 0;
    let lastPresenceAt = 0;

    const schedule = (delay: number) => {
      if (stopped) return;
      timer = window.setTimeout(run, delay);
    };

    const run = async () => {
      // 单链保证：正在执行时不重入，否则 visibilitychange 会叠加出多条调度链
      if (stopped || running) return;
      running = true;
      timer = null;

      let ok = true;
      if (document.visibilityState === 'visible') {
        // 未读角标不需要 5s 精度，presence 每 10s 拉一次即可
        if (Date.now() - lastPresenceAt >= 10000) {
          ok = await syncChannelPresence();
          lastPresenceAt = Date.now();
        }
        const channelId = selectedChannelRef.current?.channel_id;
        if (channelId) {
          const result = await syncChannelSince(channelId);
          if (result.added > 0) {
            console.log(`增量补拉频道 ${channelId}: 补回 ${result.added} 条消息`);
          }
          ok = ok && result.ok;
        }
      }

      running = false;
      failures = ok ? 0 : failures + 1;
      schedule(failures >= 3 ? 30000 : failures > 0 ? 10000 : 5000);
    };

    void run();

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      // 切回标签页时立刻补一次，并重置退避
      failures = 0;
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      void run();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, syncChannelSince, syncChannelPresence]);

  // 公开频道的活跃度标记只由 /chat/ack 刷新：服务端用 `chat:channel:{id}` 的分数
  // 决定把公开消息推给谁，网页不续期就会在 ActivityTimeoutSeconds 后掉出接收者集合，
  // 表现正是「能发不能收」（自己的消息照常送达，别人的消息不再推送）。
  //
  // 单独一条调度链，不挂在上面那条补拉链上：补拉连续失败会退避到 30s，
  // 会把心跳拖到超时边缘。后台标签的计时器会被浏览器节流甚至冻结，
  // 所以回到前台时立刻补一次，不等下一个周期。
  useEffect(() => {
    if (!isAuthenticated) return;

    let stopped = false;
    let timer: number | null = null;
    let inFlight = false;

    const schedule = (delay: number) => {
      if (stopped) return;
      timer = window.setTimeout(ack, delay);
    };

    const ack = async () => {
      if (stopped || inFlight) return;
      inFlight = true;
      timer = null;
      try {
        await chatAPI.keepAlive({ timeout: 8000 });
      } catch (error) {
        // 保活失败不打扰用户：下一次心跳或补拉链会把消息收敛回来
        console.warn('聊天保活失败:', error);
      } finally {
        inFlight = false;
        schedule(CHAT_ACK_INTERVAL_MS);
      }
    };

    void ack();

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      void ack();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated]);

  // 重连成功（false -> true）时立即补一次，覆盖断线期间漏掉的消息
  useEffect(() => {
    const wasConnected = prevChatConnectedRef.current;
    prevChatConnectedRef.current = chatConnected;
    if (!chatConnected || wasConnected) return;

    // 断线期间活跃度标记可能已经过期，先续命再补拉，避免重连后继续静默丢消息
    void chatAPI.keepAlive({ timeout: 8000 }).catch(() => undefined);

    const channelId = selectedChannelRef.current?.channel_id;
    if (channelId) {
      console.log(`WebSocket 已重连，补拉频道 ${channelId} 的消息`);
      void syncChannelSince(channelId);
    }
  }, [chatConnected, syncChannelSince]);

  // 检测屏幕尺寸
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      setShowSidebar(!mobile);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // （滚动相关 useEffect 已移动到 throttledMarkAsRead 定义之后，避免提前引用）

  // 加载频道数据
  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;

    const loadChannels = async () => {
      try {
        setIsLoading(true);
        const list = await loadChannelSnapshot();
        if (cancelled) return;

        setChannels(list);

        // 不自动选中频道：选中是用户的决定，每次打开都由他自己点。
      } catch (error) {
        console.error('加载频道失败:', error);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadChannels();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, loadChannelSnapshot, setChannels]);

  // 同步selectedChannel状态到ref
  useEffect(() => {
    selectedChannelRef.current = selectedChannel;
    console.log('同步选中频道到ref:', selectedChannel?.name || 'null');
  }, [selectedChannel]);

  // 同步 messages 到 ref
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // 监听通知变化，处理私聊通知
  useEffect(() => {
    if (notifications.length > 0) {
      console.log('检测到新通知，数量:', notifications.length);

      // 使用 object_id 进行分组去重
      const processedObjectIds = new Set<string>();

      // 处理所有私聊通知，按 object_id 去重
      notifications.forEach((notification) => {
        if (notification.name === 'channel_message' && notification.details?.type === 'pm') {
          const objectKey = `${notification.object_type}-${notification.object_id}`;

          if (!processedObjectIds.has(objectKey)) {
            console.log('处理私聊通知:', notification.id, objectKey, notification.details.title);
            processedObjectIds.add(objectKey);
            void ensureChannelFromNotification(notification);

            // 自动标记已存在的私聊消息为已读
            autoMarkPrivateMessagesAsRead(notification);
          } else {
            console.log('跳过重复的通知对象:', objectKey);
          }
        }
      });
    }
  }, [notifications, channels, user?.id]);

  // 清理定时器
  useEffect(() => {
    return () => {
      // 组件卸载时清理所有回退定时器
      const fallbackTimers = (window as WindowWithMessageFallbackTimers).messageFallbackTimers;
      if (fallbackTimers) {
        fallbackTimers.forEach((timer: NodeJS.Timeout) => clearTimeout(timer));
        fallbackTimers.clear();
      }
    };
  }, []);

  const channelGroups = React.useMemo(() => {
    const publicChannels: ChatChannel[] = [];
    const teamChannels: ChatChannel[] = [];
    const privateChannels: ChatChannel[] = [];

    // 草稿会话不在 channels 里（它在服务端还不存在），只借侧栏露一面
    const sidebarChannels = draftChannel ? [draftChannel, ...channels] : channels;

    sidebarChannels.forEach((channel) => {
      if (channel.type === 'PM') privateChannels.push(channel);
      else if (channel.type === 'TEAM') teamChannels.push(channel);
      else publicChannels.push(channel);
    });

    const privateSorted = sortChannels(privateChannels);
    // 草稿没有任何 last_message_id，排序会把它沉到底；但它是刚点出来的，必须在最前
    if (draftChannel) {
      const index = privateSorted.findIndex((c) => c.channel_id === draftChannel.channel_id);
      if (index > 0) privateSorted.unshift(privateSorted.splice(index, 1)[0]);
    }

    return {
      public: sortChannels(publicChannels),
      team: sortChannels(teamChannels),
      private: privateSorted,
    };
  }, [channels, draftChannel]);

  /**
   * 每个频道的未读通知条数，只对私信有意义。
   *
   * 站内没有「按频道的未读数」接口：频道列表只回 last_read_id / last_message_id，
   * 两者相减得到的是全局消息 ID 之差（会把整个服务器的新消息都算进这个频道）。
   * 通知里的 object_id 就是频道 id，而且读频道时本来就会把对应通知清掉，
   * 所以这里用它作为私信的可信口径；公共频道则一律只点一个圆点。
   */
  const unreadByChannel = React.useMemo(() => {
    const map = new Map<number, number>();
    notifications.forEach((notification) => {
      if (notification.is_read || notification.name !== 'channel_message') return;
      const channelId = Number(notification.object_id);
      if (!Number.isFinite(channelId)) return;
      map.set(channelId, (map.get(channelId) ?? 0) + 1);
    });
    return map;
  }, [notifications]);

  const toggleSection = useCallback((key: ChannelSectionKey) => {
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  // 手动刷新：presence + 公有列表全量重取，私有频道也一起回来
  const refreshChannels = useCallback(async () => {
    if (isRefreshingChannels) return;
    setIsRefreshingChannels(true);
    try {
      const list = await loadChannelSnapshot();
      setChannels(list);
      toast.success(t('messages.toasts.refreshChannelsSuccess', { total: list.length }));
    } catch (error) {
      console.error('手动刷新频道列表失败:', error);
      toast.error(resolveApiError(error, t('messages.toasts.refreshFailed')).message);
    } finally {
      setIsRefreshingChannels(false);
    }
  }, [isRefreshingChannels, loadChannelSnapshot, setChannels, t]);

  // 进入频道前同步服务端状态：显式加入频道（后端只向频道成员广播实时消息），
  // 并用详情接口补全列表接口缺失的 current_user_attributes 等字段
  /**
   * 造一个本地草稿频道。字段按 `ChatChannel` 填全，只把「消息」和「服务端属性」留空，
   * 这样侧栏、头部、输入框都不用为草稿写分支。
   */
  const buildDraftChannel = useCallback(
    (target: { userId: number; username: string; avatarUrl?: string | null }): ChatChannel => ({
      channel_id: draftChannelId(target.userId),
      name: target.username,
      description: '',
      type: 'PM',
      moderated: false,
      recent_messages: [],
      users: user?.id ? [user.id, target.userId] : [target.userId],
      message_length_limit: 1000,
      user_info: {
        id: target.userId,
        username: target.username,
        avatar_url: target.avatarUrl || DEFAULT_AVATAR_URL,
        cover_url: '',
      },
    }),
    // React Compiler 推不出 `user?.id` 这种更窄的依赖，会判定「手动记忆化无法保留」
    [user]
  );

  const prepareChannel = useCallback(
    async (channel: ChatChannel): Promise<ChatChannel> => {
      const channelId = channel.channel_id;

      // 私聊频道由后端在创建时建立成员关系，重复加入没有意义
      const joinRequest: Promise<unknown> =
        user?.id && channel.type !== 'PM'
          ? chatAPI.joinChannel(channelId, user.id).catch((error: unknown) => {
              console.warn(`加入频道 ${channelId} 失败:`, error);
            })
          : Promise.resolve();

      const [detail] = await Promise.all([
        chatAPI.getChannelDetail(channelId).catch((error: unknown): null => {
          console.warn(`获取频道 ${channelId} 详情失败:`, error);
          return null;
        }),
        joinRequest,
      ]);

      // 进入公开频道就续一次活跃度：join 接口本身会写标记，但频道已加入过
      // （join 返回 4xx 被吞掉）时不会，这里兜一层，避免切频道后收不到消息。
      // 放在详情请求之后、返回值之前，详情失败时也要续。
      if (channel.type !== 'PM') {
        void chatAPI.keepAlive({ timeout: 8000 }).catch(() => undefined);
      }

      if (!detail?.channel) return channel;

      const merged = mergeChannelMetadata(channel, detail.channel);
      const memberIds = Array.isArray(detail.users) ? detail.users.map((item) => item.id) : [];
      return memberIds.length > 0 && !merged.users?.length
        ? { ...merged, users: memberIds }
        : merged;
    },
    [user]
  );

  // 选择频道，加载消息，并添加新消息
  const selectChannelAndAddMessage = async (inputChannel: ChatChannel, newMessage: ChatMessage) => {
    console.log('选择频道并添加消息:', inputChannel.name, '频道ID:', inputChannel.channel_id);
    setChannelLoading(true);
    // 重置首次加载标记，用于滚动判断
    initialLoadRef.current = true;
    setSelectedChannel(inputChannel);
    selectedChannelRef.current = inputChannel;
    setChannelError(false);
    // 记录本次请求，用于竞态检测
    const requestToken = Symbol('channel-load');
    (selectChannelAndAddMessage as TokenizedCallback).currentToken = requestToken;

    if (isMobile) {
      setShowSidebar(false);
    }

    const channel = await prepareChannel(inputChannel);
    if ((selectChannelAndAddMessage as TokenizedCallback).currentToken !== requestToken) return;
    if (channel !== inputChannel) {
      setSelectedChannel(channel);
      selectedChannelRef.current = channel;
      setChannels((prev) =>
        prev.map((ch) =>
          ch.channel_id === channel.channel_id ? mergeChannelMetadata(ch, channel) : ch
        )
      );
    }

    try {
      console.log('开始加载频道历史消息');
      const channelMessages = await loadChannelMessages(channel.channel_id);

      if (channelMessages && channelMessages.length > 0) {
        // 如果在请求完成前频道被再次切换，放弃本次结果
        if ((selectChannelAndAddMessage as TokenizedCallback).currentToken !== requestToken) {
          console.log('放弃过期的频道历史消息结果 (addMessage path)');
          return;
        }

        // 检查新消息是否已经在历史消息中
        const messageExists = channelMessages.find(
          (m: ChatMessage) => m.message_id === newMessage.message_id
        );

        // 使用函数式更新，避免覆盖在加载过程中到达的消息
        setMessages((prev) => {
          console.log('合并历史消息与 in-flight 消息(仅当前频道)');
          // 只保留当前频道在加载期间通过 WS 到达的消息
          const inflight = prev.filter((m) => m.channel_id === channel.channel_id);
          const mergedMap = new Map<number, ChatMessage>();
          [...channelMessages, ...inflight].forEach((m) => mergedMap.set(m.message_id, m));
          if (!messageExists) {
            mergedMap.set(newMessage.message_id, {
              ...newMessage,
              timestamp: convertUTCToLocal(newMessage.timestamp),
            });
          }
          const all = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          );
          console.log('最终消息列表数量:', all.length);
          return all;
        });

        // 标记最后一条消息为已读
        const lastMessage = channelMessages[channelMessages.length - 1];
        console.log('标记最后一条消息为已读:', lastMessage.message_id);
        throttledMarkAsRead(channel.channel_id, lastMessage.message_id);
        console.log('消息已读标记完成');

        // 私聊频道：打开后立即标记相关通知为已读（即使 last_read 已是最新也要确保通知消失）
        if (channel.type === 'PM') {
          try {
            const relatedPmNotifications = notifications.filter(
              (n) => n.name === 'channel_message' && n.object_id === channel.channel_id.toString()
            );
            if (relatedPmNotifications.some((n) => !n.is_read)) {
              console.log(
                '私聊频道打开，自动标记通知为已读 (addMessage path):',
                relatedPmNotifications.map((n) => n.id)
              );
              await removeNotificationByObject(channel.channel_id.toString(), 'channel');
            }
          } catch (e) {
            console.error('标记私聊通知已读失败(selectChannelAndAddMessage):', e);
          }
        }
      } else {
        console.log('频道没有历史消息，只显示新消息');
        setMessages((prev) => {
          const inflight = prev.filter((m) => m.channel_id === channel.channel_id);
          const exists = inflight.some((m) => m.message_id === newMessage.message_id);
          return exists
            ? inflight
            : [
                ...inflight,
                {
                  ...newMessage,
                  timestamp: convertUTCToLocal(newMessage.timestamp),
                },
              ];
        });

        // 无历史消息也要处理通知
        if (channel.type === 'PM') {
          try {
            const relatedPmNotifications = notifications.filter(
              (n) => n.name === 'channel_message' && n.object_id === channel.channel_id.toString()
            );
            if (relatedPmNotifications.some((n) => !n.is_read)) {
              console.log('私聊频道(空历史)打开，自动标记通知为已读 (addMessage path)');
              await removeNotificationByObject(channel.channel_id.toString(), 'channel');
            }
          } catch (e) {
            console.error('标记私聊通知已读失败(空历史 addMessage):', e);
          }
        }
      }
    } catch (error) {
      console.error('加载频道消息失败:', error);
      notifyLoadFailure(error);
      setChannelError(true);
      // 即使加载失败，也要显示新消息
      setMessages((prev) => {
        const allMessages = [...prev];

        const newMessageWithLocalTime = {
          ...newMessage,
          timestamp: convertUTCToLocal(newMessage.timestamp),
        };

        // 检查新消息是否已存在
        const messageExists = allMessages.find((msg) => msg.message_id === newMessage.message_id);
        if (!messageExists) {
          allMessages.push(newMessageWithLocalTime);
        }

        // 按时间戳排序
        allMessages.sort(
          (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );

        return allMessages;
      });

      if (channel.type === 'PM') {
        try {
          const relatedPmNotifications = notifications.filter(
            (n) => n.name === 'channel_message' && n.object_id === channel.channel_id.toString()
          );
          if (relatedPmNotifications.some((n) => !n.is_read)) {
            console.log('私聊频道(加载失败)打开，自动标记通知为已读');
            await removeNotificationByObject(channel.channel_id.toString(), 'channel');
          }
        } catch (e) {
          console.error('标记私聊通知已读失败(加载失败 addMessage):', e);
        }
      }
    }

    if ((selectChannelAndAddMessage as TokenizedCallback).currentToken === requestToken) {
      setChannelLoading(false);
    }
  };

  // 选择频道并加载消息
  const selectChannel = async (inputChannel: ChatChannel) => {
    // 草稿频道在服务端不存在：详情 / 历史消息两个请求都会 404，直接空列表接手
    if (isDraftChannel(inputChannel)) {
      initialLoadRef.current = true;
      setChannelLoading(false);
      setChannelError(false);
      setSelectedChannel(inputChannel);
      selectedChannelRef.current = inputChannel;
      setMessages([]);
      messagesRef.current = [];
      if (isMobile) setShowSidebar(false);
      return;
    }

    console.log(
      '选择频道:',
      inputChannel.name,
      '类型:',
      inputChannel.type,
      '频道ID:',
      inputChannel.channel_id
    );
    // 重置首次加载标记
    initialLoadRef.current = true;
    setChannelLoading(true);
    setSelectedChannel(inputChannel);
    selectedChannelRef.current = inputChannel;
    setChannelError(false);
    // 记录请求 token 用于竞态
    const requestToken = Symbol('channel-load');
    (selectChannel as TokenizedCallback).currentToken = requestToken;

    if (isMobile) {
      setShowSidebar(false);
    }

    const channel = await prepareChannel(inputChannel);
    if ((selectChannel as TokenizedCallback).currentToken !== requestToken) return;
    if (channel !== inputChannel) {
      setSelectedChannel(channel);
      selectedChannelRef.current = channel;
      setChannels((prev) =>
        prev.map((ch) =>
          ch.channel_id === channel.channel_id ? mergeChannelMetadata(ch, channel) : ch
        )
      );
    }

    // 如果是私聊频道，尝试获取用户信息并更新频道显示
    if (channel.type === 'PM' && channel.users?.length > 0) {
      try {
        // 获取私聊对象的用户信息
        const targetUserId = channel.users.find((id) => id !== user?.id);
        if (targetUserId && !channel.user_info) {
          console.log('获取私聊用户信息:', targetUserId);

          const userInfo = await apiCache.getUser(targetUserId);

          if (userInfo) {
            console.log('私聊用户信息:', userInfo);

            // 更新频道信息
            setChannels((prev) =>
              prev.map((ch) => {
                if (ch.channel_id === channel.channel_id) {
                  return {
                    ...ch,
                    name: userInfo.username,
                    user_info: {
                      id: userInfo.id,
                      username: userInfo.username,
                      avatar_url: userInfo.avatar_url || DEFAULT_AVATAR_URL,
                      cover_url: userInfo.cover_url || userInfo.cover?.url || '',
                    },
                  };
                }
                return ch;
              })
            );
          }
        }
      } catch (error) {
        console.error('获取私聊用户信息失败:', error);
      }
    }

    try {
      console.log('开始加载频道消息，频道ID:', channel.channel_id);
      const channelMessages = await loadChannelMessages(channel.channel_id);

      if (channelMessages && channelMessages.length > 0) {
        if ((selectChannel as TokenizedCallback).currentToken !== requestToken) {
          console.log('放弃过期的频道消息结果');
          return;
        }

        console.log('设置消息列表，消息数量:', channelMessages.length);

        // 使用函数式更新，保留可能在加载过程中到达的新消息
        setMessages((prev) => {
          console.log('合并历史消息与 in-flight 消息(仅当前频道)');
          const inflight = prev.filter((m) => m.channel_id === channel.channel_id);
          const mergedMap = new Map<number, ChatMessage>();
          [...channelMessages, ...inflight].forEach((m) => mergedMap.set(m.message_id, m));
          const all = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          );
          console.log('最终消息列表数量:', all.length);
          return all;
        });

        // 标记最后一条消息为已读
        const lastMessage = channelMessages[channelMessages.length - 1];
        console.log('标记最后一条消息为已读:', lastMessage.message_id);
        throttledMarkAsRead(channel.channel_id, lastMessage.message_id);
        console.log('消息已读标记完成');

        if (channel.type === 'PM') {
          try {
            const relatedPmNotifications = notifications.filter(
              (n) => n.name === 'channel_message' && n.object_id === channel.channel_id.toString()
            );
            if (relatedPmNotifications.some((n) => !n.is_read)) {
              console.log(
                '私聊频道打开，自动标记通知为已读 (selectChannel path):',
                relatedPmNotifications.map((n) => n.id)
              );
              await removeNotificationByObject(channel.channel_id.toString(), 'channel');
            }
          } catch (e) {
            console.error('标记私聊通知已读失败(selectChannel):', e);
          }
        }
      } else {
        console.log('频道没有历史消息');
        // 即使没有历史消息，也要保留可能在加载过程中到达的消息
        setMessages((prev) => {
          const inflight = prev.filter((m) => m.channel_id === channel.channel_id);
          return inflight.sort(
            (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          );
        });

        if (channel.type === 'PM') {
          try {
            const relatedPmNotifications = notifications.filter(
              (n) => n.name === 'channel_message' && n.object_id === channel.channel_id.toString()
            );
            if (relatedPmNotifications.some((n) => !n.is_read)) {
              console.log('空私聊频道打开，自动标记通知为已读 (selectChannel path)');
              await removeNotificationByObject(channel.channel_id.toString(), 'channel');
            }
          } catch (e) {
            console.error('标记私聊通知已读失败(空频道 selectChannel):', e);
          }
        }
      }
    } catch (error) {
      console.error('加载频道消息失败:', error);
      notifyLoadFailure(error);
      setChannelError(true);

      // 即使加载失败，也要保留可能已经到达的消息
      setMessages((prev) => {
        console.log('频道加载失败，保留现有消息数量:', prev.length);
        return prev;
      });

      if (channel.type === 'PM') {
        try {
          const relatedPmNotifications = notifications.filter(
            (n) => n.name === 'channel_message' && n.object_id === channel.channel_id.toString()
          );
          if (relatedPmNotifications.some((n) => !n.is_read)) {
            console.log('私聊频道(加载失败)打开，自动标记通知为已读 (selectChannel)');
            await removeNotificationByObject(channel.channel_id.toString(), 'channel');
          }
        } catch (e) {
          console.error('标记私聊通知已读失败(加载失败 selectChannel):', e);
        }
      }
    }

    if ((selectChannel as TokenizedCallback).currentToken === requestToken) {
      setChannelLoading(false);
    }
  };

  /**
   * 外部请求发私信：已有私聊就直接选中；还没有就<b>就地建一个草稿会话</b>，
   * 让用户直接在消息区写第一句，发送时才调 `POST /chat/new`（它同时收正文）。
   *
   * 注意不能在这里一进来就 `clearRequestedTarget()`：那会改 Context、让本 effect
   * 因依赖变化被 cleanup，异步拿到频道时已经被当成「过期」丢掉了。
   */
  const handledTargetRef = useRef<MessageCenterTarget | null>(null);
  useEffect(() => {
    if (!requestedTarget) return;
    if (handledTargetRef.current === requestedTarget) return;
    handledTargetRef.current = requestedTarget;
    const target = requestedTarget;

    if (!isAuthenticated) {
      clearRequestedTarget();
      return;
    }

    void (async () => {
      try {
        const raw = await chatAPI.getPrivateChannel(target.userId);
        const channel = (raw?.channel ?? raw) as ChatChannel | null;
        if (channel && typeof channel.channel_id === 'number') {
          // 真的私聊已经有了：撤掉可能还挂着的草稿，避免侧栏出现两条同名会话
          setDraftChannel((prev) =>
            prev && prev.user_info?.id === target.userId ? null : prev
          );
          upsertChannels([channel]);
          await selectChannel(channel);
          clearRequestedTarget();
          return;
        }
      } catch {
        // 接口失败就当作「还没有私聊」，落到下面的草稿流程，不打断用户
      }

      const draft = buildDraftChannel(target);
      setDraftChannel(draft);
      await selectChannel(draft);
      clearRequestedTarget();
    })();
  }, [
    requestedTarget,
    isAuthenticated,
    clearRequestedTarget,
    upsertChannels,
    selectChannel,
    buildDraftChannel,
  ]);

  /**
   * 草稿还在等第一条消息时，如果同步下来的频道里已经出现了同一个人的私聊
   * （另一端建了会话、或刚才的 404 只是一次抖动），就把草稿撤掉，避免侧栏两条同名会话。
   */
  useEffect(() => {
    if (!draftChannel) return;
    const targetId = draftChannel.user_info?.id;
    if (!targetId) return;

    const existing = channels.find(
      (channel) =>
        channel.type === 'PM' &&
        !isDraftChannel(channel) &&
        (channel.user_info?.id === targetId || channel.users?.includes(targetId))
    );
    if (!existing) return;

    setDraftChannel(null);
    if (selectedChannelRef.current?.channel_id === draftChannel.channel_id) {
      void selectChannel(existing);
    }
  }, [channels, draftChannel, selectChannel]);

  // 统一的消息添加函数
  const addMessageToList = useCallback((message: ChatMessage, source: 'api' | 'websocket') => {
    console.log(
      `添加消息(${source}): ID=${message.message_id}, 频道ID=${message.channel_id}, 发送者=${message.sender_id}, 内容="${message.content.substring(0, 30)}"`
    );

    raiseMessageCursor(lastMessageIdRef.current, message.channel_id, message.message_id);

    // 检查消息是否属于当前选中的频道
    const currentChannel = selectedChannelRef.current;
    if (!currentChannel || message.channel_id !== currentChannel.channel_id) {
      console.log(
        `消息不属于当前频道，跳过添加。当前频道: ${currentChannel?.channel_id || 'null'}, 消息频道: ${message.channel_id}`
      );
      return;
    }

    const messageWithLocalTime = {
      ...message,
      timestamp: convertUTCToLocal(message.timestamp),
    };

    setMessages((prev) => {
      // 检查消息是否已存在
      const existsById = prev.find((m) => m.message_id === message.message_id);
      if (existsById) {
        console.log(`消息已存在，跳过: ${message.message_id}`);
        return prev;
      }

      console.log(
        `成功添加消息: ${message.message_id}, 当前消息列表长度: ${prev.length} -> ${prev.length + 1}`
      );

      // 确保消息按时间戳排序插入
      const newMessages = [...prev, messageWithLocalTime];
      newMessages.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      messagesRef.current = newMessages;
      return newMessages;
    });

    // 如果是当前频道的新消息，使用防抖函数标记为已读
    console.log(`准备标记消息为已读: ${message.message_id}, 频道: ${currentChannel.name}`);
    // 使用 setTimeout 来避免循环依赖
    setTimeout(() => {
      throttledMarkAsRead(message.channel_id, message.message_id);
    }, 0);
  }, []);

  // 发送消息
  // 发送消息：把成败交回输入框，失败时由它保留原文（不要先清空再报错）
  const sendMessage = async (messageText: string): Promise<boolean> => {
    if (!selectedChannel || !messageText.trim()) return false;

    // 草稿会话：这一条就是「建会话」，必须走 /chat/new（它同时收正文）
    if (isDraftChannel(selectedChannel)) {
      const targetId =
        selectedChannel.user_info?.id ?? selectedChannel.users.find((id) => id !== user?.id);
      if (!targetId) return false;

      try {
        const result = await chatAPI.createPrivateMessage(targetId, messageText.trim());
        const channel = (result?.channel ?? null) as ChatChannel | null;
        const firstMessage = (result?.message ?? null) as ChatMessage | null;

        if (!channel) {
          toast.error(t('messages.toasts.sendMessageFailed'));
          return false;
        }

        setDraftChannel(null);

        if (!firstMessage) {
          upsertChannels([channel]);
          // 响应里没带消息，就别自己拼：交给一次正常加载把服务端的事实取回来
          await selectChannel(channel);
          return true;
        }

        // 此前这个会话是空的，直接放刚发的这条即可，无需回头再拉历史
        const localMessage: ChatMessage = {
          ...firstMessage,
          timestamp: convertUTCToLocal(firstMessage.timestamp),
        };
        raiseMessageCursor(lastMessageIdRef.current, channel.channel_id, localMessage.message_id);

        // 刚建的会话：自己发的那条就在眼前，顺手把已读位推过去，
        // 否则侧栏会因为 last_read_id=0 立刻亮起一个「未读」圆点
        const readChannel: ChatChannel = {
          ...channel,
          last_message_id: Math.max(channel.last_message_id ?? 0, localMessage.message_id),
          last_read_id: Math.max(channel.last_read_id ?? 0, localMessage.message_id),
        };
        upsertChannels([readChannel]);

        setSelectedChannel(readChannel);
        selectedChannelRef.current = readChannel;
        setMessages([localMessage]);
        messagesRef.current = [localMessage];
        throttledMarkAsRead(readChannel.channel_id, localMessage.message_id);
        void syncChannelPresence();
        return true;
      } catch (error) {
        console.error('创建私聊会话失败:', error);
        toast.error(resolveApiError(error, t('messages.toasts.sendMessageFailed')).message);
        // 草稿留着，输入框也会保留原文，用户可以直接重发
        return false;
      }
    }

    try {
      const message = await chatAPI.sendMessage(selectedChannel.channel_id, messageText.trim());

      // 立即显示消息，不等待WebSocket确认
      addMessageToList(message, 'api');
      return true;
    } catch (error) {
      console.error('发送消息失败:', error);
      toast.error(resolveApiError(error, t('messages.toasts.sendMessageFailed')).message);
      return false;
    }
  };

  // 优化的防抖标记已读函数，减少重复请求
  const throttledMarkAsRead = useCallback(
    (() => {
      let timeoutId: NodeJS.Timeout | null = null;
      const pendingRequests = new Set<string>();
      const lastReadCache = new Map<number, number>(); // 缓存每个频道的最后已读消息ID
      const batchQueue = new Map<number, number>(); // 批量处理队列：channelId -> messageId

      const processBatch = async () => {
        if (batchQueue.size === 0) return;

        const currentBatch = new Map(batchQueue);
        batchQueue.clear();

        // 并行处理多个频道的markAsRead请求
        const promises = Array.from(currentBatch.entries()).map(async ([channelId, messageId]) => {
          const requestKey = `${channelId}-${messageId}`;

          // 检查是否已经标记了更高的消息ID
          const cachedLastRead = lastReadCache.get(channelId) || 0;
          if (messageId <= cachedLastRead) {
            console.log(`消息${messageId}已被更高ID${cachedLastRead}标记，跳过`);
            return;
          }

          if (pendingRequests.has(requestKey)) {
            console.log(`请求已在进行中，跳过: ${requestKey}`);
            return;
          }

          try {
            pendingRequests.add(requestKey);
            console.log(`批量标记已读: 频道${channelId}, 消息${messageId}`);

            await chatAPI.markAsRead(channelId, messageId);

            // 更新缓存
            lastReadCache.set(channelId, Math.max(cachedLastRead, messageId));

            console.log(`标记已读成功: 频道${channelId}, 消息${messageId}`);

            // 更新频道列表中的已读状态
            updateChannelReadStatus(channelId, messageId);

            // 删除相关通知（批量操作）
            try {
              await removeNotificationByObject(channelId.toString(), 'channel');
            } catch (error) {
              console.error(`删除通知失败: 频道${channelId}`, error);
            }
          } catch (error) {
            console.error(`标记已读失败: 频道${channelId}, 消息${messageId}`, error);
          } finally {
            pendingRequests.delete(requestKey);
          }
        });

        await Promise.allSettled(promises);
      };

      return async (channelId: number, messageId: number) => {
        // 检查是否已经有更高的消息ID在队列中
        const queuedMessageId = batchQueue.get(channelId);
        if (queuedMessageId && messageId <= queuedMessageId) {
          console.log(`消息${messageId}低于队列中的${queuedMessageId}，跳过`);
          return;
        }

        // 检查缓存，避免重复标记
        const cachedLastRead = lastReadCache.get(channelId) || 0;
        if (messageId <= cachedLastRead) {
          console.log(`消息${messageId}已被标记为已读(缓存${cachedLastRead})，跳过`);
          return;
        }

        // 添加到批量队列
        batchQueue.set(channelId, Math.max(queuedMessageId || 0, messageId));

        // 清除之前的定时器
        if (timeoutId) {
          clearTimeout(timeoutId);
        }

        // 设置新的定时器，延长防抖时间以减少请求频率
        timeoutId = setTimeout(processBatch, 1500); // 增加到1.5秒防抖
      };
    })(),
    [updateChannelReadStatus, removeNotificationByObject]
  );

  // 监听滚动，判断用户是否离开底部（移动到 throttledMarkAsRead 之后）
  useEffect(() => {
    const container =
      scrollContainerRef.current || document.querySelector('#chat-message-scroll-container');
    if (!container) return;
    const el = container as HTMLElement;
    const onScroll = () => {
      const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      userScrolledUpRef.current = distanceToBottom > 120; // 超过120px认为离开底部
    };
    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // 条件自动滚动：仅当 (非首次加载 && 用户仍在底部附近) 或 (新消息来自自己) 才滚动
  useEffect(() => {
    if (messages.length === 0) return;
    const lastMessage = messages[messages.length - 1];
    const currentChannel = selectedChannelRef.current;
    if (!currentChannel) return;

    const container =
      scrollContainerRef.current || document.querySelector('#chat-message-scroll-container');
    let nearBottom = true;
    if (container) {
      const el = container as HTMLElement;
      const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      nearBottom = distanceToBottom < 150; // 150px 以内视为接近底部
    }

    const isOwnMessage = lastMessage.sender_id === user?.id;
    const isInitial = initialLoadRef.current;

    // 首次加载：滚动到底部，然后重置标记
    if (isInitial) {
      initialLoadRef.current = false;
      // 首次加载时也滚动到底部，使用 setTimeout 确保 DOM 已更新
      setTimeout(() => {
        const containerEl =
          scrollContainerRef.current || document.querySelector('#chat-message-scroll-container');
        if (containerEl) {
          (containerEl as HTMLElement).scrollTop = (containerEl as HTMLElement).scrollHeight;
        } else {
          // 备用：直接使用默认行为的 scrollIntoView（无 smooth）
          messagesEndRef.current?.scrollIntoView();
        }
      }, 50); // 50ms 延迟确保 DOM 完全更新
      return;
    }

    if (!userScrolledUpRef.current || nearBottom || isOwnMessage) {
      // 立即跳到底部（去除平滑动画）
      const containerEl =
        scrollContainerRef.current || document.querySelector('#chat-message-scroll-container');
      if (containerEl) {
        (containerEl as HTMLElement).scrollTop = (containerEl as HTMLElement).scrollHeight;
      } else {
        // 备用：直接使用默认行为的 scrollIntoView（无 smooth）
        messagesEndRef.current?.scrollIntoView();
      }
    }

    // 标记已读逻辑（与之前一致）
    if (lastMessage.message_id > (currentChannel.last_read_id || 0)) {
      throttledMarkAsRead(currentChannel.channel_id, lastMessage.message_id);
    }
  }, [messages, throttledMarkAsRead, user?.id]);

  // 消息可见性检测 - 当用户真正"看到"消息时自动标记已读
  useEffect(() => {
    if (!selectedChannel || messages.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && selectedChannel) {
            const messageElement = entry.target as HTMLElement;
            const messageId = parseInt(messageElement.dataset.messageId || '0');
            const channelId = selectedChannel.channel_id;

            // 确保消息ID有效且大于当前已读ID
            if (messageId > 0 && messageId > (selectedChannel.last_read_id || 0)) {
              console.log(`消息 ${messageId} 在频道 ${channelId} 中进入可视区域，准备标记为已读`);

              // 延迟一点时间确保用户真的看到了消息
              const timeoutId = setTimeout(() => {
                // 再次检查是否仍然是当前选中的频道
                if (selectedChannel && selectedChannel.channel_id === channelId) {
                  console.log(`延迟后标记消息 ${messageId} 为已读`);
                  throttledMarkAsRead(channelId, messageId);
                }
              }, 1000); // 1秒后标记为已读

              // 存储 timeout ID 以便在需要时清除
              messageElement.dataset.readTimeout = timeoutId.toString();
            }
          } else {
            // 消息离开可视区域时，清除等待中的标记已读操作
            const messageElement = entry.target as HTMLElement;
            const timeoutId = messageElement.dataset.readTimeout;
            if (timeoutId) {
              clearTimeout(parseInt(timeoutId));
              delete messageElement.dataset.readTimeout;
            }
          }
        });
      },
      {
        root: null, // 使用视窗作为根
        rootMargin: '0px',
        threshold: 0.6, // 当消息60%可见时触发，确保用户真的看到了
      }
    );

    // 观察当前频道的所有消息元素
    const messageElements = document.querySelectorAll(`[data-message-id]`);
    messageElements.forEach((element) => {
      observer.observe(element);
    });

    return () => {
      // 清除所有观察和等待中的timeout
      messageElements.forEach((element) => {
        const timeoutId = (element as HTMLElement).dataset.readTimeout;
        if (timeoutId) {
          clearTimeout(parseInt(timeoutId));
        }
      });
      observer.disconnect();
    };
  }, [messages, selectedChannel, throttledMarkAsRead]);

  // 处理通知标记已读并跳转到聊天
  /** 打开通知指向的频道：本地有就直接切，没有就用详情接口补一次（私聊可能在别的客户端才建过） */
  const openNotificationChannel = useCallback(
    async (channelId: number) => {
      setActiveTab('channels');

      const local = channelsRef.current.find((channel) => channel.channel_id === channelId);
      if (local) {
        await selectChannel(local);
        return;
      }

      try {
        const detail = await chatAPI.getChannelDetail(channelId);
        const channel = detail?.channel;
        if (!channel) throw new Error('channel missing in response');

        upsertChannels([channel]);
        await selectChannel(channel);
      } catch (error) {
        console.warn(`打开通知频道 ${channelId} 失败:`, error);
        toast.error(resolveApiError(error, t('messages.toasts.channelNotFound')).message);
      }
    },
    [t, upsertChannels]
  );

  // 点击通知卡片：成就 → osekai 奖牌页；团队申请 → 团队页；频道类 → 对应频道
  const activateNotification = useCallback(
    async (notification: APINotification) => {
      const action = getNotificationAction(notification);

      switch (action.kind) {
        case 'channel':
          await openNotificationChannel(action.channelId);
          break;
        case 'team':
          // 跳去团队页时收起 overlay，否则会盖住目标页面
          closeMessageCenter();
          navigate(`/teams/${action.teamId}`);
          break;
        case 'achievement':
          window.open(action.url, '_blank', 'noopener,noreferrer');
          break;
        default:
          break;
      }
    },
    [closeMessageCenter, navigate, openNotificationChannel]
  );

  const handleNotificationMarkAsRead = useCallback(
    async (notification: (typeof notifications)[0]) => {
      try {
        console.log('处理通知标记已读:', notification.id, notification.name);

        // 先调用API标记通知为已读（确保服务器状态更新）
        await markAsRead(notification.id);

        // 如果是频道消息通知，跳转到对应聊天
        const action = getNotificationAction(notification);
        if (action.kind === 'channel') {
          console.log(`跳转到频道 ${action.channelId}`);
          await openNotificationChannel(action.channelId);

          // 可选：延迟删除通知，确保用户看到跳转效果
          setTimeout(() => {
            void removeNotificationByObject(notification.object_id, notification.object_type);
          }, 500);
        }
      } catch (error) {
        console.error('处理通知标记已读失败:', error);
      }
    },
    [markAsRead, openNotificationChannel, removeNotificationByObject]
  );

  // 优化的批量获取通知相关的用户信息
  useEffect(() => {
    if (!notifications.length) return;

    const userIdsToFetch = new Set<number>();

    notifications.forEach((notification) => {
      if (notification.source_user_id) {
        userIdsToFetch.add(notification.source_user_id);
      }
    });

    // 批量获取用户信息
    if (userIdsToFetch.size > 0) {
      apiCache
        .getUsers(Array.from(userIdsToFetch))
        .then(() => {
          console.log(`批量获取用户信息完成: ${userIdsToFetch.size}个用户`);
          // 强制重新渲染以显示正确的用户名
          setActiveTab((prev) => prev); // 触发重新渲染
        })
        .catch((error) => {
          console.error('批量获取用户信息失败:', error);
        });
    }
  }, [notifications]);

  // 收到私聊通知时立刻把频道补进侧栏，不必等 10s 的 presence 轮询。
  // 频道数据以详情接口为准：通知里只有零散字段，早期版本用它拼出来的假频道
  // 标题是「私聊: xxx」、游标恒为 0，还会和 presence 拉回的真实频道并存。
  const ensureChannelFromNotification = useCallback(
    async (notification: APINotification) => {
      const channelId = Number(notification.object_id);
      if (!Number.isFinite(channelId) || channelId <= 0) return;
      if (channelsRef.current.some((channel) => channel.channel_id === channelId)) return;

      try {
        const detail = await chatAPI.getChannelDetail(channelId);
        if (detail?.channel) upsertChannels([detail.channel]);
      } catch (error) {
        console.warn(`通知里的频道 ${channelId} 暂时取不到详情:`, error);
      }
    },
    [upsertChannels]
  );

  // 自动标记私聊消息为已读
  const autoMarkPrivateMessagesAsRead = async (notification: APINotification) => {
    if (notification.name !== 'channel_message' || notification.details?.type !== 'pm') {
      return;
    }

    // 计算文本相似度的简单函数
    const calculateTextSimilarity = (text1: string, text2: string): number => {
      if (text1 === text2) return 1.0;
      if (text1.length === 0 || text2.length === 0) return 0.0;

      // 使用最长公共子序列算法
      const longerText = text1.length > text2.length ? text1 : text2;
      const shorterText = text1.length > text2.length ? text2 : text1;

      let matches = 0;
      const shorterLength = shorterText.length;

      // 简单的滑动窗口匹配
      for (let i = 0; i <= longerText.length - shorterLength; i++) {
        const window = longerText.substring(i, i + shorterLength);
        if (window === shorterText) {
          matches = shorterLength;
          break;
        }

        // 计算字符匹配数
        let charMatches = 0;
        for (let j = 0; j < shorterLength; j++) {
          if (window[j] === shorterText[j]) {
            charMatches++;
          }
        }
        matches = Math.max(matches, charMatches);
      }

      return matches / shorterLength;
    };

    // 消息去重函数
    const deduplicateMessages = (messages: ChatMessage[]): ChatMessage[] => {
      const uniqueMessages: ChatMessage[] = [];
      const seenContents = new Set<string>();

      messages.forEach((message) => {
        const normalizedContent = message.content.trim().replace(/\s+/g, ' ').toLowerCase();

        // 检查是否已经有相似的内容
        let isDuplicate = false;
        for (const seenContent of seenContents) {
          const similarity = calculateTextSimilarity(normalizedContent, seenContent);
          if (similarity > 0.9) {
            // 90%以上相似度认为是重复
            isDuplicate = true;
            //console.log('发现重复消息:', {
            // messageId: message.message_id,
            // content: message.content.substring(0, 30),
            // similarity: similarity.toFixed(2)
            //});
            break;
          }
        }

        if (!isDuplicate) {
          uniqueMessages.push(message);
          seenContents.add(normalizedContent);
        }
      });

      console.log(`消息去重: 原始 ${messages.length} 条，去重后 ${uniqueMessages.length} 条`);
      return uniqueMessages;
    };

    try {
      const channelId = parseInt(notification.object_id.toString());
      const notificationTitle = notification.details?.title as string;

      console.log('开始自动标记私聊消息为已读:', {
        channelId,
        notificationTitle,
        notificationId: notification.id,
      });

      // 查找对应的私聊频道
      const targetChannel = channels.find((ch) => ch.channel_id === channelId && ch.type === 'PM');

      if (!targetChannel) {
        console.log('未找到对应的私聊频道，跳过自动标记');
        return;
      }

      // 获取频道的所有消息
      const channelMessages = await chatAPI.getChannelMessages(channelId);

      if (!channelMessages || channelMessages.length === 0) {
        console.log('频道没有消息，跳过自动标记');
        return;
      }

      console.log(`频道 ${channelId} 共有 ${channelMessages.length} 条消息`);

      // 检查是否是当前选中的频道，如果是，用户已经"看到"了消息
      const isCurrentlyViewingChannel = selectedChannel?.channel_id === channelId;

      // 清理和标准化文本的函数
      const normalizeText = (text: string) => {
        return text
          .trim() // 移除前后空白
          .replace(/\s+/g, ' ') // 多个空格合并为一个
          .replace(/[^\w\s\u4e00-\u9fff]/g, '') // 移除特殊字符，保留中文、字母、数字
          .toLowerCase(); // 转换为小写
      };

      // 查找包含通知标题内容的消息
      const matchingMessages = channelMessages.filter((message: ChatMessage) => {
        if (!notificationTitle || !message.content) {
          return false;
        }

        // 标准化文本进行比较
        const normalizedTitle = normalizeText(notificationTitle);
        const normalizedContent = normalizeText(message.content);

        // 多种匹配策略
        const exactMatch = normalizedContent === normalizedTitle;
        const contentIncludesTitle = normalizedContent.includes(normalizedTitle);
        const titleIncludesContent = normalizedTitle.includes(normalizedContent);

        // 相似度匹配（简单版本）
        const similarity = calculateTextSimilarity(normalizedTitle, normalizedContent);
        const similarityMatch = similarity > 0.8; // 80%以上相似度

        const isMatch =
          exactMatch || contentIncludesTitle || titleIncludesContent || similarityMatch;

        if (isMatch) {
          console.log('找到匹配的消息:', {
            messageId: message.message_id,
            content: message.content.substring(0, 50),
            notificationTitle,
            matchType: exactMatch
              ? 'exact'
              : contentIncludesTitle
                ? 'content_includes_title'
                : titleIncludesContent
                  ? 'title_includes_content'
                  : 'similarity',
            similarity: similarity.toFixed(2),
          });
        }

        return isMatch;
      });

      // 对匹配的消息进行去重（基于内容相似性）
      const uniqueMessages = deduplicateMessages(matchingMessages);

      let shouldMarkAsRead = false;
      let maxMessageIdToMark = 0;

      if (uniqueMessages.length > 0) {
        // 如果找到匹配的消息，标记到最新的匹配消息
        maxMessageIdToMark = Math.max(...uniqueMessages.map((m: ChatMessage) => m.message_id));
        shouldMarkAsRead = true;
        console.log(
          `找到 ${uniqueMessages.length} 条唯一匹配消息（原始 ${matchingMessages.length} 条），将标记到消息ID: ${maxMessageIdToMark}`
        );
      } else if (isCurrentlyViewingChannel) {
        // 如果用户正在查看该频道，标记所有消息为已读
        maxMessageIdToMark = Math.max(...channelMessages.map((m: ChatMessage) => m.message_id));
        shouldMarkAsRead = true;
        console.log(
          `用户正在查看频道 ${channelId}，标记所有消息为已读，最大消息ID: ${maxMessageIdToMark}`
        );
      }

      if (shouldMarkAsRead && maxMessageIdToMark > 0) {
        // 检查是否需要更新已读状态
        const currentLastReadId = targetChannel.last_read_id || 0;

        if (maxMessageIdToMark > currentLastReadId) {
          console.log(
            `准备标记频道 ${channelId} 消息 ${maxMessageIdToMark} 为已读 (当前已读: ${currentLastReadId})`
          );

          // 调用API标记为已读
          await chatAPI.markAsRead(channelId, maxMessageIdToMark);
          console.log(`成功标记频道 ${channelId} 消息 ${maxMessageIdToMark} 为已读`);

          // 更新本地频道状态
          updateChannelReadStatus(channelId, maxMessageIdToMark);

          // 删除相关通知
          try {
            console.log(`删除已处理的通知: ${notification.id}`);
            await removeNotificationByObject(notification.object_id, notification.object_type);
          } catch (error) {
            console.error(`删除通知失败: ${notification.id}`, error);
          }
        } else {
          console.log(
            `消息 ${maxMessageIdToMark} 已经被标记为已读 (当前已读: ${currentLastReadId})`
          );
        }
      } else {
        console.log('没有找到需要标记的消息或用户未查看该频道');
      }
    } catch (error) {
      console.error('自动标记私聊消息已读失败:', error);
    }
  };

  // 批量处理私聊通知标记已读
  const batchMarkPrivateNotificationsAsRead = async () => {
    console.log('开始批量处理私聊通知...');
    const privateNotifications = notifications.filter(
      (notification) =>
        notification.name === 'channel_message' && notification.details?.type === 'pm'
    );

    console.log(`找到 ${privateNotifications.length} 个私聊通知需要处理`);

    if (privateNotifications.length === 0) {
      toast(t('messages.toasts.noPrivateNotifications'));
      return;
    }

    // 对通知进行去重处理（基于频道ID和内容相似性）
    const deduplicatedNotifications = deduplicateNotifications(privateNotifications);
    console.log(
      `通知去重: 原始 ${privateNotifications.length} 个，去重后 ${deduplicatedNotifications.length} 个`
    );

    let processedCount = 0;
    let errorCount = 0;

    for (const notification of deduplicatedNotifications) {
      try {
        console.log(`处理私聊通知 ${notification.id}: ${notification.details?.title}`);
        await autoMarkPrivateMessagesAsRead(notification);
        processedCount++;

        // 添加小延迟避免API请求过快
        await new Promise((resolve) => setTimeout(resolve, 200));
      } catch (error) {
        console.error(`处理通知 ${notification.id} 失败:`, error);
        errorCount++;
      }
    }

    // 显示处理结果
    const resultMessage = t('messages.toasts.processResult', {
      success: processedCount,
      fail: errorCount,
    });
    console.log(resultMessage);

    if (errorCount > 0) {
      toast.error(resultMessage);
    } else {
      toast.success(resultMessage);
    }

    // 刷新通知列表
    setTimeout(() => {
      void refresh();
    }, 1000);
  };

  // 通知去重函数
  const deduplicateNotifications = (notifications: APINotification[]): APINotification[] => {
    const uniqueNotifications: APINotification[] = [];
    const seenCombinations = new Set<string>();

    notifications.forEach((notification) => {
      // 创建基于频道ID和标题的唯一标识
      const channelId = notification.object_id;
      const title = (notification.details?.title as string) || '';
      const normalizedTitle = title.trim().replace(/\s+/g, ' ').toLowerCase();

      // 组合键：频道ID + 标准化标题
      const combinationKey = `${channelId}-${normalizedTitle}`;

      if (!seenCombinations.has(combinationKey)) {
        seenCombinations.add(combinationKey);
        uniqueNotifications.push(notification);
        console.log('保留通知:', {
          id: notification.id,
          channelId,
          title: title.substring(0, 30),
          combinationKey,
        });
      } else {
        console.log('跳过重复通知:', {
          id: notification.id,
          channelId,
          title: title.substring(0, 30),
          combinationKey,
        });
      }
    });

    return uniqueNotifications;
  };

  // 辅助函数：从apiCache获取用户信息（通知来源的头像也走这里，服务端自带默认头像 URL）
  const getUserInfoFromCache = useCallback(
    (userId: number): { username: string; avatar_url?: string } | null =>
      apiCache.getCachedUser(userId),
    []
  );

  // 处理团队请求
  const handleTeamRequest = async (notification: APINotification, action: 'accept' | 'reject') => {
    try {
      const teamId = parseInt(notification.object_id);
      const userId = notification.source_user_id;

      if (!userId) {
        toast.error(t('messages.toasts.teamRequestMissingUser'));
        return;
      }

      if (action === 'accept') {
        await teamsAPI.acceptJoinRequest(teamId, userId);
        toast.success(t('messages.toasts.teamRequestAcceptSuccess'));
      } else {
        await teamsAPI.rejectJoinRequest(teamId, userId);
        toast.success(t('messages.toasts.teamRequestRejectSuccess'));
      }

      // 申请已处理：标记已读并从列表移除，卡片由 AnimatePresence 渐隐
      await markAsRead(notification.id);
      removeNotification(notification.id);
    } catch (error) {
      console.error('处理团队请求失败:', error);
      toast.error(
        resolveApiError(
          error,
          t('messages.toasts.teamRequestActionFailed', {
            action:
              action === 'accept' ? t('messages.actions.accept') : t('messages.actions.reject'),
          })
        ).message
      );
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
            {t('messages.loginRequired.title')}
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            {t('messages.loginRequired.description')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-card">
      {/* 侧边栏 */}
      <AnimatePresence>
        {showSidebar && (
          <motion.aside
            initial={{ x: isMobile ? -320 : 0, opacity: isMobile ? 0 : 1 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: isMobile ? -320 : 0, opacity: isMobile ? 0 : 1 }}
            transition={{ duration: 0.25 }}
            className={`flex w-80 shrink-0 flex-col border-r border-default bg-card ${
              isMobile
                ? 'fixed inset-y-0 left-0 z-overlay h-full max-w-[85vw]'
                : 'relative h-full min-h-0'
            }`}
          >
            {/* 侧边栏头部：标题 + 新建私聊 */}
            <div className="flex h-[57px] shrink-0 items-center justify-between border-b border-default px-4">
              <h1 className="text-base font-bold text-text-primary">
                {t('messages.sidebar.title')}
              </h1>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowNewPMModal(true)}
                  title={t('messages.sidebar.actions.newPrivateChat')}
                  aria-label={t('messages.sidebar.actions.newPrivateChat')}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/4 text-text-secondary transition-colors hover:bg-osu-pink/10 hover:text-accent dark:bg-white/6"
                >
                  <Plus size={16} />
                </button>
                {isMobile && (
                  <button
                    type="button"
                    onClick={() => setShowSidebar(false)}
                    aria-label={t('common.close')}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-black/4 dark:hover:bg-white/6"
                  >
                    <FiX size={18} />
                  </button>
                )}
              </div>
            </div>

            {/* 标签页切换：与排行榜共用 Tabs，补 tablist/tab 语义与方向键 */}
            <div className="flex shrink-0 border-b border-default px-3 py-2">
              <Tabs
                id={MESSAGES_TABS_ID}
                items={[
                  {
                    value: 'channels',
                    label: t('messages.sidebar.tabs.channels'),
                    icon: <FiMessageCircle size={14} />,
                  },
                  {
                    value: 'notifications',
                    label: t('messages.sidebar.tabs.notifications'),
                    icon: <FiBell size={14} />,
                    count: unreadCount.total,
                  },
                ]}
                value={activeTab}
                onChange={(next) => setActiveTab(next as ActiveTab)}
                variant="segmented"
                size="sm"
                stretch
                ariaLabel={t('messages.sidebar.title')}
              />
            </div>

            {/* 内容区域 */}
            <div
              role="tabpanel"
              id={tabPanelId(MESSAGES_TABS_ID)}
              aria-labelledby={tabId(MESSAGES_TABS_ID, activeTab)}
              className="flex min-h-0 flex-1 flex-col"
            >
              {activeTab === 'channels' ? (
                <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
                  {isLoading ? (
                    <div className="flex items-center justify-center gap-2 px-3 py-8 text-xs font-medium text-text-muted">
                      <Spinner size="sm" className="text-accent-solid" />
                      <span>{t('messages.sidebar.states.loading')}</span>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {/* 公共频道：刷新按钮挂在这一节的标题右侧 */}
                      <ChannelSection
                        title={t('messages.sidebar.sections.public')}
                        count={channelGroups.public.length}
                        expanded={!collapsedSections.public}
                        onToggle={() => toggleSection('public')}
                        emptyHint={t('messages.sidebar.states.noChannels')}
                        action={
                          <button
                            type="button"
                            onClick={refreshChannels}
                            disabled={isRefreshingChannels}
                            title={t('messages.sidebar.tooltips.refreshChannels')}
                            aria-label={t('messages.sidebar.tooltips.refreshChannels')}
                            className="mr-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:text-accent disabled:opacity-60"
                          >
                            {isRefreshingChannels ? <Spinner size="sm" /> : <RefreshCw size={12} />}
                          </button>
                        }
                      >
                        {channelGroups.public.map((channel) => (
                          <ChannelItem
                            key={channel.channel_id}
                            channel={channel}
                            notificationUnread={unreadByChannel.get(channel.channel_id) ?? 0}
                            isSelected={selectedChannel?.channel_id === channel.channel_id}
                            onClick={() => void selectChannel(channel)}
                          />
                        ))}
                      </ChannelSection>

                      <ChannelSection
                        title={t('messages.sidebar.sections.team')}
                        count={channelGroups.team.length}
                        expanded={!collapsedSections.team}
                        onToggle={() => toggleSection('team')}
                        emptyHint={t('messages.sidebar.states.noTeamChannels')}
                      >
                        {channelGroups.team.map((channel) => (
                          <ChannelItem
                            key={channel.channel_id}
                            channel={channel}
                            notificationUnread={unreadByChannel.get(channel.channel_id) ?? 0}
                            isSelected={selectedChannel?.channel_id === channel.channel_id}
                            onClick={() => void selectChannel(channel)}
                          />
                        ))}
                      </ChannelSection>

                      <ChannelSection
                        title={t('messages.sidebar.sections.private')}
                        count={channelGroups.private.length}
                        expanded={!collapsedSections.private}
                        onToggle={() => toggleSection('private')}
                        emptyHint={t('messages.sidebar.states.noPrivateChannels')}
                      >
                        {channelGroups.private.map((channel) => (
                          <ChannelItem
                            key={channel.channel_id}
                            channel={channel}
                            notificationUnread={unreadByChannel.get(channel.channel_id) ?? 0}
                            isSelected={selectedChannel?.channel_id === channel.channel_id}
                            onClick={() => void selectChannel(channel)}
                          />
                        ))}
                      </ChannelSection>
                    </div>
                  )}
                </div>
              ) : (
                /* 通知列表 */
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex items-center gap-1.5 px-2 pb-2 pt-2.5">
                    <button
                      onClick={async () => {
                        setIsRefreshingNotifications(true);
                        try {
                          await refresh();
                        } finally {
                          setIsRefreshingNotifications(false);
                        }
                      }}
                      disabled={isRefreshingNotifications}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-osu-pink/10 px-2 py-1.5 text-[11px] font-semibold text-accent transition-colors hover:bg-osu-pink/[0.16] disabled:cursor-not-allowed disabled:opacity-60"
                      title={t('messages.sidebar.tooltips.refreshNotifications')}
                      aria-label={t('messages.sidebar.tooltips.refreshNotifications')}
                    >
                      {isRefreshingNotifications ? (
                        <Spinner size="sm" />
                      ) : (
                        <FiRefreshCw size={13} />
                      )}
                      <span>
                        {isRefreshingNotifications
                          ? t('messages.sidebar.actions.refreshingNotifications')
                          : t('messages.sidebar.actions.refreshNotifications')}
                      </span>
                    </button>

                    <button
                      onClick={batchMarkPrivateNotificationsAsRead}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-black/4 px-2 py-1.5 text-[11px] font-semibold text-text-secondary transition-colors hover:bg-black/[0.07] dark:bg-white/6 dark:hover:bg-white/10"
                      title={t('messages.sidebar.tooltips.markPrivateRead')}
                      aria-label={t('messages.sidebar.tooltips.markPrivateRead')}
                    >
                      <FiCheck size={13} />
                      <span>{t('messages.sidebar.actions.markPrivateRead')}</span>
                    </button>
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto px-2">
                    {isNotificationsLoading && (
                      <div className="flex items-center justify-center gap-2 px-3 py-3 text-xs font-medium text-text-muted">
                        <Spinner size="sm" className="text-accent-solid" />
                        <span>{t('messages.sidebar.states.loadingNotifications')}</span>
                      </div>
                    )}

                    {notifications.length === 0 ? (
                      !isNotificationsLoading && (
                        <div className="px-3 py-6 text-center text-xs text-text-muted">
                          {t('messages.sidebar.states.noNotifications')}
                        </div>
                      )
                    ) : (
                      <div className="space-y-1 pb-2">
                        <AnimatePresence initial={false}>
                          {notifications.map((notification) => {
                            const cachedSender =
                              notification.source_user_id !== undefined
                                ? getUserInfoFromCache(notification.source_user_id)
                                : null;

                            return (
                              <NotificationCard
                                key={`notification-${notification.id}`}
                                notification={notification}
                                sender={{
                                  name: cachedSender?.username,
                                  // 缓存里是服务端返回的 avatar_url（无头像时已是默认头像），
                                  // 不再拼 /users/{id}/avatar：该地址对无头像用户会 404
                                  avatarUrl: cachedSender?.avatar_url,
                                }}
                                onMarkAsRead={handleNotificationMarkAsRead}
                                onTeamRequest={handleTeamRequest}
                                onActivate={activateNotification}
                              />
                            );
                          })}
                        </AnimatePresence>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* 主内容区域 */}
      <div className="relative flex h-full min-w-0 flex-1 flex-col">
        {selectedChannel ? (
          <>
            {/* 聊天头部 */}
            <div className="flex h-14 shrink-0 items-center gap-2 border-b border-default pl-5 pr-14">
              {isMobile && (
                <button
                  onClick={() => setShowSidebar(true)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-black/4 dark:hover:bg-white/6"
                  aria-label={t('messages.sidebar.openSidebar')}
                >
                  <FiChevronLeft size={18} />
                </button>
              )}
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex items-baseline gap-2">
                  <h2 className="truncate text-[15px] font-semibold leading-[18px] text-text-primary">
                    {selectedChannel.name}
                  </h2>
                </div>
                <p className="truncate text-[11px] leading-[14px] text-text-muted">
                  {selectedChannel.description ||
                    (selectedChannel.type === 'PM'
                      ? t('messages.sidebar.channelTypes.private')
                      : selectedChannel.type === 'TEAM'
                        ? t('messages.sidebar.channelTypes.team')
                        : t('messages.sidebar.channelTypes.public'))}
                </p>
              </div>
            </div>

            {/* 消息列表：Discord 风格，统一靠左，不做气泡 */}
            <div
              id="chat-message-scroll-container"
              ref={scrollContainerRef}
              className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
            >
              {channelError ? (
                <EmptyState
                  className="h-full"
                  icon={FiAlertTriangle}
                  title={t('messages.chat.loadFailedTitle')}
                  description={t('messages.chat.loadFailedDescription')}
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void selectChannel(selectedChannel)}
                    >
                      {t('common.retry')}
                    </Button>
                  }
                />
              ) : (
                <>
                  {channelLoading && messages.length === 0 && (
                    <div className="space-y-5 py-1" aria-busy="true">
                      <Skeleton avatar lines={2} />
                      <Skeleton avatar lines={2} />
                      <Skeleton avatar lines={3} />
                    </div>
                  )}
                  {messages.length === 0 && !channelLoading && (
                    <div className="flex h-full flex-col items-center justify-center gap-1.5 px-6 text-center">
                      {isDraftChannel(selectedChannel) ? (
                        <>
                          <p className="text-xs font-medium text-text-primary">
                            {t('messages.chat.draftTitle', { name: selectedChannel.name })}
                          </p>
                          <p className="max-w-[260px] text-2xs leading-relaxed text-text-muted">
                            {t('messages.chat.draftHint')}
                          </p>
                        </>
                      ) : (
                        <div className="text-xs text-text-muted">
                          {t('messages.sidebar.noMessage')}
                        </div>
                      )}
                    </div>
                  )}
                  {messages.map((message, index) => {
                    const previous = index > 0 ? messages[index - 1] : undefined;
                    return (
                      <div
                        key={`message-${message.message_id}-${message.channel_id}-${index}`}
                        data-message-id={message.message_id}
                      >
                        <MessageRow
                          message={message}
                          currentUser={user || undefined}
                          isGrouped={shouldGroupWithPrevious(message, previous)}
                        />
                      </div>
                    );
                  })}
                </>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* 消息输入框：保留现有设计，仅补频道相关的占位文案 */}
            <div className="shrink-0">
              <MessageInput
                onSendMessage={sendMessage}
                // 频道列表接口不返回 current_user_attributes，缺字段时必须按"可以发送"处理，
                // 只有服务端明确返回 false（被禁言等）才禁用输入框
                disabled={selectedChannel?.current_user_attributes?.can_message === false}
                placeholder={
                  isDraftChannel(selectedChannel)
                    ? t('messages.chat.draftPlaceholder', { name: selectedChannel.name })
                    : selectedChannel?.current_user_attributes?.can_message_error ||
                      t('messages.chat.placeholderInChannel', { channel: selectedChannel.name })
                }
                maxLength={selectedChannel?.message_length_limit || 1000}
              />
            </div>

            {/* 切换频道时的加载遮罩：覆盖消息列表与发送区，保留顶部频道信息 */}
            {showChannelOverlay && <ChatLoadingOverlay className="inset-x-0 top-14 bottom-0" />}
          </>
        ) : isLoading ? (
          /* 频道列表还在加载：主区保持安静，不要先给一句「选择一个频道」 */
          <div className="flex flex-1 flex-col gap-5 px-6 py-8" aria-busy="true">
            <Skeleton lines={2} className="max-w-sm" />
            <Skeleton avatar lines={2} />
            <Skeleton avatar lines={2} />
            <Skeleton avatar lines={3} />
          </div>
        ) : (
          /* 未选择频道时的占位内容 */
          <div className="flex flex-1 items-center justify-center px-6">
            <div className="max-w-[42ch] text-center">
              {isMobile && (
                <button
                  onClick={() => setShowSidebar(true)}
                  className="mb-4 rounded-lg bg-osu-pink p-3 text-white"
                  aria-label={t('messages.sidebar.openSidebar')}
                >
                  <FiMessageCircle size={24} />
                </button>
              )}
              <h3 className="mb-2 text-base font-semibold text-text-primary">
                {t('messages.sidebar.selectPromptTitle')}
              </h3>
              <p className="text-xs text-text-muted">
                {isMobile
                  ? t('messages.sidebar.selectPromptDescriptionMobile')
                  : t('messages.sidebar.selectPromptDescription')}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 移动端遮罩：必须低于抽屉（--z-overlay），否则会把抽屉盖住 */}
      {isMobile && showSidebar && (
        <div className="absolute inset-0 z-pop bg-black/40" onClick={() => setShowSidebar(false)} />
      )}

      {/* 新建私聊模态框 */}
      <PrivateMessageModal
        isOpen={showNewPMModal}
        onClose={() => setShowNewPMModal(false)}
        onMessageSent={async (newChannel) => {
          if (!isAuthenticated || !newChannel) return;

          try {
            // 只把这个频道插进来，不要用公有频道列表整表覆盖——
            // 那会把已有的私聊（含刚创建的这个）全部抹掉。
            upsertChannels([newChannel]);
            await selectChannel(newChannel);
            void syncChannelPresence();
          } catch (error) {
            console.error('处理新私聊频道失败:', error);
            toast.error(
              resolveApiError(error, t('messages.toasts.loadPrivateChannelFailed')).message
            );
          }
        }}
        currentUser={user || undefined}
      />
    </div>
  );
};

/**
 * 消息中心改为 overlay 后的外壳：状态由 MessageCenterProvider 持有，
 * 页面链接统一唤起它，不再占用路由。
 */
const MessageCenterOverlay: React.FC = () => {
  const { t } = useTranslation();
  const { isOpen, closeMessageCenter } = useMessageCenter();

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMessageCenter();
    };
    document.addEventListener('keydown', handleKeyDown);

    // overlay 打开期间锁住页面滚动，避免背后内容跟着滚
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, closeMessageCenter]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-modal flex items-center justify-center bg-black/40 backdrop-blur-xs sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={closeMessageCenter}
          role="dialog"
          aria-modal="true"
          aria-label={t('messages.sidebar.title')}
        >
          <motion.div
            className="relative flex h-full w-full max-w-wide flex-col overflow-hidden border-default bg-card shadow-2xl sm:h-[calc(100vh-3rem)] sm:max-h-[792px] sm:rounded-xl sm:border"
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18 }}
            onClick={(event) => event.stopPropagation()}
          >
            {/* 关闭按钮：固定在面板右上角，盖在聊天头部右侧的空白区上 */}
            <button
              type="button"
              onClick={closeMessageCenter}
              title={t('common.close')}
              aria-label={t('common.close')}
              className="absolute right-3 top-3 z-pop flex h-8 w-8 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-black/5 hover:text-text-primary dark:hover:bg-white/8"
            >
              <FiX size={18} />
            </button>

            <MessageCenterContent />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default MessageCenterOverlay;
