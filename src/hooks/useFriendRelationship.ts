import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { friendsAPI, handleApiError } from '../utils/api';
import { getApiErrorStatus, getApiErrorMessage, getErrorMessage } from '../utils/typeGuards';

export type FriendStatus = {
  isFriend: boolean;
  isBlocked: boolean;
  isMutual: boolean;
  followsMe: boolean;
  loading: boolean;
  isSelf: boolean;
};

const relationshipStatusCache = new Map<string, FriendStatus>();
const relationshipRequestCache = new Map<string, Promise<FriendStatus>>();

/** 清空关系缓存；登录态变化时调用，避免沿用上一个会话的关系状态 */
export const clearRelationshipStatusCache = (): void => {
  relationshipStatusCache.clear();
  relationshipRequestCache.clear();
};

interface RelationshipResponse {
  is_following?: boolean;
  isBlocked?: boolean;
  mutual?: boolean;
  is_followed?: boolean;
}

const createSelfStatus = (): FriendStatus => ({
  isFriend: false,
  isBlocked: false,
  isMutual: false,
  followsMe: false,
  loading: false,
  isSelf: true,
});

const mapRelationshipResponse = (
  response: RelationshipResponse | null | undefined
): FriendStatus => ({
  isFriend: !!response?.is_following,
  isBlocked: !!response?.isBlocked,
  isMutual: !!response?.mutual,
  followsMe: !!response?.is_followed,
  loading: false,
  isSelf: false,
});

export function useFriendRelationship(targetUserId: number, selfUserId: number) {
  const { t } = useTranslation();
  const mountedRef = useRef(true);
  // 关系状态版本号：写操作成功后递增，作废更早发出的读取请求
  const versionRef = useRef(0);

  // 参数验证
  const isValidUserId = (id: unknown): id is number => {
    return typeof id === 'number' && !isNaN(id) && id > 0;
  };

  if (!isValidUserId(targetUserId)) {
    console.error('Invalid targetUserId:', targetUserId);
  }

  if (!isValidUserId(selfUserId)) {
    console.error('Invalid selfUserId:', selfUserId);
  }

  const [status, setStatus] = useState<FriendStatus>({
    isFriend: false,
    isBlocked: false,
    isMutual: false,
    followsMe: false,
    loading: true, // 初始总是 loading，让 API 来判断
    isSelf: false, // 初始假设不是自己，让 API 来判断
  });

  const refresh = useCallback(
    async (options?: { force?: boolean; knownBlocked?: boolean }) => {
      // 验证 targetUserId 是否有效
      if (!isValidUserId(targetUserId)) {
        console.error('Cannot make API call with invalid targetUserId:', targetUserId);
        setStatus((prev) => ({ ...prev, loading: false }));
        return;
      }

      // 验证 selfUserId 是否有效
      if (!isValidUserId(selfUserId)) {
        console.error('Cannot make API call with invalid selfUserId:', selfUserId);
        setStatus((prev) => ({ ...prev, loading: false }));
        return;
      }

      const relationshipKey = `${selfUserId}:${targetUserId}`;

      if (targetUserId === selfUserId) {
        const selfStatus = createSelfStatus();
        relationshipStatusCache.set(relationshipKey, selfStatus);
        setStatus(selfStatus);
        return;
      }

      // 写操作之后必须拿到服务端真实状态，force 为 true 时跳过缓存
      if (!options?.force) {
        const cachedStatus = relationshipStatusCache.get(relationshipKey);
        if (cachedStatus) {
          setStatus(cachedStatus);
          return;
        }
      }

      try {
        setStatus((prev) => ({ ...prev, loading: true }));

        // 记录本次读取的版本号，写入成功后递增，让更早的在途请求作废
        const requestVersion = versionRef.current;

        // force 时不复用写操作之前发出的在途请求，否则会拿到旧结果
        let relationshipRequest = options?.force
          ? undefined
          : relationshipRequestCache.get(relationshipKey);
        if (!relationshipRequest) {
          relationshipRequest = friendsAPI
            .checkRelationship(targetUserId)
            .then((res: RelationshipResponse) => mapRelationshipResponse(res))
            .finally(() => {
              relationshipRequestCache.delete(relationshipKey);
            });
          relationshipRequestCache.set(relationshipKey, relationshipRequest);
        }

        const nextStatus = await relationshipRequest;

        if (!mountedRef.current) return;
        // 期间发生过写操作，这份结果已经过时，交给 force 刷新处理
        if (requestVersion !== versionRef.current) return;

        // 关系检查接口不返回屏蔽字段，沿用调用方已知的屏蔽状态
        const merged: FriendStatus = {
          ...nextStatus,
          isBlocked: nextStatus.isBlocked || (options?.knownBlocked ?? false),
        };
        relationshipStatusCache.set(relationshipKey, merged);
        setStatus(merged);
      } catch (err: unknown) {
        // 检查是否是"不能查看自己"的错误
        const errorMessage = getApiErrorMessage(err) || getErrorMessage(err);
        const isSelfError =
          errorMessage.includes('Cannot check relationship with yourself') ||
          errorMessage.includes('yourself') ||
          (getApiErrorStatus(err) === 422 && errorMessage.includes('relationship'));

        if (isSelfError) {
          const selfStatus = createSelfStatus();
          relationshipStatusCache.set(relationshipKey, selfStatus);
          if (mountedRef.current) {
            setStatus(selfStatus);
          }
          return; // 不显示错误toast，这是正常情况
        }

        // 其他错误正常处理
        console.error('Real API error:', {
          targetUserId,
          selfUserId,
          errorMessage,
          status: getApiErrorStatus(err),
        });

        if (mountedRef.current) {
          setStatus((prev) => ({ ...prev, loading: false }));
        }
        handleApiError(err);
      }
    },
    [targetUserId, selfUserId]
  );

  useEffect(() => {
    mountedRef.current = true;

    // 总是尝试请求，让后端来判断是否为自己
    refresh();

    return () => {
      mountedRef.current = false;
    };
  }, [targetUserId, selfUserId, refresh]);

  // 动态获取 isSelf 状态
  const currentIsSelf = status.isSelf;

  // 乐观更新辅助函数；返回是否真正写入成功，供调用方决定是否校准外部数据
  const withOptimisticUpdate = useCallback(
    (
      updater: (prev: FriendStatus) => FriendStatus,
      action: () => Promise<unknown>,
      okMsg?: string
    ): Promise<boolean> => {
      const prev = status;
      const optimistic = updater(prev);
      setStatus(optimistic);

      return action()
        .then(() => {
          if (okMsg) toast.success(okMsg);
          // 写操作成功后作废旧状态，强制向服务端要一次真实关系
          versionRef.current += 1;
          relationshipStatusCache.delete(`${selfUserId}:${targetUserId}`);
          return refresh({ force: true, knownBlocked: optimistic.isBlocked }).then(() => true);
        })
        .catch((err) => {
          setStatus(prev);
          handleApiError(err);
          return false;
        });
    },
    [status, refresh, selfUserId, targetUserId]
  );

  // 创建操作函数
  const add = useCallback((): Promise<boolean> => {
    if (currentIsSelf) return Promise.resolve(false);

    if (!isValidUserId(targetUserId)) {
      console.error('Cannot add friend - invalid targetUserId:', targetUserId);
      toast.error(t('profile.friendActions.toasts.invalidUser'));
      return Promise.resolve(false);
    }

    return withOptimisticUpdate(
      // 对方已经关注我时，回关即互相关注
      (s) => ({ ...s, isFriend: true, isMutual: s.isMutual || s.followsMe }),
      () => friendsAPI.addFriend(targetUserId),
      t('profile.friendActions.toasts.followed')
    );
  }, [targetUserId, currentIsSelf, withOptimisticUpdate, t]);

  const remove = useCallback((): Promise<boolean> => {
    if (currentIsSelf) return Promise.resolve(false);

    return withOptimisticUpdate(
      (s) => ({ ...s, isFriend: false, isMutual: false }),
      () => friendsAPI.removeFriend(targetUserId),
      t('profile.friendActions.toasts.unfollowed')
    );
  }, [targetUserId, currentIsSelf, withOptimisticUpdate, t]);

  const block = useCallback((): Promise<boolean> => {
    if (currentIsSelf) return Promise.resolve(false);

    return withOptimisticUpdate(
      (s) => ({ ...s, isBlocked: true, isFriend: false, isMutual: false }),
      () => friendsAPI.blockUser(targetUserId),
      t('profile.friendActions.toasts.blocked')
    );
  }, [targetUserId, currentIsSelf, withOptimisticUpdate, t]);

  const unblock = useCallback((): Promise<boolean> => {
    if (currentIsSelf) return Promise.resolve(false);

    return withOptimisticUpdate(
      (s) => ({ ...s, isBlocked: false }),
      () => friendsAPI.unblockUser(targetUserId),
      t('profile.friendActions.toasts.unblocked')
    );
  }, [targetUserId, currentIsSelf, withOptimisticUpdate, t]);

  return {
    status,
    isSelf: currentIsSelf,
    refresh,
    add,
    remove,
    block,
    unblock,
  };
}
