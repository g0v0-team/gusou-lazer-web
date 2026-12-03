import React, { useState, useRef, useEffect, useCallback, memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { FiChevronDown, FiCheck } from 'react-icons/fi';
import { useLocation } from 'react-router-dom';
import type { AppLanguages } from '../../i18n/resources';
import { LANGUAGES, buildLanguagePath, resolveLanguage } from '../../i18n/languages';
import { Languages } from 'lucide-react';

interface LanguageSelectorProps {
  variant?: 'desktop' | 'mobile';
  className?: string;
}

const LanguageSelector: React.FC<LanguageSelectorProps> = memo(
  ({ variant = 'desktop', className = '' }) => {
    const { i18n, t } = useTranslation();
    const location = useLocation();
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // 获取当前语言配置
    const currentLanguage = resolveLanguage(i18n.resolvedLanguage ?? i18n.language);

    // 切换下拉菜单
    const handleToggle = useCallback(() => {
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

    // 点击外部关闭
    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
          setIsOpen(false);
        }
      };

      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }, []);

    // 键盘导航支持
    const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }, []);

    const isMobile = variant === 'mobile';

    return (
      <div className={`relative ${className}`} ref={dropdownRef} onKeyDown={handleKeyDown}>
        {/* 语言选择按钮 */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleToggle}
          className={`
          flex items-center space-x-2 rounded-lg transition-all duration-200 group
          ${isMobile ? 'px-3 py-2 text-xs font-medium' : 'px-3 py-2 text-sm font-medium'}
          ${
            isOpen
              ? 'text-accent bg-accent-soft'
              : 'text-fg-muted hover:text-accent hover:bg-surface-2/50'
          }
        `}
          aria-label={t('common.language.label')}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
        >
          <div className="flex items-center space-x-1.5">
            <Languages className="h-4 w-4" />

            {/* 语言名称 */}
            <span className="whitespace-nowrap">
              {isMobile ? currentLanguage.code.toUpperCase() : currentLanguage.nativeName}
            </span>
          </div>

          {/* 下拉箭头 */}
          <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
            <FiChevronDown size={isMobile ? 12 : 14} />
          </motion.div>
        </motion.button>

        {/* 下拉菜单 */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{
                opacity: 0,
                scale: 0.95,
                y: -10,
              }}
              animate={{
                opacity: 1,
                scale: 1,
                y: 0,
              }}
              exit={{
                opacity: 0,
                scale: 0.95,
                y: -10,
              }}
              transition={{
                duration: 0.15,
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`
              absolute right-0 mt-2 bg-elevated backdrop-blur-xl 
              rounded-lg shadow-xl border border-line 
              py-2 z-pop overflow-hidden
              ${isMobile ? 'w-40' : 'w-48'}
            `}
              style={{
                boxShadow:
                  '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04), 0 0 0 1px rgba(0, 0, 0, 0.05)',
              }}
              role="listbox"
              aria-label={t('common.language.label')}
            >
              {/* 语言选项 */}
              <div className="py-1">
                {LANGUAGES.map((language) => {
                  const isSelected = language.code === currentLanguage.code;

                  return (
                    <button
                      key={language.code}
                      onClick={() => handleLanguageSelect(language.code)}
                      className={`
                      w-full flex items-center justify-between px-4 py-3 text-sm font-medium 
                      transition-all duration-200 group
                      ${
                        isSelected
                          ? 'text-accent bg-accent-soft'
                          : 'text-fg hover:bg-surface-2/50 hover:text-accent'
                      }
                    `}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <div className="flex items-center space-x-3">
                        {/* 只使用语言代码，避免旗子比例造成的对齐问题 */}
                        <span className="font-mono font-medium">{language.code.toUpperCase()}</span>
                        <div className="flex flex-col items-start">
                          <span className="font-medium">{language.nativeName}</span>
                        </div>
                      </div>

                      {/* 选中指示器 */}
                      {isSelected && (
                        <div className="text-accent">
                          <FiCheck size={16} />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 装饰性渐变 */}
              <div className="absolute inset-0 rounded-lg bg-accent-soft pointer-events-none" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }
);

LanguageSelector.displayName = 'LanguageSelector';

export default LanguageSelector;
