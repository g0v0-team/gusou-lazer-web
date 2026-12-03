import React from 'react';

/**
 * 消息中心已从独立路由改为全局 overlay，打开状态放在 Context 里，
 * 这样导航栏、通知入口以及任意页面都能唤起同一个实例。
 */

/** overlay 内的两个标签：聊天频道 / 通知列表 */
export type MessageCenterTab = 'channels' | 'notifications';

export interface MessageCenterContextValue {
  isOpen: boolean;
  /** 本次打开落在哪个标签；顶栏的聊天 / 通知两半分别请求不同的值 */
  requestedTab: MessageCenterTab;
  openMessageCenter: (tab?: MessageCenterTab) => void;
  closeMessageCenter: () => void;
  toggleMessageCenter: () => void;
}

export const MessageCenterContext = React.createContext<MessageCenterContextValue | null>(null);
