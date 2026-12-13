import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, KeyRound, RefreshCw, Rocket, ShieldCheck, Trash2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { QueryErrorState } from '@/components/ui/QueryStates';
import { SeoHead } from '@/components/SeoHead';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/useTranslation';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { getSiteUrl, ROUTE_SEO } from '@/seo/catalog';
import type { ByokProviderInfo, ProviderId } from '@/types/padai';

export const ByokPage: React.FC = () => {
  const { id: workspaceId } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const { t, language } = useTranslation();
  const seo = ROUTE_SEO.keys;
  const seoAlternates = useMemo(
    () => [
      { hreflang: 'en', path: seo.enPath },
      { hreflang: 'ta', path: seo.taPath },
      { hreflang: 'x-default', path: seo.enPath },
    ],
    [seo.enPath, seo.taPath],
  );
  const seoJsonLd = useMemo(() => {
    const siteUrl = getSiteUrl();
    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PadAI', item: `${siteUrl}/workspace` },
        {
          '@type': 'ListItem',
          position: 2,
          name: seo.breadcrumbName[language],
          item: `${siteUrl}${language === 'ta' ? seo.taPath : seo.enPath}`,
        },
      ],
    };
  }, [language, seo]);

  const {
    data: byokData,
    isError: byokError,
    error: byokErrObj,
    refetch: refetchByok,
  } = useQuery({
    queryKey: ['byok'],
    queryFn: api.listByok,
  });

  const { data: wsData } = useQuery({
    queryKey: ['workspace', workspaceId],
    queryFn: () => api.getWorkspace(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const { data: agentsData } = useQuery({
    queryKey: ['agents', workspaceId],
    queryFn: () => api.listAgents('', workspaceId),
    enabled: Boolean(workspaceId),
  });

  const [inputs, setInputs] = useState<
    Record<string, { apiKey: string; baseUrl: string; model: string; statusMsg?: string; isError?: boolean }>
  >({});
  const [skipRemoteCheck, setSkipRemoteCheck] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, { provider: string; model: string }>>({});
  const [ollamaModels, setOllamaModels] = useState<string[]>(['llama3.2', 'qwen2.5-coder']);

  useEffect(() => {
    if (!byokData?.providers) return;
    setInputs((prev) => {
      const next = { ...prev };
      for (const p of byokData.providers) {
        if (!next[p.provider]) {
          next[p.provider] = {
            apiKey: '',
            baseUrl: p.baseUrl || 'http://localhost:11434',
            model: p.defaultModel,
          };
        }
      }
      return next;
    });
  }, [byokData?.providers]);

  useEffect(() => {
    if (wsData?.workspace?.agentModelOverrides) {
      setOverrides(wsData.workspace.agentModelOverrides);
    }
  }, [wsData?.workspace?.agentModelOverrides]);

  const verifyMutation = useMutation({
    mutationFn: async (p: ByokProviderInfo) => {
      const state = inputs[p.provider] || {
        apiKey: '',
        baseUrl: p.baseUrl || 'http://localhost:11434',
        model: p.defaultModel,
      };
      return api.verifyByok({
        provider: p.provider,
        apiKey: state.apiKey,
        baseUrl: p.provider === 'ollama' ? state.baseUrl : null,
        defaultModel: state.model,
        skipRemoteCheck,
      });
    },
    onSuccess: (res, p) => {
      if (p.provider === 'ollama' && res.models?.length) {
        setOllamaModels(res.models);
      }
      setInputs((prev) => ({
        ...prev,
        [p.provider]: {
          ...prev[p.provider],
          apiKey: '',
          statusMsg: skipRemoteCheck ? 'Saved locally (encrypted AES-256-GCM)' : 'Verified & saved',
          isError: false,
        },
      }));
      void qc.invalidateQueries({ queryKey: ['byok'] });
      pushToast(`${p.label} saved`, 'success');
    },
    onError: (err: Error, p) => {
      pushToast(err.message, 'error');
      setInputs((prev) => ({
        ...prev,
        [p.provider]: {
          ...prev[p.provider],
          statusMsg: err.message,
          isError: true,
        },
      }));
    },
  });

  const refreshOllama = async () => {
    const baseUrl = inputs.ollama?.baseUrl || 'http://localhost:11434';
    const res = await api.fetchOllamaModels(baseUrl);
    if (res.models.length > 0) setOllamaModels(res.models);
    setInputs((prev) => ({
      ...prev,
      ollama: {
        ...prev.ollama,
        statusMsg: res.ok ? `Found ${res.models.length} local model(s)` : res.error || 'Ollama offline',
        isError: !res.ok,
      },
    }));
  };

  const launchWorkspace = async () => {
    if (!workspaceId) return;
    await api.updateSquad(workspaceId, {
      agentModelOverrides: overrides,
      stage: 4,
    });
    navigate(`/workspace/${workspaceId}`);
  };

  const squadAgentSet = useMemo(
    () => new Set(wsData?.workspace.squadAgentIds || []),
    [wsData?.workspace.squadAgentIds],
  );
  const squadAgents = useMemo(
    () => (agentsData?.agents || []).filter((a) => squadAgentSet.has(a.id)),
    [agentsData?.agents, squadAgentSet],
  );
  const providerMap = useMemo(
    () => new Map((byokData?.providers || []).map((p) => [p.provider, p])),
    [byokData?.providers],
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      {!workspaceId && (
        <SeoHead
          title={seo.title[language]}
          description={seo.description[language]}
          canonicalPath={language === 'ta' ? seo.taPath : seo.enPath}
          locale={language}
          alternates={seoAlternates}
          mdMirrorPath={seo.mdPath}
          jsonLd={seoJsonLd}
        />
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {workspaceId && (
            <p className="font-mono text-xs uppercase tracking-wider text-gold">
              Stage 3 of 4 • BYOK Credentials
            </p>
          )}
          <h1 className="font-[var(--font-display)] text-2xl font-bold leading-snug tracking-tight text-text-primary">
            {t('dashboard.byokTitle')}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm leading-relaxed text-text-secondary">
            <ShieldCheck className="h-4 w-4 text-emerald-accent shrink-0" />
            <span>{t('dashboard.byokSubtitle')}</span>
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs text-text-secondary select-none">
          <input
            type="checkbox"
            checked={skipRemoteCheck}
            onChange={(e) => setSkipRemoteCheck(e.target.checked)}
            className="h-4 w-4 accent-gold"
          />
          <span>Save without remote ping</span>
        </label>
      </div>

      {/* 4 Provider Cards */}
      {byokError ? (
        <div className="mt-6">
          <QueryErrorState
            title="Unable to load BYOK providers"
            error={byokErrObj}
            onRetry={() => refetchByok()}
          />
        </div>
      ) : (
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {(byokData?.providers || []).map((p) => {
          const state = inputs[p.provider] || {
            apiKey: '',
            baseUrl: p.baseUrl || 'http://localhost:11434',
            model: p.defaultModel,
          };
          const modelOptions = p.provider === 'ollama' ? ollamaModels : p.models;

          return (
            <section
              key={p.provider}
              className={cn(
                'rounded-xl border bg-bg-surface p-5 transition-colors',
                p.verified ? 'border-emerald-500/40' : 'border-border-hairline',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gold-soft text-gold">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-text-primary">{p.label}</h2>
                    <p className="font-mono text-[11px] text-text-muted">
                      {p.hasKey ? `Stored: ${p.maskedKey || 'Configured'}` : 'Not configured'}
                    </p>
                  </div>
                </div>

                {p.verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-status-success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Ready</span>
                  </span>
                )}
              </div>

              <div className="mt-4 space-y-3">
                {p.provider === 'ollama' ? (
                  <label className="block text-xs font-medium text-text-secondary">
                    Local Ollama URL
                    <div className="mt-1 flex gap-2">
                      <input
                        value={state.baseUrl}
                        onChange={(e) =>
                          setInputs((prev) => ({
                            ...prev,
                            [p.provider]: { ...state, baseUrl: e.target.value },
                          }))
                        }
                        placeholder="http://localhost:11434"
                        className="min-h-[40px] flex-1 rounded-lg border border-border-hairline bg-bg-elevated px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={refreshOllama}
                        className="min-h-[40px] rounded-lg border border-border-hairline bg-bg-elevated px-3 text-xs text-text-secondary hover:bg-bg-interactive"
                        title="Auto-fetch local Ollama models"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </label>
                ) : (
                  <label className="block text-xs font-medium text-text-secondary">
                    API Key
                    <input
                      type="password"
                      value={state.apiKey}
                      onChange={(e) =>
                        setInputs((prev) => ({
                          ...prev,
                          [p.provider]: { ...state, apiKey: e.target.value },
                        }))
                      }
                      placeholder={p.hasKey ? 'Enter new key to rotate...' : 'Paste secret API key...'}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-border-hairline bg-bg-elevated px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                    />
                  </label>
                )}

                <label className="block text-xs font-medium text-text-secondary">
                  Default Model
                  <select
                    value={state.model}
                    onChange={(e) =>
                      setInputs((prev) => ({
                        ...prev,
                        [p.provider]: { ...state, model: e.target.value },
                      }))
                    }
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-border-hairline bg-bg-elevated px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                  >
                    {modelOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                {state.statusMsg && (
                  <p className={cn('text-xs', state.isError ? 'text-status-danger' : 'text-status-success')}>
                    {state.statusMsg}
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  {p.source === 'vault' ? (
                    <button
                      type="button"
                      onClick={() => api.deleteByok(p.provider).then(() => qc.invalidateQueries({ queryKey: ['byok'] }))}
                      className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-status-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <button
                    type="button"
                    disabled={verifyMutation.isPending}
                    onClick={() => verifyMutation.mutate(p)}
                    className="min-h-[40px] rounded-lg bg-gold px-4 text-xs font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-50"
                  >
                    Verify &amp; Save
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
      )}

      {/* Per-Agent Model Override Table (Stage 3) */}
      {workspaceId && squadAgents.length > 0 && (
        <section className="mt-8 rounded-xl border border-border-hairline bg-bg-surface p-5">
          <h2 className="font-[var(--font-display)] text-base font-semibold text-text-primary">
            Per-Agent Model Override (Optional)
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Route specific squad specialists to different BYOK providers or models for this workspace.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-hairline text-text-muted">
                  <th className="py-2 pr-4 font-medium">Agent</th>
                  <th className="py-2 pr-4 font-medium">Provider</th>
                  <th className="py-2 font-medium">Model</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {squadAgents.map((agent) => {
                  const current = overrides[agent.id] || {
                    provider: agent.defaultProvider,
                    model: agent.defaultModel,
                  };
                  const catalogProvider = providerMap.get(current.provider as ProviderId);
                  const modelList =
                    current.provider === 'ollama'
                      ? ollamaModels
                      : catalogProvider?.models || [agent.defaultModel];

                  return (
                    <tr key={agent.id}>
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: agent.avatarColor }}
                          />
                          <span className="font-medium text-text-primary">{agent.name}</span>
                          <span className="text-text-muted">({agent.roleTitle})</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <select
                          value={current.provider}
                          onChange={(e) => {
                            const nextProv = e.target.value as ProviderId;
                            const nextCat = providerMap.get(nextProv);
                            setOverrides((prev) => ({
                              ...prev,
                              [agent.id]: {
                                provider: nextProv,
                                model: nextCat?.defaultModel || 'gpt-4o',
                              },
                            }));
                          }}
                          className="min-h-[36px] rounded-lg border border-border-hairline bg-bg-elevated px-2.5 text-xs text-text-primary"
                        >
                          <option value="anthropic">Claude (Anthropic)</option>
                          <option value="google">Gemini (Google)</option>
                          <option value="openai">OpenAI</option>
                          <option value="ollama">Local Llama (Ollama)</option>
                        </select>
                      </td>
                      <td className="py-2.5">
                        <select
                          value={current.model}
                          onChange={(e) =>
                            setOverrides((prev) => ({
                              ...prev,
                              [agent.id]: { ...current, model: e.target.value },
                            }))
                          }
                          className="min-h-[36px] rounded-lg border border-border-hairline bg-bg-elevated px-2.5 font-mono text-xs text-text-primary"
                        >
                          {modelList.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {workspaceId && (
        <div className="mt-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(`/workspace/${workspaceId}/setup`)}
            className="min-h-[44px] rounded-lg border border-border-hairline px-4 text-sm text-text-secondary hover:bg-bg-interactive"
          >
            ← Back to Squad Setup
          </button>

          <button
            type="button"
            onClick={launchWorkspace}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gold px-5 text-sm font-semibold text-on-gold hover:bg-gold-hover transition-colors"
          >
            <Rocket className="h-4 w-4" />
            <span>Launch PadAI Workspace</span>
          </button>
        </div>
      )}
    </div>
  );
};
