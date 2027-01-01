import React, { useCallback, useEffect, useState, useRef, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FiUserX } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import UserProfileLayout from '../components/User/UserProfileLayout';
import { userAPI } from '@/utils/api';
import type { User, GameMode, UserPageSsrPayload } from '@/types';
import { getUserPageSsrMaxAge, getUserPageSsrPayloadFromDocument } from '@/utils/userPageSsr';
import { useSsrData } from '@/contexts/useSsrData';
import Spinner from '../components/primitives/Spinner';
import { Button, EmptyState } from '../components/primitives';

const UserPage: React.FC = () => {
  const { t } = useTranslation();
  const { userPage: serverPayload } = useSsrData();
  const navigate = useNavigate();
  const { userId } = useParams<{ userId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const modeFromUrl = searchParams.get('mode') as GameMode | null;
  const initialSsrPayload = useMemo<UserPageSsrPayload | null>(() => {
    const payload = serverPayload ?? getUserPageSsrPayloadFromDocument();
    if (!payload || !userId) return null;

    const isCurrentRoute = payload.route.userId === userId;
    const isCurrentMode = modeFromUrl ? payload.route.mode === modeFromUrl : !payload.route.mode;
    const isFresh = Date.now() - new Date(payload.fetchedAt).getTime() <= getUserPageSsrMaxAge();

    return isCurrentRoute && isCurrentMode && isFresh ? payload : null;
  }, [modeFromUrl, serverPayload, userId]);
  const [user, setUser] = useState<User | null>(() => initialSsrPayload?.user ?? null);
  const [loading, setLoading] = useState(!initialSsrPayload);
  const [error, setError] = useState<string | null>(null);

  // 从 URL 参数、SSR 用户默认模式或后端返回的用户默认模式获取当前模式
  const [selectedMode, setSelectedMode] = useState<GameMode>(
    modeFromUrl || initialSsrPayload?.route.mode || initialSsrPayload?.user.g0v0_playmode || 'osu'
  );

  const [isRankHistoryUpdating, setIsRankHistoryUpdating] = useState(false);
  const [rankHistoryAnimationKey, setRankHistoryAnimationKey] = useState(0);

  // 使用 ref 来跟踪最新的请求，防止竞态条件
  const abortControllerRef = useRef<AbortController | null>(null);
  const latestModeRef = useRef<GameMode>(selectedMode);
  const latestLoadedModeRef = useRef<GameMode>(initialSsrPayload?.route.mode ?? selectedMode);
  const latestLoadedRequestModeRef = useRef<GameMode | undefined>(initialSsrPayload?.route.mode);
  const hasVisibleUserRef = useRef(Boolean(initialSsrPayload));
  const userInitiatedModeChangeRef = useRef(false);

  // 切换到其他用户的资料页时，清掉上一次页面遗留的模式切换标记
  useEffect(() => {
    userInitiatedModeChangeRef.current = false;
  }, [userId]);

  // 当用户数据加载后，如果 URL 没有指定模式，使用用户的 g0v0_playmode
  useEffect(() => {
    if (modeFromUrl) {
      setSelectedMode(modeFromUrl);
    } else if (user?.g0v0_playmode && selectedMode !== user.g0v0_playmode) {
      setSelectedMode(user.g0v0_playmode);
    }
  }, [modeFromUrl, user?.g0v0_playmode]);

  useEffect(() => {
    if (!userId) return;

    const isUserModeSwitch = userInitiatedModeChangeRef.current;
    const requestedMode: GameMode | undefined = isUserModeSwitch
      ? selectedMode
      : (modeFromUrl ?? undefined);
    const isSsrMatchingRequest = modeFromUrl
      ? initialSsrPayload?.route.mode === modeFromUrl
      : !initialSsrPayload?.route.mode;

    if (initialSsrPayload && isSsrMatchingRequest && !isUserModeSwitch) {
      setUser(initialSsrPayload.user);
      latestLoadedModeRef.current = selectedMode;
      latestLoadedRequestModeRef.current = requestedMode;
      hasVisibleUserRef.current = true;
      setIsRankHistoryUpdating(false);
      setLoading(false);
      setError(null);
      return;
    }

    if (
      !modeFromUrl &&
      !userInitiatedModeChangeRef.current &&
      hasVisibleUserRef.current &&
      latestLoadedRequestModeRef.current === undefined
    ) {
      return;
    }

    // 取消之前的请求
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // 创建新的 AbortController
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    latestModeRef.current = selectedMode;

    // 首次加载才显示 loading，模式切换时保持当前数据可见
    if (!user) {
      setLoading(true);
    }
    const shouldAnimateRankRefresh =
      userInitiatedModeChangeRef.current &&
      hasVisibleUserRef.current &&
      latestLoadedModeRef.current !== selectedMode;
    setIsRankHistoryUpdating(shouldAnimateRankRefresh);
    setError(null);

    userAPI
      .getUser(userId, requestedMode)
      .then((userData) => {
        // 只有当请求未被取消且仍然是最新的模式时才更新数据
        if (!abortController.signal.aborted && latestModeRef.current === selectedMode) {
          const resolvedMode =
            !modeFromUrl && !isUserModeSwitch && userData.g0v0_playmode
              ? userData.g0v0_playmode
              : selectedMode;
          setUser(userData);
          if (resolvedMode !== selectedMode) {
            setSelectedMode(resolvedMode);
          }
          latestLoadedModeRef.current = resolvedMode;
          latestLoadedRequestModeRef.current = requestedMode;
          hasVisibleUserRef.current = true;
          if (shouldAnimateRankRefresh) {
            setRankHistoryAnimationKey((current) => current + 1);
          }
          setError(null);
        }
      })
      .catch((err: unknown) => {
        // 忽略被取消的请求
        if (abortController.signal.aborted) return;

        const message = (err as { response?: { data?: { detail?: string } } }).response?.data
          ?.detail;
        setError(message || t('profile.errors.loadFailed'));
        setUser(null);
        hasVisibleUserRef.current = false;
      })
      .finally(() => {
        if (!abortController.signal.aborted) {
          userInitiatedModeChangeRef.current = false;
          setIsRankHistoryUpdating(false);
          setLoading(false);
        }
      });

    // 清理函数：取消请求
    return () => {
      abortController.abort();
    };
  }, [initialSsrPayload, modeFromUrl, userId, selectedMode, t]);

  const handleModeChange = (mode: GameMode) => {
    if (mode === selectedMode) return;

    userInitiatedModeChangeRef.current = true;
    setSelectedMode(mode);

    // 把模式写进地址栏，让 URL、请求模式与页面展示保持一致（刷新/分享也能回到该模式）
    if (modeFromUrl !== mode) {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set('mode', mode);
          return params;
        },
        { replace: true }
      );
    }
  };

  /**
   * 静默重新拉取用户数据：关注/取关之后 follower 计数只会由服务端改变，
   * 这里沿用当前展示数据所用的模式重拉一次，不进入 loading 状态。
   */
  const handleUserRefresh = useCallback(async () => {
    if (!userId) return;
    try {
      const userData = await userAPI.getUser(userId, latestLoadedRequestModeRef.current);
      setUser(userData);
    } catch {
      // 关系写入已成功，计数校准失败时不打断当前页面
    }
  }, [userId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Spinner size="lg" className="text-accent-solid" />
      </div>
    );
  }

  if (error || !user) {
    return (
      <EmptyState
        icon={FiUserX}
        title={t('profile.errors.userNotFound')}
        description={error || t('profile.errors.checkId')}
        action={
          <Button variant="secondary" onClick={() => navigate('/')}>
            {t('common.backToHome')}
          </Button>
        }
        className="min-h-[60vh]"
      />
    );
  }

  return (
    <UserProfileLayout
      user={user}
      selectedMode={selectedMode}
      onModeChange={handleModeChange}
      onUserUpdate={setUser}
      onUserRefresh={handleUserRefresh}
      isRankHistoryUpdating={isRankHistoryUpdating}
      rankHistoryAnimationKey={rankHistoryAnimationKey}
      initialRecentActivities={initialSsrPayload?.recentActivities}
      initialRecentActivitiesHasMore={initialSsrPayload?.recentActivitiesHasMore}
    />
  );
};

export default UserPage;
