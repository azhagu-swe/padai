import { generateText, type LanguageModelV1 } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOllama } from 'ollama-ai-provider';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { byokKeys } from '../db/schema.js';
import { tServer, type ServerLocale } from '../i18n/index.js';
import { decryptSecret } from './crypto.js';

export type ProviderId = 'anthropic' | 'google' | 'openai' | 'ollama';

export const PROVIDER_CATALOG: Record<
  ProviderId,
  { label: string; defaultModel: string; models: string[]; defaultBaseUrl?: string }
> = {
  anthropic: {
    label: 'Claude (Anthropic)',
    defaultModel: 'claude-sonnet-4-20250514',
    models: ['claude-sonnet-4-20250514', 'claude-opus-4-20250514'],
  },
  google: {
    label: 'Gemini (Google)',
    defaultModel: 'gemini-2.5-pro',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
  },
  openai: {
    label: 'OpenAI',
    defaultModel: 'gpt-4o',
    models: ['gpt-4o', 'o3-mini'],
  },
  ollama: {
    label: 'Local Llama (Ollama)',
    defaultModel: 'llama3.2',
    models: ['llama3.2', 'qwen2.5-coder'],
    defaultBaseUrl: 'http://localhost:11434',
  },
};

export interface ResolvedCredential {
  provider: ProviderId;
  secret: string;
  baseUrl?: string | null;
  defaultModel: string;
}

export function getCredentialForProvider(provider: ProviderId): ResolvedCredential | null {
  const row = db.select().from(byokKeys).where(eq(byokKeys.provider, provider)).get();
  if (row) {
    try {
      const secret = row.encryptedSecret ? decryptSecret(row.encryptedSecret) : '';
      return {
        provider,
        secret,
        baseUrl: row.baseUrl,
        defaultModel: row.defaultModel,
      };
    } catch {
      return null;
    }
  }

  // Fallback to environment variables if user hasn't saved via UI yet
  if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    return {
      provider,
      secret: process.env.ANTHROPIC_API_KEY,
      defaultModel: PROVIDER_CATALOG.anthropic.defaultModel,
    };
  }
  if (provider === 'google' && (process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY)) {
    return {
      provider,
      secret: (process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY)!,
      defaultModel: PROVIDER_CATALOG.google.defaultModel,
    };
  }
  if (provider === 'openai' && process.env.OPENAI_API_KEY) {
    return {
      provider,
      secret: process.env.OPENAI_API_KEY,
      defaultModel: PROVIDER_CATALOG.openai.defaultModel,
    };
  }
  return null;
}

export function createLanguageModel(
  provider: ProviderId,
  modelId: string,
  secret: string,
  baseUrl?: string | null,
): LanguageModelV1 {
  switch (provider) {
    case 'anthropic': {
      const anthropic = createAnthropic({ apiKey: secret });
      return anthropic(modelId);
    }
    case 'google': {
      const google = createGoogleGenerativeAI({ apiKey: secret });
      return google(modelId);
    }
    case 'openai': {
      const openai = createOpenAI({ apiKey: secret });
      return openai(modelId);
    }
    case 'ollama': {
      const normalized = (baseUrl || 'http://localhost:11434').replace(/\/+$/, '');
      const apiBase = normalized.endsWith('/api') ? normalized : `${normalized}/api`;
      const ollama = createOllama({ baseURL: apiBase });
      return ollama(modelId);
    }
  }
}

export async function fetchOllamaModels(
  baseUrl = 'http://localhost:11434',
  locale: ServerLocale = 'en',
): Promise<string[]> {
  const normalized = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${normalized}/api/tags`, {
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    throw new Error(tServer(locale, 'validation.ollamaHttpError', { status: res.status }));
  }
  const data = (await res.json()) as { models?: Array<{ name?: string }> };
  const names = (data.models || [])
    .map((m) => m.name)
    .filter((n): n is string => Boolean(n));
  return names.length > 0 ? names : PROVIDER_CATALOG.ollama.models;
}

export async function verifyProviderCredential(
  provider: ProviderId,
  secretOrUrl: string,
  modelId: string,
  baseUrl?: string | null,
  locale: ServerLocale = 'en',
): Promise<{ ok: boolean; models?: string[]; error?: string }> {
  try {
    if (provider === 'ollama') {
      const targetUrl = (baseUrl || secretOrUrl || 'http://localhost:11434').trim();
      const models = await fetchOllamaModels(targetUrl, locale);
      return { ok: true, models };
    }

    if (!secretOrUrl.trim()) {
      return { ok: false, error: tServer(locale, 'validation.apiKeyRequired') };
    }

    const model = createLanguageModel(provider, modelId, secretOrUrl.trim(), baseUrl);
    await generateText({
      model,
      prompt: 'Reply with OK.',
      maxTokens: 5,
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : tServer(locale, 'validation.verificationFailed'),
    };
  }
}
