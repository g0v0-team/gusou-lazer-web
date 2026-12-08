import { isRecord } from './typeGuards';
import type { APINotification, NotificationDetails } from '@/types';

const toFiniteNumber = (value: unknown): number | null => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

export const normalizeNotificationDetails = (value: unknown): NotificationDetails =>
  isRecord(value) ? { ...value } : {};

/**
 * 把 GET /notifications 与 WebSocket 两条来源的原始数据归一化成同一形状。
 *
 * 后端 `object_id` 是数字、WebSocket 推送是字符串，而 UI 里到处用
 * `object_id === channel.channel_id.toString()` 比较，不统一就永远匹配不上；
 * `is_read` 在旧响应里缺失也会被当成未读。所有通知都必须经过这里。
 */
export const normalizeNotification = (
  value: unknown,
  options: { fallbackId?: number } = {}
): APINotification | null => {
  if (!isRecord(value)) return null;

  const rawId = toFiniteNumber(value.id);
  // realtime 对未落库的通知会下发 id = 0，此时必须退回调用方给的兜底 id，
  // 否则所有这类通知会共享同一个 id，去重和标记已读都会串到一起。
  const id = rawId !== null && rawId > 0 ? rawId : options.fallbackId;
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  if (id === undefined || name === '') return null;

  const objectId = toFiniteNumber(value.object_id);
  const sourceUserId = toFiniteNumber(value.source_user_id);

  return {
    id,
    name,
    created_at:
      typeof value.created_at === 'string' && value.created_at.trim() !== ''
        ? value.created_at
        : new Date().toISOString(),
    object_type: typeof value.object_type === 'string' ? value.object_type : 'unknown',
    // 缺失时退回通知自身 id，避免退化成 "undefined" 让所有条目互相匹配。
    object_id: objectId === null ? String(id) : String(objectId),
    source_user_id: sourceUserId === null ? undefined : sourceUserId,
    is_read: value.is_read === true,
    details: normalizeNotificationDetails(value.details),
  };
};

/** 判断是否为频道消息类通知（私聊、团队频道等）。 */
export const isChannelNotification = (notification: APINotification): boolean =>
  notification.name.startsWith('channel');
