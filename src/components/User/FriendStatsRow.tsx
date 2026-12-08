import React from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, MessageCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import FriendActions from './FriendActions';
import type { FriendshipStatus } from './FriendActions';

export interface FriendStatsRowProps {
  status: FriendshipStatus;
  followerCount?: number;
  /** 订阅此人作图的人数（profile 顶部那枚铃铛） */
  mappingFollowerCount?: number;
  isSelf?: boolean;
  /** 是否出现「发私信」：未登录、自己、或没有消息中心时都不出现 */
  canMessage?: boolean;
  onAdd?: () => void | Promise<void>;
  onRemove?: () => void | Promise<void>;
  onBlock?: () => void | Promise<void>;
  onUnblock?: () => void | Promise<void>;
  onMessage?: () => void;
  className?: string;
}

const noop = () => undefined;

/**
 * 资料页那一排用户操作（关注 / 订阅作图 / 发私信）的纯展示版本：
 * 状态全部由 props 驱动，不碰关系接口与消息中心，设计台才能把每种组合铺开看。
 */
const FriendStatsRow: React.FC<FriendStatsRowProps> = ({
  status,
  followerCount = 0,
  mappingFollowerCount = 0,
  isSelf = false,
  canMessage = false,
  onAdd = noop,
  onRemove = noop,
  onBlock = noop,
  onUnblock = noop,
  onMessage = noop,
  className = '',
}) => {
  const { t } = useTranslation();

  return (
    <div className={`relative flex flex-wrap gap-3 ${className}`}>
      <FriendActions
        status={status}
        onAdd={onAdd}
        onRemove={onRemove}
        onBlock={onBlock}
        onUnblock={onUnblock}
        followerCount={followerCount}
        isSelf={isSelf}
      />
      <div className="bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 px-4 py-2 rounded-full flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 friend-button-shadow">
        <Bell className="w-4 h-4" />
        <span>{mappingFollowerCount}</span>
      </div>
      {canMessage && (
        <motion.button
          type="button"
          onClick={onMessage}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          title={t('profile.friendActions.message')}
          aria-label={t('profile.friendActions.message')}
          className="bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 px-3 py-2 rounded-full flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 transition-all duration-200 cursor-pointer select-none focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
        >
          <MessageCircle className="w-4 h-4" />
          <span>{t('profile.friendActions.message')}</span>
        </motion.button>
      )}
    </div>
  );
};

export default FriendStatsRow;
