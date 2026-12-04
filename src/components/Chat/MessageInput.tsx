import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { FiSend } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';

interface MessageInputProps {
  /** 返回 true 表示已送达。只有送达才会清空输入框，失败时保留原文供直接重发 */
  onSendMessage: (message: string) => Promise<boolean>;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
  initialValue?: string;
}

const MIN_HEIGHT = 40;
const MAX_HEIGHT = 120;

const MessageInput: React.FC<MessageInputProps> = ({
  onSendMessage,
  disabled = false,
  placeholder,
  maxLength = 1000,
  initialValue = '',
}) => {
  const { t } = useTranslation();
  const [message, setMessage] = useState(initialValue);
  const [isSending, setIsSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // 连按回车时 isSending 还是上一帧的值，用 ref 兜住同一帧内的重复提交
  const sendingRef = useRef(false);
  const resolvedPlaceholder = placeholder ?? t('messages.chat.placeholder');

  // 自动调整输入框高度
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      // 先重置高度以获取正确的 scrollHeight
      textarea.style.height = `${MIN_HEIGHT}px`;
      const newHeight = Math.min(Math.max(textarea.scrollHeight, MIN_HEIGHT), MAX_HEIGHT);
      textarea.style.height = `${newHeight}px`;
      textarea.style.overflowY = newHeight >= MAX_HEIGHT ? 'auto' : 'hidden';
    }
  }, [message]);

  const handleSend = async () => {
    const text = message.trim();
    if (!text || disabled || isSending || sendingRef.current) return;

    sendingRef.current = true;
    setIsSending(true);
    setSendFailed(false);

    let sent = false;
    try {
      sent = await onSendMessage(text);
    } catch {
      sent = false;
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }

    if (!sent) {
      // 保留原文与光标位置，用户可以直接回车重发
      setSendFailed(true);
      textareaRef.current?.focus();
      return;
    }

    setMessage('');

    // 重置输入框高度
    if (textareaRef.current) {
      textareaRef.current.style.height = `${MIN_HEIGHT}px`;
      textareaRef.current.style.overflowY = 'hidden';
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessage(e.target.value);
    if (sendFailed) setSendFailed(false);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    // 处理粘贴事件，确保不超过最大长度
    const pastedText = e.clipboardData.getData('text');
    const currentLength = message.length;
    const remainingLength = maxLength - currentLength;

    if (pastedText.length > remainingLength) {
      e.preventDefault();
      const truncatedText = pastedText.substring(0, remainingLength);
      setMessage((prev) => prev + truncatedText);
    }
  };

  const isFull = message.length >= maxLength;
  const isNearLimit = message.length >= maxLength * 0.8;
  const canSend = message.trim().length > 0 && !disabled && !isSending;

  return (
    <div className="px-3 pt-1 pb-3">
      <div
        className={`
          flex flex-col rounded-xl border bg-card transition-shadow duration-200
          ${
            disabled
              ? 'border-default'
              : 'border-default focus-within:border-transparent focus-within:ring-2 focus-within:ring-osu-pink'
          }
        `}
      >
        <textarea
          ref={textareaRef}
          value={message}
          onChange={handleChange}
          onKeyPress={handleKeyPress}
          onPaste={handlePaste}
          placeholder={resolvedPlaceholder}
          disabled={disabled}
          maxLength={maxLength}
          className={`
            w-full resize-none overflow-hidden rounded-t-xl bg-transparent
            px-4 pt-3 pb-1 text-sm leading-6
            text-text-primary placeholder:text-text-secondary
            focus:outline-none
            [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]
            ${disabled ? 'cursor-not-allowed opacity-60' : ''}
          `}
          rows={1}
          style={{
            minHeight: `${MIN_HEIGHT}px`,
            maxHeight: `${MAX_HEIGHT}px`,
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        />

        {/* 底部行：左侧状态提示，右侧字数 + 发送按钮，整行贴住框底 */}
        <div className="flex items-center gap-2 px-2 pb-1.5 pl-4">
          <span
            role={sendFailed ? 'alert' : undefined}
            className={`
              min-w-0 flex-1 truncate text-[11px] leading-none
              ${disabled || sendFailed ? 'text-danger' : ''}
            `}
          >
            {disabled
              ? t('messages.chat.cannotSend')
              : sendFailed
                ? t('messages.chat.sendFailedRetry')
                : ''}
          </span>

          {message.length > 0 && (
            <span
              className={`
                flex-shrink-0 text-[11px] leading-none tabular-nums
                ${isFull ? 'text-danger' : isNearLimit ? 'text-warning' : 'text-text-secondary'}
              `}
            >
              {message.length}/{maxLength}
            </span>
          )}

          <motion.button
            type="button"
            whileTap={canSend ? { scale: 0.92 } : undefined}
            onClick={() => void handleSend()}
            disabled={!canSend}
            aria-label={t('messages.chat.send')}
            aria-busy={isSending || undefined}
            title={t('messages.chat.send')}
            className={`
              flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg
              transition-colors duration-150
              ${
                canSend
                  ? 'text-text-primary hover:bg-osu-pink/10 hover:text-accent'
                  : 'cursor-not-allowed text-text-secondary'
              }
            `}
          >
            <FiSend size={16} className={isSending ? 'opacity-50' : undefined} />
          </motion.button>
        </div>
      </div>
    </div>
  );
};

export default MessageInput;
