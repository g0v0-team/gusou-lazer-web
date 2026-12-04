import React, { useCallback, useRef, useState, memo } from 'react';
import { useTranslation } from 'react-i18next';
import { FiChevronDown } from 'react-icons/fi';
import { useLocation } from 'react-router-dom';
import { Languages } from 'lucide-react';
import type { AppLanguages } from '../../i18n/resources';
import { buildLanguagePath, resolveLanguage } from '../../i18n/languages';
import { Popover } from '../primitives/Popover';
import LanguageOptions from './LanguageOptions';

interface LanguageSelectorProps {
  variant?: 'desktop' | 'mobile';
  className?: string;
}

const LanguageSelector: React.FC<LanguageSelectorProps> = memo(
  ({ variant = 'desktop', className = '' }) => {
    const { i18n, t } = useTranslation();
    const location = useLocation();
    const [isOpen, setIsOpen] = useState(false);
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);

    // 获取当前语言配置
    const currentLanguage = resolveLanguage(i18n.resolvedLanguage ?? i18n.language);

    // 切换下拉菜单
    const handleToggle = useCallback(() => {
      setAnchor(triggerRef.current);
      setIsOpen((prev) => !prev);
    }, []);

    // 选择语言
    const handleLanguageSelect = useCallback(
      (languageCode: AppLanguages) => {
        setIsOpen(false);
        localStorage.setItem('app-language', languageCode);
        document.cookie = `app-language=${languageCode}; Path=/; Max-Age=31536000; SameSite=Lax`;

        window.location.assign(
          buildLanguagePath(languageCode, location.pathname, location.search, location.hash)
        );
      },
      [location.hash, location.pathname, location.search]
    );

    const isMobile = variant === 'mobile';

    return (
      <div className={`relative ${className}`}>
        <button
          ref={triggerRef}
          type="button"
          onClick={handleToggle}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 font-medium transition-colors ${
            isMobile ? 'text-xs' : 'text-sm'
          } ${
            isOpen
              ? 'bg-accent-soft text-accent'
              : 'text-fg-muted hover:bg-surface-2/50 hover:text-accent'
          }`}
          aria-label={t('common.language.label')}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
        >
          <Languages className="h-4 w-4" />
          <span className="whitespace-nowrap">
            {isMobile ? currentLanguage.code.toUpperCase() : currentLanguage.nativeName}
          </span>
          <FiChevronDown
            size={isMobile ? 12 : 14}
            className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>

        <Popover
          open={isOpen}
          anchor={anchor}
          onClose={() => setIsOpen(false)}
          placement="bottom-end"
          width={isMobile ? 160 : 192}
          role="listbox"
          label={t('common.language.label')}
        >
          <LanguageOptions
            current={currentLanguage.code}
            onSelect={handleLanguageSelect}
            role="option"
          />
        </Popover>
      </div>
    );
  }
);

LanguageSelector.displayName = 'LanguageSelector';

export default LanguageSelector;
