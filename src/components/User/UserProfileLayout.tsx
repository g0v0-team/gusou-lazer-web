import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LevelProgress from '../UI/LevelProgress';
import { type User, type GameMode, type BestScore, type UserActivity } from '@/types';
import FriendStats from './FriendStats';
import UserRecentActivity from './UserRecentActivity';
import UserPinnedScores from './UserPinnedScores';
import UserBestScores from './UserBestScores';
import UserRecentScores from './UserRecentScores';
import UserPageDisplay from './UserPageDisplay';
import RestrictedBanner from './RestrictedBanner';
import ProfileHeroCard from './ProfileHeroCard';
import { FaTools } from 'react-icons/fa';
import { useAuth } from '../../hooks/useAuth';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { useProfileColor } from '@/contexts/ProfileColorContext';

interface UserProfileLayoutProps {
  user: User;
  selectedMode: GameMode;
  onModeChange: (mode: GameMode) => void;
  onUserUpdate?: (user: User) => void; // 添加用户更新回调
  onUserRefresh?: () => void | Promise<void>; // 静默重新拉取用户数据（关注后校准计数）
  initialRecentActivities?: UserActivity[];
  initialRecentActivitiesHasMore?: boolean;
  isRankHistoryUpdating?: boolean;
  rankHistoryAnimationKey?: number;
}

const UserProfileLayout: React.FC<UserProfileLayoutProps> = ({
  user,
  selectedMode,
  onModeChange,
  onUserUpdate,
  onUserRefresh,
  initialRecentActivities,
  initialRecentActivitiesHasMore,
  isRankHistoryUpdating = false,
  rankHistoryAnimationKey = 0,
}) => {
  const { t } = useTranslation();
  const { refreshUser, user: currentUser } = useAuth();
  const { preferences, updatePreference } = useUserPreferences();
  const { profileColor, setProfileColorLocal, resetProfileColor } = useProfileColor();

  // 用于跨组件刷新的 ref
  const pinnedScoresRefreshRef = useRef<(() => void) | null>(null);
  const bestScoresRefreshRef = useRef<(() => void) | null>(null);
  const pinActionRef = useRef<{
    handlePin: (score: BestScore) => void;
    handleUnpin: (scoreId: number) => void;
  } | null>(null);
  const bestScoresActionRef = useRef<{
    updatePinStatus: (scoreId: number, isPinned: boolean) => void;
  } | null>(null);

  const stats = user.statistics_rulesets?.[selectedMode] ?? user.statistics;
  const levelProgress = stats?.level?.progress ?? 0;
  const levelCurrent = stats?.level?.current ?? 0;

  // 检查是否可以编辑（仅自己的页面）
  const canEdit = currentUser?.id === user.id;

  // 进入用户资料页时，按查看的用户配色应用，离开时还原
  useEffect(() => {
    // 优先从本地存储获取颜色，避免 API 延迟导致的闪烁
    const getViewedUserColor = () => {
      // 如果是查看自己的页面，使用当前已保存的颜色（本地存储优先）
      if (currentUser?.id === user.id) {
        try {
          const storedColor = localStorage.getItem('user_profile_color');
          if (storedColor) return storedColor;
        } catch (e) {
          console.error('Failed to read from localStorage:', e);
        }
      }
      // 查看他人页面或本地无存储时，使用用户的 profile_colour
      // 确保颜色值以 # 开头
      const rawColor = user.profile_colour || '5CA9E5';
      return rawColor.startsWith('#') ? rawColor : `#${rawColor}`;
    };

    const viewedColor = getViewedUserColor();
    setProfileColorLocal(viewedColor);

    return () => {
      resetProfileColor();
    };
  }, [user.profile_colour, user.id, currentUser?.id, setProfileColorLocal, resetProfileColor]);

  // 头图展开状态 - 确保有明确的初始值
  const [isCoverExpanded, setIsCoverExpanded] = useState(() => {
    return preferences.profile_cover_expanded ?? false;
  });

  // 当偏好设置加载完成时，更新本地状态
  useEffect(() => {
    // 只在偏好设置实际存在时更新
    if (preferences.profile_cover_expanded !== undefined) {
      setIsCoverExpanded(preferences.profile_cover_expanded);
    }
  }, [preferences.profile_cover_expanded]);

  // 处理头像更新
  const handleAvatarUpdate = async (newAvatarUrl: string) => {
    console.log('头像更新成功，延迟刷新用户信息:', newAvatarUrl);
    // 延迟刷新用户信息，确保服务器端已经处理完成
    setTimeout(async () => {
      console.log('执行延迟刷新用户信息');
      await refreshUser();
    }, 3000); // 延迟3秒，给服务器更多时间处理
  };

  // 处理头图展开/收起
  const handleToggleCover = async () => {
    const newExpandedState = !isCoverExpanded;
    setIsCoverExpanded(newExpandedState);

    // 仅在当前用户查看自己的页面时保存偏好设置
    if (canEdit) {
      await updatePreference('profile_cover_expanded', newExpandedState);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-0 md:px-4 lg:px-6 py-4 md:py-6">
      {/* 主卡片 */}
      <div className="bg-card md:shadow-lg md:rounded-t-2xl md:rounded-b-2xl overflow-hidden md:border md:border-card">
        {/* 受限用户提示 - 仅管理员可见 */}
        {user.is_restricted && currentUser?.is_admin && (
          <div className="px-3 md:px-6 pt-4">
            <RestrictedBanner />
          </div>
        )}

        <ProfileHeroCard
          user={user}
          selectedMode={selectedMode}
          onModeChange={onModeChange}
          isCoverExpanded={isCoverExpanded}
          onToggleCover={handleToggleCover}
          onAvatarUpdate={handleAvatarUpdate}
          isRankHistoryUpdating={isRankHistoryUpdating}
          rankHistoryAnimationKey={rankHistoryAnimationKey}
        />

        {/* 好友/消息 + 等级进度 */}
        <div className="bg-transparent md:bg-card px-3 md:px-6 py-4 md:py-6 relative border-b border-card">
          <div className="flex items-center justify-between relative">
            <FriendStats user={user} onUserRefresh={onUserRefresh} />
            <div className="flex items-center gap-4">
              {/* 进度条 */}
              <LevelProgress
                levelCurrent={levelCurrent}
                levelProgress={levelProgress}
                className="flex-1"
                tint={profileColor}
              />
            </div>
          </div>
        </div>

        {/* 个人页面 */}
        <div className="bg-transparent md:bg-card px-3 md:px-6 py-3 md:py-4 border-b border-card">
          <UserPageDisplay user={user} onUserUpdate={onUserUpdate} />
        </div>

        {/* 用户最近活动 */}
        <div className="bg-transparent md:bg-card px-3 md:px-6 py-3 md:py-4 border-b border-card">
          <UserRecentActivity
            userId={user.id}
            initialActivities={initialRecentActivities}
            initialHasMore={initialRecentActivitiesHasMore}
          />
        </div>

        {/* 用户置顶成绩 */}
        <div className="bg-transparent md:bg-card px-3 md:px-6 py-3 md:py-4 border-b border-card">
          <UserPinnedScores
            userId={user.id}
            selectedMode={selectedMode}
            user={user}
            refreshRef={pinnedScoresRefreshRef}
            onPinActionRef={pinActionRef}
            bestScoresActionRef={bestScoresActionRef}
          />
        </div>

        {/* 用户最佳成绩 */}
        <div className="bg-transparent md:bg-card px-3 md:px-6 py-3 md:py-4 border-b border-card">
          <UserBestScores
            userId={user.id}
            selectedMode={selectedMode}
            user={user}
            refreshRef={bestScoresRefreshRef}
            onPinnedListRefresh={() => pinnedScoresRefreshRef.current?.()}
            pinActionRef={pinActionRef}
            bestScoresActionRef={bestScoresActionRef}
          />
        </div>

        {/* 用户最近成绩 */}
        <div className="bg-transparent md:bg-card px-3 md:px-6 py-3 md:py-4 border-b border-card">
          <UserRecentScores userId={user.id} selectedMode={selectedMode} user={user} />
        </div>

        {/* 施工中 */}
        <div className="p-3 md:rounded-b-2xl h-[500px] flex flex-col justify-center bg-surface-2">
          <div className="flex justify-center items-center h-full">
            <p className="flex items-center gap-2 text-fg-subtle">
              <FaTools className="text-lg" />
              {t('profile.info.underConstruction')}
            </p>
          </div>
        </div>
      </div>
    </main>
  );
};

export default UserProfileLayout;
