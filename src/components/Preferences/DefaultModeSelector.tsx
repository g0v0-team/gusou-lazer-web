import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { FiCheck } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Puzzle } from 'lucide-react';
import { preferencesAPI } from '@/utils/api';
import type { GameMode } from '@/types';
import { useGameModes } from '@/hooks/useGameModes';
import { getModeIconClass } from '@/utils/modeIcon';
import Spinner from '../primitives/Spinner';

const DefaultModeSelector: React.FC = () => {
  const { t } = useTranslation();
  const { modes: availableModes } = useGameModes();
  const [currentMode, setCurrentMode] = useState<GameMode | null>(null);
  const [selectedMode, setSelectedMode] = useState<GameMode | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // 获取当前用户偏好设置
  const fetchUserPreferences = async () => {
    try {
      setIsLoading(true);
      const response = await preferencesAPI.getPreferences();
      const defaultMode = (response.playmode as GameMode) || 'osu';

      setCurrentMode(defaultMode);
      setSelectedMode(defaultMode);
    } catch (error) {
      console.error('获取用户偏好设置失败:', error);
      // 如果获取失败，设置默认值
      setCurrentMode('osu');
      setSelectedMode('osu');
    } finally {
      setIsLoading(false);
    }
  };

  // 保存默认游戏模式
  const handleSaveMode = async () => {
    if (!selectedMode || selectedMode === currentMode) {
      setIsEditing(false);
      return;
    }

    try {
      setIsSaving(true);
      await preferencesAPI.updatePreferences({ playmode: selectedMode });
      setCurrentMode(selectedMode);
      setIsEditing(false);
      toast.success(t('settings.preferences.defaultMode.success'));
    } catch (error) {
      console.error('保存默认游戏模式失败:', error);
      toast.error(t('settings.preferences.defaultMode.error'));
      // 恢复到当前模式
      setSelectedMode(currentMode);
    } finally {
      setIsSaving(false);
    }
  };

  // 取消编辑
  const handleCancelEdit = () => {
    setSelectedMode(currentMode);
    setIsEditing(false);
  };

  // 开始编辑
  const handleStartEdit = () => {
    setIsEditing(true);
  };

  // 获取模式显示名称
  const getModeName = (mode: GameMode) => {
    const modeInfo = availableModes.find((item) => item.name === mode);
    return t(`settings.preferences.defaultMode.modes.${mode}`, {
      defaultValue: modeInfo?.readable || mode,
    });
  };

  const currentModeIconClass = currentMode ? getModeIconClass(currentMode) : null;

  // 初始化时获取用户偏好设置
  useEffect(() => {
    fetchUserPreferences();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Spinner size="md" className="text-profile-color" />
        <span className="ml-3 text-gray-500 dark:text-gray-400">{t('common.loading', '加载中...')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 当前默认模式显示 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {t('settings.preferences.defaultMode.current')}
        </label>
        {!isEditing ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-profile-color/10 text-profile-color rounded-lg flex items-center justify-center">
                {currentModeIconClass ? (
                  <i className={`${currentModeIconClass} text-lg`}></i>
                ) : (
                  <Puzzle className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <span className="text-lg font-medium text-gray-900 dark:text-white">
                {getModeName(currentMode ?? 'osu')}
              </span>
            </div>
            <button onClick={handleStartEdit} className="btn-secondary px-4! py-2! text-sm">
              {t('settings.preferences.defaultMode.change')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* 游戏模式选择网格 */}
            <div
              className={`grid gap-3 ${
                availableModes.length <= 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
              }`}
            >
              {availableModes.map((modeInfo) => {
                const iconClass = getModeIconClass(modeInfo.name);
                return (
                  <motion.button
                    key={modeInfo.name}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setSelectedMode(modeInfo.name)}
                    className={`relative p-4 rounded-lg border-2 transition-all ${
                      selectedMode === modeInfo.name
                        ? 'border-profile-color bg-profile-color/10 text-profile-color'
                        : 'border-gray-200 dark:border-gray-700 bg-card text-gray-700 dark:text-gray-300 hover:border-profile-color/50'
                    }`}
                  >
                    <div className="flex flex-col items-center gap-2">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                          selectedMode === modeInfo.name
                            ? 'bg-profile-color text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                        }`}
                      >
                        {iconClass ? (
                          <i className={`${iconClass} text-base`}></i>
                        ) : (
                          <Puzzle className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <span className="text-sm font-medium text-center">{getModeName(modeInfo.name)}</span>
                    </div>
                    {selectedMode === modeInfo.name && (
                      <div className="absolute top-2 right-2">
                        <FiCheck className="w-4 h-4 text-profile-color" />
                      </div>
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* 操作按钮 */}
            <div className="flex gap-3">
              <button
                onClick={handleSaveMode}
                disabled={isSaving || selectedMode === currentMode}
                className="flex items-center gap-2 btn-primary px-4! py-2! text-sm! inline-flex! disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FiCheck className="w-4 h-4" />
                {isSaving ? t('settings.preferences.defaultMode.saving') : t('settings.preferences.defaultMode.save')}
              </button>
              <button
                onClick={handleCancelEdit}
                disabled={isSaving}
                className="flex items-center gap-2 btn-secondary px-4! py-2! text-sm! inline-flex! disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t('settings.username.cancel')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 描述信息 */}
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
        <p className="text-sm text-blue-700 dark:text-blue-300">{t('settings.preferences.defaultMode.description')}</p>
        {availableModes.length > 0 && (
          <p className="text-xs text-blue-600 dark:text-blue-400 mt-2">
            {t('settings.preferences.defaultMode.availableModes', { count: availableModes.length })}
          </p>
        )}
      </div>
    </div>
  );
};

export default DefaultModeSelector;
