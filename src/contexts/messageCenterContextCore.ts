import React from 'react';

/**
 * 消息中心已从独立路由改为全局 overlay，打开状态放在 Context 里，
 * 这样导航栏、通知入口以及任意页面都能唤起同一个实例。
 */

/** overlay 内的两个标签：聊天频道 / 通知列表 */
export type MessageCenterTab = 'channels' | 'notifications';

/**
 * 「找人聊天」的目标：打开消息中心后直接落到与这个人的私聊。
 * 已有私聊就选中它；还没有则打开新建私信弹窗并预填收件人。
 */
export interface MessageCenterTarget {
  userId: number;
  username: string;
  /** 触发方已知的头像，草稿会话先用它占位，免得侧栏闪一下默认头像 */
  avatarUrl?: string | null;
}

export interface MessageCenterContextValue {
  isOpen: boolean;
  /** 本次打开落在哪个标签；顶栏的聊天 / 通知两半分别请求不同的值 */
  requestedTab: MessageCenterTab;
  /** 本次打开要发起的私信对象。overlay 消费一次后立刻清空，避免重复触发 */
  requestedTarget: MessageCenterTarget | null;
  openMessageCenter: (tab?: MessageCenterTab, target?: MessageCenterTarget | null) => void;
  clearRequestedTarget: () => void;
  closeMessageCenter: () => void;
  toggleMessageCenter: () => void;
}

export const MessageCenterContext = React.createContext<MessageCenterContextValue | null>(null);
