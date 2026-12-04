import React, { useCallback, useRef, useState, memo } from 'react';
import { FiChevronDown, FiChevronRight, FiLogOut, FiSettings, FiUser } from 'react-icons/fi';
import { ArrowLeft, Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Avatar from './Avatar';
import LanguageOptions from './LanguageOptions';
import { Popover, PopoverItem, PopoverSeparator } from '../primitives/Popover';
import type { AppLanguages } from '../../i18n/resources';
import { resolveLanguage } from '../../i18n/languages';
import type { User } from '../../types';

interface UserDropdownProps {
  user: User;
  onLogout: () => void;
}

/**
 * 用户菜单。语言改成「下钻」而不是右侧/下方的二级浮层：
 * 208px 宽的菜单里再浮一层，小屏上必然要翻方向，而且父级浮层被 portal 出去后
 * 子级点击会计入「点外部」。下钻只是换内容，宽度、位置、层级都不动。
 */
const UserDropdown: React.FC<UserDropdownProps> = memo(({ user, onLogout }) => {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const currentLanguage = resolveLanguage(i18n.resolvedLanguage ?? i18n.language);

  const closeAll = useCallback(() => {
    setIsOpen(false);
    setLanguageOpen(false);
  }, []);

  const handleToggle = useCallback(() => {
    setAnchor(triggerRef.current);
    setIsOpen((prev) => !prev);
    setLanguageOpen(false);
  }, []);

  const handleLogout = useCallback(() => {
    closeAll();
    onLogout();
  }, [closeAll, onLogout]);

  const handleLanguageSelect = useCallback(
    (languageCode: AppLanguages) => {
      void i18n.changeLanguage(languageCode);
      closeAll();
    },
    [closeAll, i18n]
  );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        className={`flex items-center gap-2 rounded-lg px-3 py-2.5 font-medium transition-colors ${
          isOpen
            ? 'bg-accent-soft text-accent'
            : 'text-fg-muted hover:bg-surface-2/50 hover:text-accent'
        }`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        <Avatar
          userId={user.id}
          username={user.username}
          avatarUrl={user.avatar_url}
          size="sm"
          editable={false}
        />

        <span className="hidden max-w-24 truncate font-medium sm:inline">{user.username}</span>

        <FiChevronDown
          size={14}
          className={`hidden transition-transform duration-200 sm:block ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      <Popover
        open={isOpen}
        anchor={anchor}
        onClose={closeAll}
        placement="bottom-end"
        width={208}
        role="menu"
        label={user.username}
      >
        {languageOpen ? (
          <>
            <PopoverItem
              role="menuitem"
              icon={<ArrowLeft className="h-3.5 w-3.5" />}
              className="text-xs text-fg-subtle"
              onClick={() => setLanguageOpen(false)}
            >
              {t('common.back')}
            </PopoverItem>
            <PopoverSeparator />
            <LanguageOptions
              current={currentLanguage.code}
              onSelect={handleLanguageSelect}
              role="menuitem"
            />
          </>
        ) : (
          <>
            <PopoverItem
              role="menuitem"
              to={`/users/${user.id}`}
              icon={<FiUser size={16} />}
              onClick={closeAll}
            >
              {t('nav.profile')}
            </PopoverItem>

            <PopoverItem
              role="menuitem"
              to="/settings"
              icon={<FiSettings size={16} />}
              onClick={closeAll}
            >
              {t('nav.settings')}
            </PopoverItem>

            <PopoverItem
              role="menuitem"
              icon={<Languages className="h-4 w-4" />}
              trailing={<FiChevronRight size={14} className="shrink-0" />}
              onClick={() => setLanguageOpen(true)}
            >
              {currentLanguage.nativeName}
            </PopoverItem>

            <PopoverSeparator />

            <PopoverItem
              role="menuitem"
              tone="danger"
              icon={<FiLogOut size={16} />}
              onClick={handleLogout}
            >
              {t('nav.logout')}
            </PopoverItem>
          </>
        )}
      </Popover>
    </div>
  );
});

UserDropdown.displayName = 'UserDropdown';

export default UserDropdown;
