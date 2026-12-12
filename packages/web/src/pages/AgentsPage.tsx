import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, QueryErrorState } from '@/components/ui/QueryStates';
import { SeoHead } from '@/components/SeoHead';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/useTranslation';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { getSiteUrl, ROUTE_SEO } from '@/seo/catalog';
import { useAppStore } from '@/store/useAppStore';
import type { Agent, ProviderId } from '@/types/padai';

const SWATCHES = ['#F59E0B', '#38BDF8', '#10B981', '#F43F5E', '#A855F7', '#EC4899'];

const ENGINE_CARDS: Array<{
  provider: ProviderId;
  label: string;
  defaultModel: string;
  meta: string;
}> = [
  { provider: 'anthropic', label: 'Claude Sonnet 4', defaultModel: 'claude-sonnet-4-20250514', meta: 'Anthropic • Coding' },
  { provider: 'google', label: 'Gemini 2.5 Pro', defaultModel: 'gemini-2.5-pro', meta: 'Google • 1M ctx' },
  { provider: 'openai', label: 'OpenAI GPT-4o', defaultModel: 'gpt-4o', meta: 'OpenAI • Fast' },
  { provider: 'ollama', label: 'Local Llama 3.2', defaultModel: 'llama3.2', meta: 'Ollama • $0 local' },
];

export const AgentsPage: React.FC = () => {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const { t, language } = useTranslation();
  const seo = ROUTE_SEO.agents;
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
  const agentStatuses = useAppStore((s) => s.agentStatuses);
  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | 'builtin' | 'custom'>('all');
  const [editing, setEditing] = useState<Partial<Agent> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Agent | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: agentsData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['agents'],
    queryFn: () => api.listAgents(),
  });

  const { data: skillsData } = useQuery({
    queryKey: ['skills'],
    queryFn: () => api.listSkills(),
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: Partial<Agent>) => {
      if (payload.id) return api.updateAgent(payload.id, payload);
      return api.createAgent(payload);
    },
    onSuccess: (_res, payload) => {
      void qc.invalidateQueries({ queryKey: ['agents'] });
      pushToast(payload.id ? 'Agent updated' : 'Agent created', 'success');
      setEditing(null);
      setFormError(null);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => api.duplicateAgent(id),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['agents'] });
      pushToast(`Duplicated "${res.agent.name}"`, 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteAgent(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['agents'] });
      pushToast('Agent deleted', 'info');
      setConfirmDelete(null);
      setEditing(null);
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const allAgents = agentsData?.agents || [];
  const builtinCount = useMemo(() => allAgents.filter((a) => a.isBuiltin).length, [allAgents]);
  const customCount = allAgents.length - builtinCount;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allAgents.filter((a) => {
      const matchesQ =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.roleTitle.toLowerCase().includes(q) ||
        a.defaultProvider.toLowerCase().includes(q);
      const matchesKind =
        filterKind === 'all' ||
        (filterKind === 'builtin' && a.isBuiltin) ||
        (filterKind === 'custom' && !a.isBuiltin);
      return matchesQ && matchesKind;
    });
  }, [allAgents, search, filterKind]);

  const skillMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of skillsData?.skills || []) map.set(s.id, s.name);
    return map;
  }, [skillsData?.skills]);

  const openCreate = () => {
    setFormError(null);
    setEditing({
      name: '',
      roleTitle: '',
      avatarColor: '#F59E0B',
      defaultProvider: 'anthropic',
      defaultModel: 'claude-sonnet-4-20250514',
      systemPrompt: 'You are a specialist AI engineer in the PadAI squad.',
      skillIds: [],
    });
  };

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    saveMutation.mutate(editing);
  };

  return (
    <div className="flex min-h-full flex-col bg-bg-canvas">
      <SeoHead
        title={seo.title[language]}
        description={seo.description[language]}
        canonicalPath={language === 'ta' ? seo.taPath : seo.enPath}
        locale={language}
        alternates={seoAlternates}
        mdMirrorPath={seo.mdPath}
        jsonLd={seoJsonLd}
      />
      {/* Top App Bar matching agent_directory */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border-hairline bg-bg-surface px-4 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-text-primary truncate">
            Agent Directory
          </h1>
          <span className="hidden sm:inline-flex rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-0.5 font-mono text-xs text-text-secondary tabular-nums">
            {allAgents.length} configured
          </span>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gold px-3.5 text-xs sm:text-sm font-semibold text-on-gold hover:bg-gold-hover transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>{t('common.create')}</span>
        </button>
      </div>

      {/* Filter & Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline bg-bg-canvas px-4 py-3.5 sm:px-6">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('common.search')}
            className="min-h-[38px] w-full rounded-lg border border-border-hairline bg-bg-surface pl-9 pr-3 text-xs sm:text-sm text-text-primary placeholder:text-text-muted focus:border-gold focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All (${allAgents.length})` },
            { id: 'builtin', label: `Squad Core (${builtinCount})` },
            { id: 'custom', label: `Custom (${customCount})` },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilterKind(pill.id as 'all' | 'builtin' | 'custom')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                filterKind === pill.id
                  ? 'border-gold bg-gold-soft text-gold'
                  : 'border-border-hairline bg-bg-surface text-text-secondary hover:text-text-primary',
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Agent Cards Grid */}
      <div className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-56 animate-pulse rounded-lg border border-border-hairline bg-bg-surface" />
            ))}
          </div>
        ) : isError ? (
          <QueryErrorState
            title="Unable to load agents"
            error={error}
            onRetry={() => refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching agents"
            description={
              search || filterKind !== 'all'
                ? 'Try clearing your search or category filter.'
                : 'Create your first specialist agent to join the squad.'
            }
            actionLabel={search || filterKind !== 'all' ? 'Reset filters' : 'Create Agent'}
            onAction={() => {
              if (search || filterKind !== 'all') {
                setSearch('');
                setFilterKind('all');
              } else {
                openCreate();
              }
            }}
          />
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((agent) => {
              const liveStatus = agentStatuses[agent.id] || 'idle';
              const isBusy = liveStatus !== 'idle';

              return (
                <article
                  key={agent.id}
                  className={cn(
                    'flex h-full flex-col justify-between gap-4 rounded-lg border bg-bg-surface p-5 transition-colors',
                    isBusy ? 'border-gold' : 'border-border-hairline hover:border-gold/50',
                  )}
                >
                  <div className="flex flex-col gap-3">
                    <header className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-slate-950 ring-2',
                            isBusy ? 'ring-gold' : 'ring-emerald-400',
                          )}
                          style={{ backgroundColor: agent.avatarColor }}
                        >
                          {agent.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex flex-col">
                          <h2 className="text-[15px] font-semibold text-text-primary">
                            {agent.name}
                          </h2>
                          <span className="text-xs text-text-secondary">{agent.roleTitle}</span>
                        </div>
                      </div>

                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                          isBusy
                            ? 'border-gold/40 bg-gold-soft text-gold'
                            : 'border-border-hairline bg-emerald-500/10 text-status-success',
                        )}
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            isBusy ? 'bg-gold animate-pulse' : 'bg-emerald-400',
                          )}
                        />
                        <span>{isBusy ? liveStatus : 'Ready'}</span>
                      </span>
                    </header>

                    <p className="line-clamp-3 text-xs leading-relaxed text-text-secondary">
                      {agent.systemPrompt}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                      <span className="rounded border border-border-hairline bg-bg-canvas px-2 py-0.5 text-text-primary">
                        {agent.defaultModel}
                      </span>
                      <span className="rounded border border-border-hairline bg-bg-canvas px-2 py-0.5 text-text-muted">
                        {agent.defaultProvider}
                      </span>
                      {agent.skillIds.slice(0, 2).map((sid) => (
                        <span
                          key={sid}
                          className="rounded border border-border-hairline bg-bg-elevated px-2 py-0.5 text-text-secondary"
                        >
                          {skillMap.get(sid) || sid}
                        </span>
                      ))}
                    </div>
                  </div>

                  <footer className="flex items-center justify-end gap-2 border-t border-border-subtle pt-3">
                    <button
                      type="button"
                      onClick={() => duplicateMutation.mutate(agent.id)}
                      className="inline-flex items-center gap-1 rounded border border-border-hairline bg-bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:border-gold hover:text-text-primary"
                      title="Duplicate agent"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setEditing({ ...agent });
                      }}
                      className="inline-flex items-center gap-1 rounded border border-border-hairline bg-bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-primary hover:border-gold"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(agent)}
                      className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-status-danger hover:bg-rose-500 hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Agent Modal matching create_edit_agent */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit Agent: ${editing.name}` : 'Create Custom Agent'}
        subtitle={editing?.id ? `id: ${editing.id}` : 'PadAI Squad Persona'}
        maxWidthClass="max-w-3xl"
        icon={
          editing ? (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950 ring-2 ring-gold"
              style={{ backgroundColor: editing.avatarColor || '#F59E0B' }}
            >
              {(editing.name || 'AG').slice(0, 2).toUpperCase()}
            </div>
          ) : undefined
        }
      >
        {editing && (
          <form onSubmit={submitForm} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {formError && (
                  <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-status-danger">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                    <span>Agent Name</span>
                    <input
                      required
                      value={editing.name || ''}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 text-sm text-text-primary focus:border-gold focus:outline-none"
                    />
                    <span className="text-[11px] font-normal text-text-muted">
                      Used for @mentions and channel attribution
                    </span>
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                    <span>Role Description</span>
                    <input
                      required
                      value={editing.roleTitle || ''}
                      onChange={(e) => setEditing({ ...editing, roleTitle: e.target.value })}
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 text-sm text-text-primary focus:border-gold focus:outline-none"
                    />
                    <span className="text-[11px] font-normal text-text-muted">
                      Specialist title shown in squad roster
                    </span>
                  </label>
                </div>

                {/* 4-Card LLM Engine Selection matching create_edit_agent */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-text-primary">LLM Engine</span>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {ENGINE_CARDS.map((card) => {
                      const active = editing.defaultProvider === card.provider;
                      return (
                        <button
                          key={card.provider}
                          type="button"
                          onClick={() =>
                            setEditing({
                              ...editing,
                              defaultProvider: card.provider,
                              defaultModel: card.defaultModel,
                            })
                          }
                          className={cn(
                            'flex flex-col gap-1 rounded border p-3 text-left transition-colors',
                            active
                              ? 'border-gold bg-gold-soft'
                              : 'border-border-hairline bg-bg-canvas hover:border-gold/50',
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-text-primary">
                              {card.label}
                            </span>
                            {active && <span className="h-2 w-2 rounded-full bg-gold" />}
                          </div>
                          <span
                            className={cn(
                              'font-mono text-[11px]',
                              active ? 'text-gold' : 'text-text-muted',
                            )}
                          >
                            {card.meta}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                    <span>Model Identifier</span>
                    <input
                      required
                      value={editing.defaultModel || ''}
                      onChange={(e) => setEditing({ ...editing, defaultModel: e.target.value })}
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                    <span>Avatar Accent</span>
                    <div className="flex items-center gap-2.5 pt-1.5">
                      {SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setEditing({ ...editing, avatarColor: hex })}
                          className={cn(
                            'h-7 w-7 rounded-full border-2 transition-transform',
                            editing.avatarColor === hex ? 'scale-110 border-white' : 'border-transparent',
                          )}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                  <span>System Prompt</span>
                  <textarea
                    required
                    rows={4}
                    value={editing.systemPrompt || ''}
                    onChange={(e) => setEditing({ ...editing, systemPrompt: e.target.value })}
                    className="rounded border border-border-hairline bg-bg-canvas p-3 text-xs leading-relaxed text-text-primary focus:border-gold focus:outline-none"
                  />
                </label>

                {/* SKILL.md Integration checklist rows matching create_edit_agent */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-text-primary">
                    SKILL.md Integration
                  </span>
                  <div className="flex flex-col gap-2">
                    {(skillsData?.skills || []).map((skill) => {
                      const attached = (editing.skillIds || []).includes(skill.id);
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          onClick={() => {
                            const curr = editing.skillIds || [];
                            const next = attached
                              ? curr.filter((id) => id !== skill.id)
                              : [...curr, skill.id];
                            setEditing({ ...editing, skillIds: next });
                          }}
                          className={cn(
                            'flex items-center justify-between rounded border p-3 text-left transition-colors',
                            attached
                              ? 'border-gold bg-gold-soft/35'
                              : 'border-border-hairline bg-bg-canvas hover:border-gold/50',
                          )}
                        >
                          <div className="flex flex-col">
                            <span className="text-xs font-semibold text-text-primary">
                              {skill.name}
                            </span>
                            <span className="font-mono text-[11px] text-text-muted">
                              skills/{skill.slug}/SKILL.md
                            </span>
                          </div>
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                              attached
                                ? 'bg-emerald-500/15 text-status-success'
                                : 'bg-bg-elevated text-text-muted',
                            )}
                          >
                            {attached ? 'Attached' : 'Available'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <footer className="flex items-center justify-between gap-3 border-t border-border-hairline bg-bg-canvas px-6 py-4">
                {editing.id ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(editing as Agent)}
                    className="min-h-[38px] rounded border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-status-danger hover:bg-rose-500 hover:text-white"
                  >
                    Delete Agent
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="min-h-[38px] rounded border border-border-hairline bg-bg-surface px-4 text-xs font-medium text-text-primary hover:bg-bg-interactive"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saveMutation.isPending}
                    className="min-h-[38px] rounded bg-gold px-5 text-xs font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-50"
                  >
                    {saveMutation.isPending ? 'Saving...' : 'Save Agent'}
                  </button>
                </div>
              </footer>
            </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete ${confirmDelete?.name || 'Agent'}?`}
        description="This removes the agent persona from SQLite. Any workspaces referencing it will no longer route tasks to this agent."
        confirmLabel="Delete Agent"
        busy={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) deleteMutation.mutate(confirmDelete.id);
        }}
      />
    </div>
  );
};
