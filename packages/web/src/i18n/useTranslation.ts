import { useCallback } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { translate, type TranslationKey } from './core';

export function useTranslation() {
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const toggleLanguage = useAppStore((s) => s.toggleLanguage);

  const t = useCallback(
    (key: TranslationKey | string, vars?: Record<string, string | number>) =>
      translate(language, key, vars),
    [language],
  );

  return {
    language,
    setLanguage,
    toggleLanguage,
    t,
  };
}
