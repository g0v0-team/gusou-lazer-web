import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import HueSlider from '../UI/HueSlider';
import Spinner from '../primitives/Spinner';
import { useProfileColor } from '../../contexts/ProfileColorContext';
import { hexToHue, hueToHex, normalizeHexColor } from '../../utils/oklch';

interface ProfileColorPickerProps {
  /** 当前已保存颜色（HEX），既是滑块初值也是重置目标 */
  value: string;
  /** 点「应用」时落库；抛错时组件保留预览态以便重试 */
  onApply: (color: string) => Promise<void>;
  /** popover：设置页里的按钮 + 浮层；inline：设计台里直接铺开 */
  variant?: 'popover' | 'inline';
  className?: string;
}

/**
 * 个人资料主题色选择器。
 *
 * 拖动只做本地预览（写 --profile-color，不发请求），落库必须点「应用」：
 * 按住滑块时 change 事件密度远高于任何防抖窗口，防抖跑不完一轮，
 * 中途仍会打出多次 PATCH，最终服务端值由乱序响应决定。
 *
 * 色相以 OKLCH 为准（见 utils/oklch.ts），与滑块轨道的 oklch(0.7 0.14 h) 渐变同一套定义，
 * 这样刷新后从 HEX 反解出来的角度才和当初拖到的位置一致。
 */
const ProfileColorPicker: React.FC<ProfileColorPickerProps> = ({
  value,
  onApply,
  variant = 'popover',
  className = '',
}) => {
  const { t } = useTranslation();
  const { setProfileColorLocal } = useProfileColor();

  const savedColor = normalizeHexColor(value);
  const [hue, setHue] = useState(() => hexToHue(savedColor) ?? 0);
  const [pending, setPending] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [open, setOpen] = useState(variant === 'inline');

  // 外部颜色变了（首屏加载完、或应用成功后父级回填）就把滑块对回去。
  // 用「渲染期同步 props」而不是 effect，避免先画一帧旧角度再跳。
  const [lastValue, setLastValue] = useState(savedColor);
  if (savedColor !== lastValue) {
    setLastValue(savedColor);
    setHue(hexToHue(savedColor) ?? 0);
    setPending(null);
  }

  const hasPending = pending !== null && pending !== savedColor;

  const handleHueChange = (newHue: number) => {
    setHue(newHue);
    const newColor = hueToHex(newHue);
    setPending(newColor);
    setProfileColorLocal(newColor);
  };

  const handleReset = () => {
    setPending(null);
    setHue(hexToHue(savedColor) ?? 0);
    setProfileColorLocal(savedColor);
  };

  const handleApply = async () => {
    if (!pending || isSaving) return;

    setIsSaving(true);
    try {
      await onApply(pending);
      setProfileColorLocal(pending);
    } catch {
      // 落库失败：保留预览，让用户能直接重试而不是重新拖一遍
    } finally {
      setIsSaving(false);
    }
  };

  const close = () => {
    setOpen(false);
    if (hasPending && !isSaving) handleReset();
  };

  const previewColor = pending ?? savedColor;

  const body = (
    <>
      <div className="flex items-center justify-between">
        <div className="text-sm font-bold text-gray-700 dark:text-gray-300">
          {t('settings.preferences.profile.colour')}
        </div>
        <div className="text-xs font-mono text-gray-500 dark:text-gray-400">{hue}°</div>
      </div>

      <HueSlider hue={hue} onChange={handleHueChange} />

      <div className="flex items-center gap-3">
        <div
          className="w-12 h-12 rounded-lg border-2 shadow-sm"
          style={{
            backgroundColor: previewColor,
            borderColor: previewColor,
            transition: 'background-color 0.1s ease, border-color 0.1s ease',
          }}
        />
        <div className="flex flex-col gap-1">
          <span className="text-sm font-mono text-gray-700 dark:text-gray-300">
            {previewColor}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {hasPending
              ? t('settings.preferences.profile.colourUnsaved')
              : t('settings.preferences.profile.colourSaved')}
          </span>
        </div>
      </div>

      {/* 保存 / 放弃：拖动期间不发请求，只在这里落库 */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleReset}
          disabled={!hasPending || isSaving}
          className="flex-1 px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {t('settings.preferences.profile.colourReset')}
        </button>
        <button
          type="button"
          onClick={handleApply}
          disabled={!hasPending || isSaving}
          className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded-lg bg-osu-pink hover:bg-osu-pink-dark text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isSaving && <Spinner size="sm" />}
          {t('settings.preferences.profile.colourApply')}
        </button>
      </div>
    </>
  );

  if (variant === 'inline') {
    return <div className={`space-y-4 ${className}`}>{body}</div>;
  }

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        className="h-10 px-4 rounded-lg border border-gray-300 dark:border-gray-600 cursor-pointer flex items-center gap-3 bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"
      >
        <div
          className="w-6 h-6 rounded border border-gray-300 dark:border-gray-500"
          style={{ backgroundColor: savedColor }}
        />
        <span className="text-sm font-mono text-gray-700 dark:text-gray-300">{savedColor}</span>
      </button>

      {open && (
        <div className="absolute z-10 mt-2 p-5 bg-card rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 min-w-[320px]">
          <div className="fixed inset-0" onClick={close} />
          <div className="relative space-y-4">{body}</div>
        </div>
      )}
    </div>
  );
};

export default ProfileColorPicker;
