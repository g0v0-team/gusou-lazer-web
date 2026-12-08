import { createInstance } from 'i18next';
import type { i18n as I18nInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from './config';
import { resources } from './resources';
import type { AppLanguages } from './resources';
import { registerI18nInstance } from '../utils/i18n';

export const createAppI18n = (language: AppLanguages): I18nInstance => {
  const instance = createInstance();

  // 登记给 utils/i18n 的 t()：解析器等非组件代码取词时用得上
  registerI18nInstance(instance);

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
