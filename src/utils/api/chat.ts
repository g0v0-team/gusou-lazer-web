import { api } from './client';
import { getApiErrorStatus } from '../typeGuards';
import type { ChannelDetailResponse, ChatChannel, ChatUpdatesResponse } from '@/types';

export const chatAPI = {
  getChannels: async () => {
    const response = await api.get('/api/v2/chat/channels');
    return response.data;
  },

  getChannelMessages: async (
    channelId: string | number,
    limit: number = 50,
    since: number = 0,
    until?: number,
    timeout?: number
  ) => {
    const params = new URLSearchParams();
    params.append('limit', limit.toString());
    params.append('since', since.toString());
    if (until !== undefined) {
      params.append('until', until.toString());
    }

    const response = await api.get(
      `/api/v2/chat/channels/${channelId}/messages?${params}`,
      timeout ? { timeout } : undefined
    );
    return response.data;
  },

  sendMessage: async (
    channelId: string | number,
    message: string,
    isAction: boolean = false,
    uuid?: string
  ) => {
    const formData = new URLSearchParams();
    formData.append('message', message);
    formData.append('is_action', isAction.toString());
    if (uuid) {
      formData.append('uuid', uuid);
    }

    const response = await api.post(`/api/v2/chat/channels/${channelId}/messages`, formData, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });
    return response.data;
  },

  /**
   * 拉取当前用户参与的**全部**频道（公有 + 团队 + 私聊），带最近消息与游标。
   *
   * 注意：`GET /chat/channels` 在 realtime 里只返回公有频道，私聊/团队只能从
   * 这里或 `/chat/updates?includes[]=presence` 拿到。
   */
  getPresence: async (timeout?: number) => {
    const response = await api.get('/api/v2/chat/presence', timeout ? { timeout } : undefined);
    return (Array.isArray(response.data) ? response.data : []) as ChatChannel[];
  },

  /**
   * 拉取已加入频道的 presence（含 last_message_id / last_read_id）。
   * 该接口与 lazer 的 GetUpdatesRequest 一致，可用一次请求拿到全部频道的游标。
   */
  getChannelUpdates: async (since: number = 0) => {
    const params = new URLSearchParams();
    params.append('includes[]', 'presence');
    params.append('since', since.toString());

    const response = await api.get(`/api/v2/chat/updates?${params}`, { timeout: 10000 });
    return response.data as ChatUpdatesResponse;
  },

  markAsRead: async (channelId: string | number, messageId: number) => {
    const response = await api.put(
      `/api/v2/chat/channels/${channelId}/mark-as-read/${messageId}`,
      {},
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data;
  },

  createPrivateMessage: async (
    targetId: number,
    message: string,
    isAction: boolean = false,
    uuid?: string
  ) => {
    const formData = new URLSearchParams();
    formData.append('target_id', targetId.toString());
    formData.append('message', message);
    formData.append('is_action', isAction.toString());
    if (uuid) {
      formData.append('uuid', uuid);
    }

    const response = await api.post('/api/v2/chat/new', formData, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });
    return response.data;
  },

  // 频道详情是唯一稳定返回 current_user_attributes / users / recent_messages 的接口，
  // 频道列表只给基础字段，切频道时需要用它补全权限信息
  getChannelDetail: async (channelId: string | number) => {
    const response = await api.get(`/api/v2/chat/channels/${channelId}`);
    return response.data as ChannelDetailResponse;
  },

  joinChannel: async (channelId: string | number, userId: string | number) => {
    const response = await api.put(`/api/v2/chat/channels/${channelId}/users/${userId}`);
    return response.data;
  },

  leaveChannel: async (channelId: string | number, userId: string | number) => {
    const response = await api.delete(`/api/v2/chat/channels/${channelId}/users/${userId}`);
    return response.data;
  },

  getPrivateChannel: async (targetUserId: number) => {
    try {
      const response = await api.get(`/api/v2/chat/private/${targetUserId}`);
      return response.data;
    } catch (error: unknown) {
      if (getApiErrorStatus(error) === 404) {
        return null;
      }
      throw error;
    }
  },

  /**
   * 刷新公开频道的活跃度标记（对应 osu-web 的 `POST /chat/ack`）。
   *
   * 服务端只把 `chat:channel:{id}` 里分数落在 `ActivityTimeoutSeconds` 内的用户算作
   * 公开频道接收者，而只有这个请求会刷新那个分数。
   *
   * 失败需要由调用方决定是否静默，保活失败不影响已加载的消息。
   */
  keepAlive: async (options: { historySince?: number; since?: number; timeout?: number } = {}) => {
    const params = new URLSearchParams();
    if (options.historySince !== undefined) {
      params.append('history_since', options.historySince.toString());
    }
    if (options.since !== undefined) {
      params.append('since', options.since.toString());
    }
    const query = params.toString();

    const response = await api.post(`/api/v2/chat/ack${query ? `?${query}` : ''}`, undefined, {
      timeout: options.timeout ?? 8000,
    });
    return response.data;
  },
};
