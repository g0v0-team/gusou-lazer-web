import { useContext } from 'react';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import FriendStatsRow from './FriendStatsRow';
import { useFriendRelationship } from '../../hooks/useFriendRelationship';
import { useAuth } from '../../contexts/AuthContext';
import { MessageCenterContext } from '../../contexts/messageCenterContextCore';
import type { User } from '@/types';

export default function FriendStats({ user, selfId }: { user: User; selfId?: number }) {
  const { t } = useTranslation();
  const { user: self } = useAuth();
  const resolvedSelfId = selfId ?? self?.id;

  // 直接检查是否为自己
  const isCurrentUserSelf = resolvedSelfId === user.id;

  // 始终调用 hook（遵循 React Hooks 规则），即使参数可能无效
  const { status, add, remove, block, unblock } = useFriendRelationship(
    user.id ?? 0,
    resolvedSelfId ?? 0
  );

  // 刻意不用 useMessageCenter：这个组件也会在缺少 Provider 的场景下渲染，
  // 那里整个私信入口直接不出现，而不是抛错。
  const messageCenter = useContext(MessageCenterContext);

  // 如果没有有效的用户ID，显示加载状态
  if (!resolvedSelfId || !user?.id) {
    return (
      <div className="flex gap-3">
        <div className="bg-gray-100 dark:bg-gray-800 px-4 py-2 rounded-full flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <span>{t('profile.friends.loading')}</span>
        </div>
        <div className="bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 px-4 py-2 rounded-full flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 friend-button-shadow">
          <Bell className="w-4 h-4" />
          <span>{user.mapping_follower_count ?? 0}</span>
        </div>
      </div>
    );
  }

  // 优先使用直接比较的结果，只有当无法确定时才使用 hook 的结果
  const finalIsSelf = isCurrentUserSelf;
  // 自己的页面、未登录（走不到这里）、或没有消息中心时都不给入口
  const canMessage = Boolean(messageCenter) && !finalIsSelf;

  /**
   * 交给消息中心收口：已有私聊就选中它，还没有则挂一个本地草稿会话，
   * 让用户先写第一句，发送时才真正建立会话。
   */
  const handleMessage = () => {
    if (!messageCenter) return;
    messageCenter.openMessageCenter('channels', {
      userId: user.id,
      username: user.username ?? '',
      avatarUrl: user.avatar_url ?? null,
    });
  };

  return (
    <FriendStatsRow
      status={status}
      followerCount={user.follower_count ?? 0}
      mappingFollowerCount={user.mapping_follower_count ?? 0}
      isSelf={finalIsSelf}
      canMessage={canMessage}
      onAdd={add}
      onRemove={remove}
      onBlock={block}
      onUnblock={unblock}
      onMessage={handleMessage}
    />
  );
}
