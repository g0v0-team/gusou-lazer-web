import type { AppLanguages } from '../../i18n/resources';
import { LANGUAGES } from '../../i18n/languages';
import { PopoverItem } from '../primitives/Popover';

interface LanguageOptionsProps {
  current: AppLanguages;
  onSelect: (code: AppLanguages) => void;
  /** 与所在容器的角色对齐：listbox 用 option，菜单里用 menuitem */
  role?: 'option' | 'menuitem' | 'none';
}

/**
 * 语言选择通用组件。
 */
export default function LanguageOptions({
  current,
  onSelect,
  role = 'option',
}: LanguageOptionsProps) {
  return (
    <>
      {LANGUAGES.map((language) => (
        <PopoverItem
          key={language.code}
          role={role}
          selected={language.code === current}
          icon={
            <span className="w-7 shrink-0 font-mono text-xs font-semibold">
              {language.code.toUpperCase()}
            </span>
          }
          onClick={() => onSelect(language.code)}
        >
          {language.nativeName}
        </PopoverItem>
      ))}
    </>
  );
}
