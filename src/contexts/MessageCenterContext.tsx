import React, { useCallback, useMemo, useState } from 'react';
import { MessageCenterContext } from './messageCenterContextCore';
import type {
  MessageCenterContextValue,
  MessageCenterTab,
  MessageCenterTarget,
} from './messageCenterContextCore';

export const MessageCenterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [requestedTab, setRequestedTab] = useState<MessageCenterTab>('channels');
  const [requestedTarget, setRequestedTarget] = useState<MessageCenterTarget | null>(null);

  // 先记下目标标签再打开：overlay 关闭时内容会卸载，重新挂载即以该标签初始化
  const openMessageCenter = useCallback(
    (tab: MessageCenterTab = 'channels', target: MessageCenterTarget | null = null) => {
      setRequestedTab(tab);
      setRequestedTarget(target);
      setIsOpen(true);
    },
    []
  );
  const clearRequestedTarget = useCallback(() => setRequestedTarget(null), []);
  const closeMessageCenter = useCallback(() => setIsOpen(false), []);
  const toggleMessageCenter = useCallback(() => setIsOpen((prev) => !prev), []);

  const value = useMemo<MessageCenterContextValue>(
    () => ({
      isOpen,
      requestedTab,
      requestedTarget,
      openMessageCenter,
      clearRequestedTarget,
      closeMessageCenter,
      toggleMessageCenter,
    }),
    [
      isOpen,
      requestedTab,
      requestedTarget,
      openMessageCenter,
      clearRequestedTarget,
      closeMessageCenter,
      toggleMessageCenter,
    ]
  );

  return <MessageCenterContext.Provider value={value}>{children}</MessageCenterContext.Provider>;
};
