import type { Context } from 'hono';
import type { ZodError } from 'zod';
import { SERVER_DICTIONARIES } from './locales/index.js';
import type { ServerDictionary, ServerLocale } from './types.js';

export type { ServerLocale, ServerDictionary } from './types.js';
export { SERVER_LOCALES, SERVER_DICTIONARIES } from './locales/index.js';

type NestedKeyOf<T> = {
  [K in keyof T & string]: T[K] extends Record<string, unknown>
    ? `${K}.${NestedKeyOf<T[K]>}`
    : K;
}[keyof T & string];

export type ServerTranslationKey = NestedKeyOf<ServerDictionary>;

export function resolveServerLocale(input?: string | null): ServerLocale {
  if (!input) return 'en';
  const normalized = input.trim().toLowerCase();
  if (normalized === 'ta' || normalized.startsWith('ta-') || normalized.startsWith('ta,')) {
    return 'ta';
  }
  return 'en';
}

export function resolveRequestLocale(c: Context): ServerLocale {
  const customHeader = c.req.header('x-padai-lang');
  if (customHeader) return resolveServerLocale(customHeader);

  const queryLang = c.req.query('lang');
  if (queryLang) return resolveServerLocale(queryLang);

  const acceptLang = c.req.header('accept-language');
  if (acceptLang) {
    const primary = acceptLang.split(',')[0]?.split(';')[0];
    return resolveServerLocale(primary);
  }
  return 'en';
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

const SERVER_LEAF_REFS: Record<ServerLocale, Map<string, FlatLeafRef>> = {
  en: buildLeafRefs(SERVER_DICTIONARIES.en),
  ta: buildLeafRefs(SERVER_DICTIONARIES.ta),
};

function getNestedValue(locale: ServerLocale, dottedKey: string): string | undefined {
  const ref = SERVER_LEAF_REFS[locale]?.get(dottedKey);
  if (ref) {
    const val = ref.obj[ref.prop];
    return typeof val === 'string' && val.trim().length > 0 ? val : undefined;
  }
  let current: unknown = SERVER_DICTIONARIES[locale];
  for (const part of dottedKey.split('.')) {
    if (!current || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' && current.trim().length > 0 ? current : undefined;
}

export function tServer(
  locale: ServerLocale,
  key: ServerTranslationKey,
  vars?: Record<string, string | number>,
): string {
  const resolvedLocale = SERVER_DICTIONARIES[locale] ? locale : 'en';
  const template =
    getNestedValue(resolvedLocale, key) ??
    (resolvedLocale !== 'en' ? getNestedValue('en', key) : undefined) ??
    '';

  if (!vars) return template;
  return template.replace(TEMPLATE_VAR_RE, (_match, name: string) => {
    const val = vars[name];
    return val !== undefined ? String(val) : '';
  });
}

export function formatZodValidationMessage(locale: ServerLocale, err: ZodError): string {
  const fields = Object.keys(err.flatten().fieldErrors);
  const label = fields.length > 0 ? fields.join(', ') : 'payload';
  return tServer(locale, 'validation.invalidInput', { fields: label });
}
