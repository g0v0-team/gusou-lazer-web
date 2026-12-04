import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { preferencesAPI } from '../utils/api';
import { hexToHue, normalizeHexColor } from '../utils/oklch';

interface ProfileColorContextType {
  profileColor: string;
  // 已落库的颜色：只在加载完成或保存成功后变化，不会被拖动预览改动
  savedProfileColor: string;
  setProfileColor: (color: string) => Promise<void>;
  // 设置临时颜色（仅应用于前端，不持久化到服务器）
  setProfileColorLocal: (color: string) => void;
  // 重置为已保存的颜色（从服务器加载或最近一次成功保存的值）
  resetProfileColor: () => void;
  isLoading: boolean;
}

const ProfileColorContext = createContext<ProfileColorContextType | undefined>(undefined);

interface ProfileColorProviderProps {
  children: ReactNode;
}

export const DEFAULT_PROFILE_COLOR = '#5CA9E5'; // 默认的 osu-blue 颜色
const LOCAL_STORAGE_KEY = 'user_profile_color'; // 本地存储的键名

/**
 * ProfileColorProvider - 全局管理个人颜色设置
 * 通过CSS变量动态应用个人颜色到整个应用
 *
 * 颜色优先级：
 * 1. 服务端返回的颜色（最高优先级）
 * 2. 本地存储的用户设置颜色
 * 3. 默认颜色
 */
const getLocalProfileColor = (): string => {
  if (typeof window === 'undefined') return DEFAULT_PROFILE_COLOR;

  try {
    return normalizeHexColor(window.localStorage.getItem(LOCAL_STORAGE_KEY), DEFAULT_PROFILE_COLOR);
  } catch {
    return DEFAULT_PROFILE_COLOR;
  }
};

export const ProfileColorProvider: React.FC<ProfileColorProviderProps> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [profileColor, setProfileColorState] = useState<string>(DEFAULT_PROFILE_COLOR);
  // 保留从服务器加载或成功保存的颜色，用于重置
  const [savedProfileColor, setSavedProfileColor] = useState<string>(DEFAULT_PROFILE_COLOR);
  const [isLoading, setIsLoading] = useState(true);

  // 加载用户的个人颜色设置
  useEffect(() => {
    const loadProfileColor = async () => {
      if (!isAuthenticated) {
        // 未登录时使用本地存储的颜色或默认颜色
        const storedColor = getLocalProfileColor();
        setProfileColorState(storedColor);
        setSavedProfileColor(storedColor);
        applyColorToDOM(storedColor);
        setIsLoading(false);
        return;
      }

      // 先立即应用本地存储的颜色，避免延迟
      const storedColor = getLocalProfileColor();
      setProfileColorState(storedColor);
      setSavedProfileColor(storedColor);
      applyColorToDOM(storedColor);
      setIsLoading(false);

      try {
        // 后台从服务器获取用户设置的颜色
        const preferences = await preferencesAPI.getPreferences();
        const serverColor = normalizeHexColor(preferences.profile_colour, DEFAULT_PROFILE_COLOR);

        // 只有当服务端颜色和本地存储不一样时才更新
        if (serverColor !== storedColor) {
          setProfileColorState(serverColor);
          setSavedProfileColor(serverColor);
          window.localStorage.setItem(LOCAL_STORAGE_KEY, serverColor);
          applyColorToDOM(serverColor);
        }
      } catch (error) {
        console.error('Failed to load profile color:', error);
        // 失败时已经应用了本地存储的颜色，无需额外处理
      }
    };

    loadProfileColor();
  }, [isAuthenticated, user]);

  // 应用颜色到DOM的CSS变量
  //
  // 只写个人色令牌（--profile-color / --profile-hue）。
  // 绝不写 --osu-pink、--hue、--bg-accent-* —— 那些是品牌令牌：
  // 一旦被用户色覆写，全站按钮、选中态、焦点环就会随每个人的个人色改变，
  // 既无法保证对比度，也让"品牌色"这个概念不存在。
  // 个人色应当只出现在头像环、个人页 hero、图表等明确属于"这个人"的地方。
  const applyColorToDOM = (color: string) => {
    if (typeof document === 'undefined') return;

    const normalizedColor = normalizeHexColor(color, DEFAULT_PROFILE_COLOR);
    document.documentElement.style.setProperty('--profile-color', normalizedColor);

    // 色相按 OKLCH 计算，与颜色选择器的生成方式一致（见 utils/oklch.ts），
    // 否则同一个颜色在两处会得到两个不同的角度。
    const hue = hexToHue(normalizedColor);
    if (hue !== null) {
      document.documentElement.style.setProperty('--profile-hue', String(hue));
    }
  };

  // 设置个人颜色并保存到服务器和本地存储
  const setProfileColor = async (color: string) => {
    try {
      const normalizedColor = normalizeHexColor(color, DEFAULT_PROFILE_COLOR);

      setProfileColorState(normalizedColor);
      applyColorToDOM(normalizedColor);

      // 如果已登录，保存到服务器
      if (isAuthenticated) {
        await preferencesAPI.updatePreferences({ profile_colour: normalizedColor });
      }

      // 保存到本地存储
      window.localStorage.setItem(LOCAL_STORAGE_KEY, normalizedColor);

      // 成功后更新已保存颜色
      setSavedProfileColor(normalizedColor);
    } catch (error) {
      console.error('Failed to save profile color:', error);
      throw error;
    }
  };

  // 设置临时颜色（不持久化）
  const setProfileColorLocal = (color: string) => {
    const normalizedColor = normalizeHexColor(color, DEFAULT_PROFILE_COLOR);
    setProfileColorState(normalizedColor);
    applyColorToDOM(normalizedColor);
  };

  // 重置为已保存的颜色
  const resetProfileColor = () => {
    setProfileColorState(savedProfileColor);
    applyColorToDOM(savedProfileColor);
  };

  const value: ProfileColorContextType = {
    profileColor,
    savedProfileColor,
    setProfileColor,
    setProfileColorLocal,
    resetProfileColor,
    isLoading,
  };

  return <ProfileColorContext.Provider value={value}>{children}</ProfileColorContext.Provider>;
};

export const useProfileColor = (): ProfileColorContextType => {
  const context = useContext(ProfileColorContext);
  if (context === undefined) {
    throw new Error('useProfileColor must be used within a ProfileColorProvider');
  }
  return context;
};
