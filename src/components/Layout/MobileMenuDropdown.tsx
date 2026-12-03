import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  FiBell,
  FiCheck,
  FiLogOut,
  FiMenu,
  FiMessageCircle,
  FiSettings,
  FiX,
} from 'react-icons/fi';
import { ArrowLeft, Languages } from 'lucide-react';
import ThemeSelector from '../UI/ThemeSelector';
import { useMessageCenter } from '../../contexts/useMessageCenter';
import { LANGUAGES, buildLanguagePath, resolveLanguage } from '../../i18n/languages';
import type { AppLanguages } from '../../i18n/resources';
import type { NavItem } from '../../types';
import { cn } from '../../utils/cn';

/**
 * 手机端汉堡菜单。
 */

// 菜单里的一行未读入口
const MobileActivityRow = memo<{
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  count: number;
  onClick: () => void;
}>(({ icon: Icon, label, count, onClick }) => {
  const unread = count > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      title={unread ? `${label} · ${count}` : label}
      className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-fg-muted transition-all duration-200 hover:bg-surface-2 hover:text-fg"
    >
      <span className="flex items-center">
        <Icon size={16} className={cn('mr-3', unread && 'text-accent')} />
        <span>{label}</span>
      </span>
      <span
        className={cn(
          'min-w-[1.25rem] text-right text-xs font-semibold tabular-nums',
          unread ? 'text-accent' : 'text-fg-subtle opacity-50'
        )}
      >
        {count > 99 ? '99+' : count}
      </span>
    </button>
  );
});

MobileActivityRow.displayName = 'MobileActivityRow';

const LanguageMenuSection = memo<{
  i18n: typeof import('i18next').default;
  t: ReturnType<typeof import('react-i18next').useTranslation>['t'];
}>(({ i18n, t }) => {
  const [showLanguages, setShowLanguages] = useState(false);
  const location = useLocation();

  const currentLanguage = resolveLanguage(i18n.resolvedLanguage ?? i18n.language);

  const handleLanguageSelect = (languageCode: AppLanguages) => {
    setShowLanguages(false);
    localStorage.setItem('app-language', languageCode);
    document.cookie = `app-language=${languageCode}; Path=/; Max-Age=31536000; SameSite=Lax`;

    window.location.assign(
      buildLanguagePath(languageCode, location.pathname, location.search, location.hash)
    );
  };

  if (!showLanguages) {
    return (
      <button
        onClick={() => setShowLanguages(true)}
        className="w-full flex items-center px-4 py-3 text-sm font-medium text-fg-muted hover:bg-surface-2 hover:text-fg transition-all duration-200"
      >
        <Languages size={16} className="mr-3" />
        <span>
          {t('common.language.label')}: {currentLanguage.nativeName}
        </span>
      </button>
    );
  }

  return (
    <div className="px-2 py-1">
      <button
        onClick={() => setShowLanguages(false)}
        className="w-full flex items-center px-2 py-2 text-xs font-medium text-fg-subtle hover:text-fg transition-all duration-200"
      >
        <ArrowLeft className="w-3 h-3 mr-1" /> {t('common.back')}
      </button>
      <div className="mt-1">
        {LANGUAGES.map((lang) => {
          const isActive = lang.code === currentLanguage.code;
          return (
            <button
              key={lang.code}
              onClick={() => handleLanguageSelect(lang.code)}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm rounded-lg transition-all duration-200 ${
                isActive
                  ? 'bg-accent-soft text-accent'
                  : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
              }`}
            >
              <div className="flex items-center space-x-3">
                <span className="font-mono font-medium">{lang.code.toUpperCase()}</span>
                <span>{lang.nativeName}</span>
              </div>
              {isActive && <FiCheck size={16} />}
            </button>
          );
        })}
      </div>
    </div>
  );
});

LanguageMenuSection.displayName = 'LanguageMenuSection';

// 手机端菜单下拉组件
const MobileMenuDropdown = memo<{
  items: NavItem[];
  isAuthenticated: boolean;
  unreadCount: {
    total: number;
    team_requests: number;
    private_messages: number;
    friend_requests: number;
  };
  onLogout: () => void;
}>(({ items, isAuthenticated, unreadCount, onLogout }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const { openMessageCenter } = useMessageCenter();
  // 聊天 = 私信与团队频道；其余都算通知，两者相加等于原来的 total
  const chatCount = unreadCount.private_messages;
  const notificationCount = Math.max(unreadCount.total - unreadCount.private_messages, 0);

  // 关闭下拉菜单
  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  // 切换下拉菜单
  const handleToggle = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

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

  // 路由变化时关闭菜单
  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* 菜单按钮 */}
      <motion.button
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        onClick={handleToggle}
        className={`p-2.5 rounded-md transition-all duration-200 ${
          isOpen ? 'bg-accent-soft text-accent' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
        }`}
        aria-label="Toggle menu"
      >
        <motion.div animate={{ rotate: isOpen ? 90 : 0 }} transition={{ duration: 0.2 }}>
          {isOpen ? <FiX size={18} /> : <FiMenu size={18} />}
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
            className="absolute right-0 mt-6 w-48 backdrop-blur-xl rounded-lg shadow-xl py-2 z-nav overflow-hidden"
            style={{
              background: 'var(--float-panel-bg)',
              border: '1px solid var(--border-color)',
              boxShadow:
                '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04), 0 0 0 1px rgba(0, 0, 0, 0.05)',
            }}
          >
            {/* 菜单项 */}
            <div className="py-1">
              {/* 主要导航项 */}
              {items.map((item) => {
                const IconComponent = item.icon;
                const isActive =
                  item.path === '/'
                    ? location.pathname === item.path
                    : location.pathname === item.path ||
                      location.pathname.startsWith(`${item.path}/`);

                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={handleClose}
                    className={`flex items-center px-4 py-3 text-sm font-medium transition-all duration-200 ${
                      isActive
                        ? 'bg-accent-soft text-accent'
                        : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
                    }`}
                  >
                    {IconComponent && <IconComponent size={16} className="mr-3" />}
                    <span>{item.title}</span>
                  </Link>
                );
              })}

              {/* 设置按钮 - 仅在已登录时显示 */}
              {isAuthenticated && (
                <>
                  <div className="border-t border-line my-1" />
                  <Link
                    to="/settings"
                    onClick={handleClose}
                    className={`flex items-center px-4 py-3 text-sm font-medium transition-all duration-200 ${
                      location.pathname === '/settings'
                        ? 'bg-accent-soft text-accent'
                        : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
                    }`}
                  >
                    <FiSettings size={16} className="mr-3" />
                    <span>{t('nav.settings')}</span>
                  </Link>
                </>
              )}

              {/* 功能选项 */}
              <div className="border-t border-line my-1" />

              {/* 聊天 / 通知 - 仅已登录时显示；两行各自带未读，语义与桌面合体按钮一致 */}
              {isAuthenticated && (
                <>
                  <MobileActivityRow
                    icon={FiMessageCircle}
                    label={t('nav.chat')}
                    count={chatCount}
                    onClick={() => {
                      handleClose();
                      openMessageCenter('channels');
                    }}
                  />
                  <MobileActivityRow
                    icon={FiBell}
                    label={t('nav.notifications')}
                    count={notificationCount}
                    onClick={() => {
                      handleClose();
                      openMessageCenter('notifications');
                    }}
                  />
                </>
              )}

              {/* 主题选择 */}
              <ThemeSelector variant="menu" />

              {/* 语言选择 */}
              <LanguageMenuSection i18n={i18n} t={t} />

              {/* 登出按钮 - 仅已登录时显示 */}
              {isAuthenticated && (
                <>
                  <div className="border-t border-line my-1" />
                  <button
                    onClick={() => {
                      onLogout();
                      handleClose();
                    }}
                    className="w-full flex items-center px-4 py-3 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all duration-200"
                  >
                    <FiLogOut size={16} className="mr-3" />
                    <span>{t('nav.logout')}</span>
                  </button>
                </>
              )}
            </div>

            {/* 装饰性渐变 */}
            <div className="absolute inset-0 rounded-lg bg-accent-soft pointer-events-none" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

MobileMenuDropdown.displayName = 'MobileMenuDropdown';

export default MobileMenuDropdown;
