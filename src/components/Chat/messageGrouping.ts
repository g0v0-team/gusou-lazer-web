import type { ChatMessage } from '@/types';

/**
 * 同一人连续发言合并成一组的时间窗口。
 * 超过 5 分钟一律断开成新的一组（组首重新显示头像、昵称与时间）。
 */
export const MESSAGE_GROUP_WINDOW_MS = 5 * 60 * 1000;

/**
 * 当前消息是否应并入上一条所在的分组。
 * 只有同一个人、同类消息（普通/动作）、且间隔不超过 5 分钟才合并。
 */
export const shouldGroupWithPrevious = (current: ChatMessage, previous?: ChatMessage): boolean => {
  if (!previous) return false;
  if (previous.sender_id !== current.sender_id) return false;
  if (previous.is_action !== current.is_action) return false;

  const gap = new Date(current.timestamp).getTime() - new Date(previous.timestamp).getTime();
  return Number.isFinite(gap) && gap >= 0 && gap <= MESSAGE_GROUP_WINDOW_MS;
};
