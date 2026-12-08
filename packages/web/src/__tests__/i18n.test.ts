import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyDocumentLanguage,
  detectBrowserLanguage,
  getInitialLanguage,
  LANGUAGE_STORAGE_KEY,
  translate,
} from '../i18n/core';
import { DICTIONARIES } from '../i18n/locales';
import { en } from '../i18n/locales/en';
import { ta } from '../i18n/locales/ta';
import { useAppStore } from '../store/useAppStore';

function collectLeafEntries(obj: unknown, prefix = ''): Array<{ key: string; value: unknown }> {
  const out: Array<{ key: string; value: unknown }> = [];
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') {
      out.push(...collectLeafEntries(v, nextKey));
    } else {
      out.push({ key: nextKey, value: v });
    }
  }
  return out;
}

function extractPlaceholders(text: string): string[] {
  return [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
}

describe('@padai/web i18n bilingual completeness, fallback & persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('has complete en -> ta translation parity with non-empty values and matching placeholders', () => {
    const enEntries = collectLeafEntries(en);
    const taMap = new Map(collectLeafEntries(ta).map((e) => [e.key, e.value]));

    expect(enEntries.length).toBeGreaterThan(80);

    for (const { key, value } of enEntries) {
      expect(typeof value).toBe('string');
      const enVal = String(value);
      const taVal = taMap.get(key);
      expect(typeof taVal, `Missing Tamil translation for "${key}"`).toBe('string');
      expect(String(taVal).trim().length, `Empty Tamil translation for "${key}"`).toBeGreaterThan(0);
      expect(extractPlaceholders(String(taVal)), `Placeholder mismatch at "${key}"`).toEqual(
        extractPlaceholders(enVal),
      );
    }
  });

  it('interpolates variables and resolves plurals without raw {{...}} placeholders', () => {
    const enSingle = translate('en', 'common.itemsCount', { count: 1 });
    const enPlural = translate('en', 'common.itemsCount', { count: 4 });
    const taSingle = translate('ta', 'common.itemsCount', { count: 1 });
    const taPlural = translate('ta', 'common.itemsCount', { count: 4 });

    expect(enSingle).toBe('1 item');
    expect(enPlural).toBe('4 items');
    expect(taSingle).toBe('1 உருப்படி');
    expect(taPlural).toBe('4 உருப்படிகள்');
    expect(`${enSingle} ${enPlural} ${taSingle} ${taPlural}`).not.toMatch(/\{\{.*\}\}/);

    const welcomeTa = translate('ta', 'dashboard.squadReadyTitle', { name: 'PadAI' });
    expect(welcomeTa).toContain('PadAI');
    expect(welcomeTa).not.toMatch(/\{\{.*\}\}/);
  });

  it('falls back cleanly to English when a Tamil key is temporarily missing or empty', () => {
    const taSettings = DICTIONARIES.ta.settings as Record<string, string>;
    const original = taSettings.title;
    taSettings.title = '';
    try {
      const resolved = translate('ta', 'settings.title');
      expect(resolved).toBe(en.settings.title);
      expect(resolved).not.toBe('settings.title');
    } finally {
      taSettings.title = original;
    }
  });

  it('auto-detects navigator.language (ta* -> ta, others -> en) when no preference is stored', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    });

    vi.stubGlobal('navigator', { language: 'ta-IN', languages: ['ta-IN', 'en-US'] });
    expect(detectBrowserLanguage()).toBe('ta');
    expect(getInitialLanguage()).toBe('ta');

    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] });
    expect(detectBrowserLanguage()).toBe('en');
    expect(getInitialLanguage()).toBe('en');

    // Stored explicit preference overrides browser detection
    store.set(LANGUAGE_STORAGE_KEY, 'ta');
    expect(getInitialLanguage()).toBe('ta');
  });

  it('persists language changes in localStorage and updates <html lang="..."> live', () => {
    const store = new Map<string, string>();
    const attrs = new Map<string, string>();
    const docStub = {
      documentElement: {
        lang: 'en',
        setAttribute: (k: string, v: string) => {
          attrs.set(k, v);
        },
      },
    };
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    });
    vi.stubGlobal('document', docStub);

    useAppStore.getState().setLanguage('ta');
    expect(useAppStore.getState().language).toBe('ta');
    expect(store.get(LANGUAGE_STORAGE_KEY)).toBe('ta');
    expect(docStub.documentElement.lang).toBe('ta');
    expect(attrs.get('data-lang')).toBe('ta');

    applyDocumentLanguage('en');
    useAppStore.getState().setLanguage('en');
    expect(useAppStore.getState().language).toBe('en');
    expect(store.get(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(docStub.documentElement.lang).toBe('en');
  });

  it('includes Tamil font and line-height typography protection in index.html & index.css', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
    const css = fs.readFileSync(path.resolve(__dirname, '../index.css'), 'utf8');

    expect(html).toContain('Noto+Sans+Tamil');
    expect(css).toContain('Noto Sans Tamil');
    expect(css).toContain('html[lang="ta"]');
    expect(css).toContain('line-height: 1.65');
  });
});
