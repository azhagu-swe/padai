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

interface FlatLeafRef {
  obj: Record<string, unknown>;
  prop: string;
}

const TEMPLATE_VAR_RE = /\{\{(\w+)\}\}/g;

function buildLeafRefs(root: unknown): Map<string, FlatLeafRef> {
  const map = new Map<string, FlatLeafRef>();
  function visit(node: unknown, prefix: string) {
    if (!node || typeof node !== 'object') return;
    const rec = node as Record<string, unknown>;
    for (const key of Object.keys(rec)) {
      const val = rec[key];
      const nextKey = prefix ? `${prefix}.${key}` : key;
      if (val && typeof val === 'object') {
        visit(val, nextKey);
      } else {
        map.set(nextKey, { obj: rec, prop: key });
      }
    }
  }
  visit(root, '');
  return map;
}

const LEAF_REFS: Record<SupportedLocale, Map<string, FlatLeafRef>> = {
  en: buildLeafRefs(DICTIONARIES.en),
  ta: buildLeafRefs(DICTIONARIES.ta),
};

function getNestedValue(locale: SupportedLocale, dottedKey: string): string | undefined {
  const ref = LEAF_REFS[locale]?.get(dottedKey);
  if (ref) {
    const val = ref.obj[ref.prop];
    return typeof val === 'string' && val.trim().length > 0 ? val : undefined;
  }
  let current: unknown = DICTIONARIES[locale];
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
  const targetLocale: SupportedLocale = DICTIONARIES[locale] ? locale : 'en';

  // Support optional count-based plural resolution (`_one` / `_other`)
  let resolvedKey = key;
  if (vars && typeof vars.count === 'number') {
    const pluralKey = `${key}_${vars.count === 1 ? 'one' : 'other'}`;
    if (
      getNestedValue(targetLocale, pluralKey) !== undefined ||
      (targetLocale !== 'en' && getNestedValue('en', pluralKey) !== undefined)
    ) {
      resolvedKey = pluralKey;
    }
  }

  const template =
    getNestedValue(targetLocale, resolvedKey) ??
    (targetLocale !== 'en' ? getNestedValue('en', resolvedKey) : undefined) ??
    '';

  if (!vars) return template;
  return template.replace(TEMPLATE_VAR_RE, (_match, name: string) => {
    const val = vars[name];
    return val !== undefined ? String(val) : '';
  });
}
