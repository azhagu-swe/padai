import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveServerLocale, tServer } from '../i18n/index.js';
import { SERVER_DICTIONARIES } from '../i18n/locales/index.js';
import { en } from '../i18n/locales/en.js';
import { ta } from '../i18n/locales/ta.js';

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

describe('@padai/server i18n localization & API integration', () => {
  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'padai-i18n-test-'));
  let app: { request: (path: string, init?: RequestInit) => Response | Promise<Response> };
  let sqlite: { close: () => void };

  beforeAll(async () => {
    process.env.PADAI_HOME = tempHome;
    process.env.PADAI_DB_PATH = path.join(tempHome, 'i18n-test.db');
    const dbMod = await import('../db/index.js');
    sqlite = dbMod.sqlite;
    const appMod = await import('../app.js');
    app = appMod.createApp();
  });

  afterAll(() => {
    sqlite?.close();
    fs.rmSync(tempHome, { recursive: true, force: true });
  });

  it('has complete server en -> ta dictionary parity and matching interpolation vars', () => {
    const enEntries = collectLeafEntries(en);
    const taMap = new Map(collectLeafEntries(ta).map((e) => [e.key, e.value]));

    for (const { key, value } of enEntries) {
      const taVal = taMap.get(key);
      expect(typeof taVal, `Missing server Tamil key "${key}"`).toBe('string');
      expect(String(taVal).trim().length).toBeGreaterThan(0);
      expect(extractPlaceholders(String(taVal))).toEqual(extractPlaceholders(String(value)));
    }
  });

  it('resolves locales and falls back to English cleanly', () => {
    expect(resolveServerLocale('ta-IN')).toBe('ta');
    expect(resolveServerLocale('en-US')).toBe('en');
    expect(resolveServerLocale(undefined)).toBe('en');

    const taCommon = SERVER_DICTIONARIES.ta.common as Record<string, string>;
    const original = taCommon.done;
    taCommon.done = '';
    try {
      expect(tServer('ta', 'common.done')).toBe(en.common.done);
    } finally {
      taCommon.done = original;
    }
  });

  it('returns localized error and validation messages when X-Padai-Lang: ta is sent', async () => {
    const enRes = await app.request('/api/agents/does-not-exist', { method: 'DELETE' });
    expect(enRes.status).toBe(404);
    const enJson = (await enRes.json()) as { error: string };
    expect(enJson.error).toBe('Agent not found');

    const taRes = await app.request('/api/agents/does-not-exist', {
      method: 'DELETE',
      headers: { 'X-Padai-Lang': 'ta' },
    });
    expect(taRes.status).toBe(404);
    const taJson = (await taRes.json()) as { error: string };
    expect(taJson.error).toBe('Agent கிடைக்கவில்லை');

    const wsTaRes = await app.request('/api/workspaces/does-not-exist', {
      headers: { 'X-Padai-Lang': 'ta' },
    });
    expect(wsTaRes.status).toBe(404);
    const wsTaJson = (await wsTaRes.json()) as { error: string };
    expect(wsTaJson.error).toBe('Workspace கிடைக்கவில்லை');

    const badValidationTa = await app.request('/api/prompts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Padai-Lang': 'ta' },
      body: JSON.stringify({ title: '' }),
    });
    expect(badValidationTa.status).toBe(400);
    const badJson = (await badValidationTa.json()) as { error: string };
    expect(badJson.error).toContain('தவறான உள்ளீடுகள்');
  });
});
