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

function getNestedValue(obj: unknown, dottedKey: string): string | undefined {
  let current: unknown = obj;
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
  const targetDict = SERVER_DICTIONARIES[locale] ?? SERVER_DICTIONARIES.en;
  const template =
    getNestedValue(targetDict, key) ??
    getNestedValue(SERVER_DICTIONARIES.en, key) ??
    '';

  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
    const val = vars[name];
    return val !== undefined ? String(val) : '';
  });
}

export function formatZodValidationMessage(locale: ServerLocale, err: ZodError): string {
  const fields = Object.keys(err.flatten().fieldErrors);
  const label = fields.length > 0 ? fields.join(', ') : 'payload';
  return tServer(locale, 'validation.invalidInput', { fields: label });
}
