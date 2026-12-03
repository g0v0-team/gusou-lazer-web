import React from 'react';
import { useTranslation } from 'react-i18next';
import Spinner from '../primitives/Spinner';

interface ChatLoadingOverlayProps {
  /** 自定义文案 */
  message?: string;
  /** 定位类，默认覆盖整个相对定位容器 */
  className?: string;
}

/**
 * 覆盖在消息区与发送区之上的加载遮罩。
 * 切换频道时消息列表与输入框都不可用，用一个明显的遮罩表达，
 * 避免用户看到旧频道的消息却以为已经切换完成。
 */
const ChatLoadingOverlay: React.FC<ChatLoadingOverlayProps> = ({
  message,
  className = 'inset-0',
}) => {
  const { t } = useTranslation();

  return (
    <div
      className={`absolute z-20 flex items-center justify-center bg-black/20 backdrop-blur-[2px] dark:bg-black/40 ${className}`}
    >
      <div className="flex items-center gap-3 rounded-xl bg-card px-4 py-3 shadow-lg">
        <Spinner size="md" className="text-accent-solid" />
        <span className="text-sm text-text-primary">
          {message ?? t('messages.chat.loadingChannel')}
        </span>
      </div>
    </div>
  );
};

export default ChatLoadingOverlay;
