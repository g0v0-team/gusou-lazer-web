import React, { useCallback, useMemo, useRef, useState, memo } from 'react';
import { useTranslation } from 'react-i18next';
import { FiSun, FiMoon, FiMonitor } from 'react-icons/fi';
import { ArrowLeft } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import type { Theme } from '../../types';
import { Popover, PopoverItem } from '../primitives/Popover';

interface ThemeOption {
  value: Theme;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const THEME_OPTIONS: ThemeOption[] = [
  { value: 'light', icon: FiSun },
  { value: 'dark', icon: FiMoon },
  { value: 'system', icon: FiMonitor },
];

interface ThemeSelectorProps {
  className?: string;
  /** menu 变体：在手机端折叠菜单里就地展开，不 Floating */
  variant?: 'dropdown' | 'menu';
}

const ThemeSelector: React.FC<ThemeSelectorProps> = memo(
  ({ className = '', variant = 'dropdown' }) => {
    const { t } = useTranslation();
    const { theme, setTheme, isDark } = useTheme();
    const [isOpen, setIsOpen] = useState(false);
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);

    // system 跟随实际明暗，图标随当前观感走，而不是固定显示器图标
    const CurrentIcon = useMemo(() => {
      if (theme === 'system') return isDark ? FiMoon : FiSun;
      return theme === 'light' ? FiSun : FiMoon;
    }, [isDark, theme]);

    const handleToggle = useCallback(() => {
      setAnchor(triggerRef.current);
      setIsOpen((prev) => !prev);
    }, []);

    const handleThemeSelect = useCallback(
      (newTheme: Theme) => {
        setTheme(newTheme);
        setIsOpen(false);
      },
      [setTheme]
    );

    if (variant === 'menu') {
      if (!isOpen) {
        return (
          <button
            type="button"
            onClick={handleToggle}
            className={`flex min-h-11 w-full items-center gap-3 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-2/70 hover:text-fg ${className}`}
            aria-expanded={isOpen}
          >
            <CurrentIcon size={16} />
            <span>
              {t('common.theme.label')}: {t(`common.theme.${theme}`)}
            </span>
          </button>
        );
      }

      return (
        <div className={`px-1 ${className}`}>
          <PopoverItem
            role="none"
            icon={<ArrowLeft className="h-3.5 w-3.5" />}
            className="min-h-9 text-xs text-fg-subtle"
            onClick={handleToggle}
          >
            {t('common.back')}
          </PopoverItem>
          {THEME_OPTIONS.map((option) => {
            const IconComponent = option.icon;
            return (
              <PopoverItem
                key={option.value}
                role="none"
                selected={option.value === theme}
                hideCheck
                icon={<IconComponent size={16} />}
                className="min-h-11"
                onClick={() => handleThemeSelect(option.value)}
              >
                {t(`common.theme.${option.value}`)}
              </PopoverItem>
            );
          })}
        </div>
      );
    }

    return (
      <div className={`relative ${className}`}>
        <button
          ref={triggerRef}
          type="button"
          onClick={handleToggle}
          className={`rounded-lg p-2 transition-colors md:p-2.5 ${
            isOpen
              ? 'bg-accent-soft text-accent'
              : 'text-fg-muted hover:bg-surface-2/50 hover:text-accent'
          }`}
          aria-label={t(`common.theme.${theme}`)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
        >
          <CurrentIcon size={18} />
        </button>

        <Popover
          open={isOpen}
          anchor={anchor}
          onClose={() => setIsOpen(false)}
          placement="bottom-end"
          gap={10}
          role="listbox"
          label={t('common.theme.label')}
        >
          {THEME_OPTIONS.map((option) => {
            const IconComponent = option.icon;
            return (
              <PopoverItem
                key={option.value}
                selected={option.value === theme}
                icon={<IconComponent size={16} />}
                onClick={() => handleThemeSelect(option.value)}
                className="whitespace-nowrap"
              >
                {t(`common.theme.${option.value}`)}
              </PopoverItem>
            );
          })}
        </Popover>
      </div>
    );
  }
);

ThemeSelector.displayName = 'ThemeSelector';

export default ThemeSelector;
