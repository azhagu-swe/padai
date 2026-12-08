import { DICTIONARIES } from './locales';
import type { SupportedLocale, TranslationDictionary } from './types';

export const LANGUAGE_STORAGE_KEY = 'padai-language';

type NestedKeyOf<T> = {
  [K in keyof T & string]: T[K] extends Record<string, unknown>
    ? `${K}.${NestedKeyOf<T[K]>}`
    : K;
}[keyof T & string];

export type TranslationKey = NestedKeyOf<TranslationDictionary>;

export function isSupportedLocale(value: unknown): value is SupportedLocale {
  return value === 'en' || value === 'ta';
}

export function detectBrowserLanguage(): SupportedLocale {
  if (typeof navigator === 'undefined') return 'en';
  const candidates = [
    ...(Array.isArray(navigator.languages) ? navigator.languages : []),
    navigator.language,
  ];
  for (const raw of candidates) {
    if (typeof raw === 'string' && raw.trim().toLowerCase().startsWith('ta')) {
      return 'ta';
    }
  }
  return 'en';
}

export function getInitialLanguage(): SupportedLocale {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isSupportedLocale(saved)) return saved;
  } catch {
    // Ignore storage unavailability
  }
  return detectBrowserLanguage();
}

export function applyDocumentLanguage(lang: SupportedLocale): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.documentElement.setAttribute('data-lang', lang);
  }
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage unavailability
  }
}

function getNestedValue(obj: unknown, dottedKey: string): string | undefined {
  let current: unknown = obj;
  for (const part of dottedKey.split('.')) {
    if (!current || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' && current.trim().length > 0 ? current : undefined;
}

export function translate(
  locale: SupportedLocale,
  key: TranslationKey | string,
  vars?: Record<string, string | number>,
): string {
  // Support optional count-based plural resolution (`_one` / `_other`)
  let resolvedKey = key;
  if (vars && typeof vars.count === 'number') {
    const pluralKey = `${key}_${vars.count === 1 ? 'one' : 'other'}`;
    if (
      getNestedValue(DICTIONARIES[locale], pluralKey) !== undefined ||
      getNestedValue(DICTIONARIES.en, pluralKey) !== undefined
    ) {
      resolvedKey = pluralKey;
    }
  }

  const targetDict = DICTIONARIES[locale] ?? DICTIONARIES.en;
  const template =
    getNestedValue(targetDict, resolvedKey) ??
    getNestedValue(DICTIONARIES.en, resolvedKey) ??
    '';

  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
    const val = vars[name];
    return val !== undefined ? String(val) : '';
  });
}
