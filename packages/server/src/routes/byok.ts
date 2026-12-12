import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { byokKeys } from '../db/schema.js';
import { formatZodValidationMessage, resolveRequestLocale, tServer } from '../i18n/index.js';
import {
  fetchOllamaModels,
  getCredentialForProvider,
  PROVIDER_CATALOG,
  verifyProviderCredential,
  type ProviderId,
} from '../services/ai-providers.js';
import { decryptSecret, encryptSecret, maskSecret } from '../services/crypto.js';

const verifySchema = z.object({
  provider: z.enum(['anthropic', 'google', 'openai', 'ollama']),
  apiKey: z.string().optional().default(''),
  baseUrl: z.string().optional().nullable(),
  defaultModel: z.string().min(1),
  skipRemoteCheck: z.boolean().optional().default(false),
});

export const byokRouter = new Hono();

byokRouter.get('/', (c) => {
  const locale = resolveRequestLocale(c);
  const rows = db.select().from(byokKeys).all();
  const rowByProvider = new Map(rows.map((r) => [r.provider, r]));

  const providers = (Object.keys(PROVIDER_CATALOG) as ProviderId[]).map((provider) => {
    const row = rowByProvider.get(provider);
    const envFallback = !row ? getCredentialForProvider(provider) : null;
    const catalog = PROVIDER_CATALOG[provider];
    const providerLabelKey = `providers.${provider}Label` as const;
    let maskedKey = '';
    if (row && row.encryptedSecret) {
      try {
        const secret = decryptSecret(row.encryptedSecret);
        maskedKey = secret ? maskSecret(secret) : '••••••••';
      } catch {
        maskedKey = '••••••••';
      }
    } else if (envFallback?.secret) {
      maskedKey = maskSecret(envFallback.secret);
    }

    return {
      provider,
      label: tServer(locale, providerLabelKey),
      models: catalog.models,
      defaultModel: row?.defaultModel || catalog.defaultModel,
      baseUrl: row?.baseUrl || catalog.defaultBaseUrl || null,
      verified: Boolean(row?.verified) || Boolean(envFallback),
      hasKey: Boolean(row) || Boolean(envFallback),
      maskedKey,
      source: row ? 'vault' : envFallback ? 'env' : 'none',
      updatedAt: row?.updatedAt ?? null,
    };
  });

  const anyReady = providers.some((p) => p.verified || p.hasKey);
  return c.json({ providers, anyReady });
});

byokRouter.get('/ollama/models', async (c) => {
  const locale = resolveRequestLocale(c);
  const baseUrl = c.req.query('baseUrl') || 'http://localhost:11434';
  try {
    const models = await fetchOllamaModels(baseUrl, locale);
    return c.json({ ok: true, models });
  } catch (err) {
    return c.json(
      {
        ok: false,
        models: PROVIDER_CATALOG.ollama.models,
        error: err instanceof Error ? err.message : tServer(locale, 'validation.ollamaUnreachable'),
      },
      200,
    );
  }
});

byokRouter.post('/verify', async (c) => {
  const locale = resolveRequestLocale(c);
  const body = await c.req.json();
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) return c.json({ error: formatZodValidationMessage(locale, parsed.error) }, 400);

  const { provider, apiKey, baseUrl, defaultModel, skipRemoteCheck } = parsed.data;
  const existing = db.select().from(byokKeys).where(eq(byokKeys.provider, provider)).get();
  let effectiveSecret = apiKey.trim();

  if (!effectiveSecret && existing && provider !== 'ollama') {
    const cred = getCredentialForProvider(provider);
    effectiveSecret = cred?.secret || '';
  }

  let verified = true;
  let models: string[] | undefined;
  let verificationError: string | undefined;

  if (!skipRemoteCheck) {
    const check = await verifyProviderCredential(provider, effectiveSecret, defaultModel, baseUrl, locale);
    verified = check.ok;
    models = check.models;
    verificationError = check.error;
    if (!check.ok) {
      return c.json({ ok: false, error: check.error || tServer(locale, 'validation.verificationFailed') }, 400);
    }
  }

  const encryptedSecret = effectiveSecret ? encryptSecret(effectiveSecret) : '';
  const now = Date.now();

  if (existing) {
    db.update(byokKeys)
      .set({
        encryptedSecret: encryptedSecret || existing.encryptedSecret,
        baseUrl: baseUrl ?? existing.baseUrl,
        defaultModel,
        verified: verified ? 1 : 0,
        updatedAt: now,
      })
      .where(eq(byokKeys.provider, provider))
      .run();
  } else {
    db.insert(byokKeys)
      .values({
        id: provider,
        provider,
        encryptedSecret,
        baseUrl: baseUrl ?? (provider === 'ollama' ? 'http://localhost:11434' : null),
        defaultModel,
        verified: verified ? 1 : 0,
        updatedAt: now,
      })
      .run();
  }

  return c.json({
    ok: true,
    provider,
    verified,
    models,
    error: verificationError,
  });
});

byokRouter.delete('/:provider', (c) => {
  const provider = c.req.param('provider');
  db.delete(byokKeys).where(eq(byokKeys.provider, provider)).run();
  return c.json({ ok: true });
});
