import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiBell,
  FiLogOut,
  FiMenu,
  FiMessageCircle,
  FiSettings,
  FiX,
} from 'react-icons/fi';
import { ArrowLeft, Languages } from 'lucide-react';
import ThemeSelector from '../UI/ThemeSelector';
import LanguageOptions from '../UI/LanguageOptions';
import { Popover, PopoverItem, PopoverSeparator } from '../primitives/Popover';
import { useMessageCenter } from '../../contexts/useMessageCenter';
import { buildLanguagePath, resolveLanguage } from '../../i18n/languages';
import type { AppLanguages } from '../../i18n/resources';
import type { NavItem } from '../../types';
import { cn } from '../../utils/cn';

/**
 * 手机端汉堡菜单。
 * 与桌面下拉共用同一套浮层基元，条目高度取 44px 以满足触摸目标。
 */

const MENU_ITEM_CLASS = 'min-h-11';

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
      className={cn(
        'flex min-h-11 w-full items-center justify-between px-3 py-2 text-sm font-medium transition-colors',
        unread ? 'text-fg' : 'text-fg-muted',
        'hover:bg-surface-2/70 hover:text-fg'
      )}
    >
      <span className="flex items-center gap-3">
        <Icon size={16} className={cn(unread && 'text-accent')} />
        <span>{label}</span>
      </span>
      <span
        className={cn(
          'min-w-5 text-right text-xs font-semibold tabular-nums',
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
      <PopoverItem
        role="none"
        icon={<Languages size={16} />}
        className={MENU_ITEM_CLASS}
        onClick={() => setShowLanguages(true)}
      >
        {t('common.language.label')}：{currentLanguage.nativeName}
      </PopoverItem>
    );
  }

  return (
    <div className="px-1">
      <PopoverItem
        role="none"
        icon={<ArrowLeft className="h-3.5 w-3.5" />}
        className="min-h-9 text-xs text-fg-subtle"
        onClick={() => setShowLanguages(false)}
      >
        {t('common.back')}
      </PopoverItem>
      <LanguageOptions
        current={currentLanguage.code}
        onSelect={handleLanguageSelect}
        role="none"
      />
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
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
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
    setAnchor(triggerRef.current);
    setIsOpen((prev) => !prev);
  }, []);

  // 路由变化时关闭菜单
  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        className={`rounded-md p-2.5 transition-colors ${
          isOpen
            ? 'bg-accent-soft text-accent'
            : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
        }`}
        aria-label={t('common.toggleMenu')}
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        {isOpen ? <FiX size={18} /> : <FiMenu size={18} />}
      </button>

      <Popover
        open={isOpen}
        anchor={anchor}
        onClose={handleClose}
        placement="bottom-end"
        gap={10}
        width={208}
        role="menu"
      >
        {items.map((item) => {
          const IconComponent = item.icon;
          const isActive =
            item.path === '/'
              ? location.pathname === item.path
              : location.pathname === item.path ||
                location.pathname.startsWith(`${item.path}/`);

          return (
            <PopoverItem
              key={item.path}
              role="menuitem"
              to={item.path}
              selected={isActive}
              hideCheck
              icon={IconComponent ? <IconComponent size={16} /> : undefined}
              className={MENU_ITEM_CLASS}
              onClick={handleClose}
            >
              {item.title}
            </PopoverItem>
          );
        })}

        {isAuthenticated && (
          <>
            <PopoverSeparator />
            <PopoverItem
              role="menuitem"
              to="/settings"
              selected={location.pathname === '/settings'}
              hideCheck
              icon={<FiSettings size={16} />}
              className={MENU_ITEM_CLASS}
              onClick={handleClose}
            >
              {t('nav.settings')}
            </PopoverItem>
          </>
        )}

        <PopoverSeparator />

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

        <ThemeSelector variant="menu" />
        <LanguageMenuSection i18n={i18n} t={t} />

        {isAuthenticated && (
          <>
            <PopoverSeparator />
            <PopoverItem
              role="menuitem"
              tone="danger"
              icon={<FiLogOut size={16} />}
              className={MENU_ITEM_CLASS}
              onClick={() => {
                onLogout();
                handleClose();
              }}
            >
              {t('nav.logout')}
            </PopoverItem>
          </>
        )}
      </Popover>
    </div>
  );
});

MobileMenuDropdown.displayName = 'MobileMenuDropdown';

export default MobileMenuDropdown;
