import { DEFAULT_LANGUAGE } from './config';
import type { AppLanguages } from './resources';

export interface LanguageConfig {
  code: AppLanguages;
  /** 英文名，用于无障碍名称 */
  name: string;
  /** 母语名，用于界面展示 */
  nativeName: string;
  /** /image/flag 下的文件名 */
  flag: string;
}

/**
 * 语言清单的唯一来源。顺序即展示顺序。
 */
export const LANGUAGES: readonly LanguageConfig[] = [
  { code: 'zh', name: 'Chinese', nativeName: '简体中文', flag: 'cn' },
  { code: 'en', name: 'English', nativeName: 'English', flag: 'us' },
];

/** 由 i18n 的当前语言解析出展示配置；无法识别时回落到站点默认语言。 */
export const resolveLanguage = (code?: string): LanguageConfig =>
  LANGUAGES.find((language) => language.code === code) ??
  LANGUAGES.find((language) => language.code === DEFAULT_LANGUAGE) ??
  LANGUAGES[0];

/** 切换语言后跳转，保留当前路径、查询串与 hash。 */
export const buildLanguagePath = (
  code: AppLanguages,
  pathname: string,
  search = '',
  hash = ''
): string => `/${code}${pathname === '/' ? '' : pathname}${search}${hash}`;
