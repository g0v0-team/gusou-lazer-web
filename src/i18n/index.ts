import { createInstance } from 'i18next';
import type { i18n as I18nInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from './config';
import { resources } from './resources';
import type { AppLanguages } from './resources';
import { registerI18nInstance } from '@/utils/i18n';

const serverI18nCache = new Map<AppLanguages, I18nInstance>();

const buildI18nInstance = (language: AppLanguages): I18nInstance => {
  const instance = createInstance();

  void instance.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...SUPPORTED_LANGUAGES],
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    initAsync: false,
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });

  return instance;
};

export const createAppI18n = (language: AppLanguages): I18nInstance => {
  // SSR 在 Worker isolate 内按语言复用只读实例，避免每次请求重复初始化全量语言包
  // 同时不在 SSR 写入模块级全局单例，消除并发请求的语言串扰。
  if (typeof window === 'undefined') {
    const cached = serverI18nCache.get(language);
    if (cached) return cached;

    const instance = buildI18nInstance(language);
    serverI18nCache.set(language, instance);
    return instance;
  }

  const instance = buildI18nInstance(language);
  // 浏览器端登记给 utils/i18n 的 t()：解析器等非组件代码取词时用得上
  registerI18nInstance(instance);
  return instance;
};
