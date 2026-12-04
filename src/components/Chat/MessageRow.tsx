import React from 'react';
import UserChip from '../UI/UserChip';
import UserLink from '../UI/UserLink';
import UserHoverCard from '../UI/UserHoverCard';
import type { ChatMessage, User } from '../../types';
import { useTranslation } from 'react-i18next';

interface MessageRowProps {
  message: ChatMessage;
  currentUser?: User;
  /** true = 与上一条同人连发，隐藏头像与昵称，只保留内容 */
  isGrouped?: boolean;
}

/**
 * 全部靠左、无气泡。
 * 时间只在悬停该行时出现在右侧，避免长列表被时间戳切碎。
 */
const MessageRow: React.FC<MessageRowProps> = ({ message, currentUser, isGrouped = false }) => {
  const { t, i18n } = useTranslation();
  const isOwnMessage = message.sender_id === currentUser?.id;
  const timestamp = new Date(message.timestamp);
  const locale = i18n.language || (typeof navigator !== 'undefined' ? navigator.language : 'en');

  const timeLabel = Number.isNaN(timestamp.getTime())
    ? ''
    : timestamp.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  const senderName = isOwnMessage
    ? t('messages.chat.you')
    : message.sender?.username || t('messages.sidebar.unknownUser');

  return (
    <div
      className={`
        group relative flex gap-3 rounded-md px-2 py-0.5
        hover:bg-black/[0.035] dark:hover:bg-white/[0.05]
        ${isGrouped ? 'mt-0.5' : 'mt-3.5'}
      `}
    >
      {isGrouped ? (
        <div className="w-8 flex-shrink-0" aria-hidden="true" />
      ) : (
        <div className="flex flex-shrink-0 items-start">
          <UserChip
            userId={message.sender_id}
            username={senderName}
            avatarUrl={message.sender?.avatar_url}
            showName={false}
            decorative
            title={isOwnMessage ? t('common.openOwnProfile') : undefined}
          />
        </div>
      )}

      <div className="min-w-0 flex-1">
        {!isGrouped && (
          <div className="flex items-baseline gap-2">
            <UserHoverCard
              userId={message.sender_id}
              username={message.sender?.username || senderName}
              avatarUrl={message.sender?.avatar_url}
            >
              <UserLink
                userId={message.sender_id}
                username={senderName}
                title={isOwnMessage ? t('common.openOwnProfile') : undefined}
                className={`truncate text-[13px] font-bold leading-4 ${
                  isOwnMessage ? 'text-accent' : 'text-text-primary'
                }`}
              >
                {senderName}
              </UserLink>
            </UserHoverCard>
            {/* 组首固定显示时间，组内后续消息的时间仍在悬停时出现 */}
            {timeLabel && (
              <span className="flex-shrink-0 text-[11px] leading-4 tabular-nums text-text-muted">
                {timeLabel}
              </span>
            )}
          </div>
        )}

        <div
          className={`
            selectable-text whitespace-pre-wrap break-words text-[13px] leading-[1.6]
            text-text-primary
            ${message.is_action ? 'italic text-text-secondary' : ''}
            ${isGrouped ? '' : 'mt-0.5'}
          `}
        >
          {message.is_action && <span className="opacity-75">* {senderName} </span>}
          {message.content}
        </div>
      </div>

      {isGrouped && (
        <span
          className="pointer-events-none absolute right-2 top-1 text-2xs leading-3 tabular-nums text-text-muted opacity-0 group-hover:opacity-100"
          aria-hidden="true"
        >
          {timeLabel}
        </span>
      )}
    </div>
  );
};

export default React.memo(MessageRow);
