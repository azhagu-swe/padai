import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, MessageSquareText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, QueryErrorState } from '@/components/ui/QueryStates';
import { SeoHead } from '@/components/SeoHead';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/utils';
import { getSiteUrl, ROUTE_SEO } from '@/seo/catalog';
import type { PromptTemplate } from '@/types/padai';

const CATEGORIES = ['all', 'architecture', 'frontend', 'backend', 'testing', 'security', 'release'] as const;

export const PromptsPage: React.FC = () => {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const { t, language } = useTranslation();
  const seo = ROUTE_SEO.prompts;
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
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [editing, setEditing] = useState<Partial<PromptTemplate> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PromptTemplate | null>(null);
  const [tagsText, setTagsText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['prompts'],
    queryFn: () => api.listPrompts(),
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: Partial<PromptTemplate>) => {
      if (payload.id) return api.updatePrompt(payload.id, payload);
      return api.createPrompt(payload);
    },
    onSuccess: (_res, payload) => {
      void qc.invalidateQueries({ queryKey: ['prompts'] });
      pushToast(payload.id ? 'Prompt updated' : 'Prompt created', 'success');
      setEditing(null);
      setFormError(null);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => api.duplicatePrompt(id),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['prompts'] });
      pushToast(`Duplicated "${res.prompt.title}"`, 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deletePrompt(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['prompts'] });
      pushToast('Prompt deleted', 'info');
      setConfirmDelete(null);
      setEditing(null);
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const allPrompts = data?.prompts || [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPrompts.filter((p) => {
      const matchesQ =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q));
      const matchesCat = categoryFilter === 'all' || p.category.toLowerCase() === categoryFilter;
      return matchesQ && matchesCat;
    });
  }, [allPrompts, search, categoryFilter]);

  const openCreate = () => {
    setFormError(null);
    setTagsText('squad, workflow');
    setEditing({
      title: '',
      slug: '',
      category: 'architecture',
      description: '',
      content: '@Thalaivan Analyze {{target}} and propose step-by-step changes.',
    });
  };

  const openEdit = (p: PromptTemplate) => {
    setFormError(null);
    setTagsText(p.tags.join(', '));
    setEditing({ ...p });
  };

  const copyContent = async (p: PromptTemplate) => {
    await navigator.clipboard.writeText(p.content).catch(() => {});
    setCopiedId(p.id);
    pushToast(`Copied "${p.title}"`, 'success');
    setTimeout(() => setCopiedId(null), 1500);
  };

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    saveMutation.mutate({ ...editing, tags });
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
      {/* Top App Bar */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border-hairline bg-bg-surface px-4 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-[var(--font-display)] text-lg font-semibold leading-relaxed tracking-tight text-text-primary truncate">
            {t('dashboard.promptsTitle')}
          </h1>
          <span className="hidden sm:inline-flex rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-0.5 font-mono text-xs text-text-secondary tabular-nums">
            {t('common.itemsCount', { count: allPrompts.length })}
          </span>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gold px-3.5 text-xs sm:text-sm font-semibold leading-relaxed text-on-gold hover:bg-gold-hover transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>{t('common.create')}</span>
        </button>
      </div>

      {/* Search & Category Filter Bar */}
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

        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors',
                categoryFilter === cat
                  ? 'border-gold bg-gold-soft text-gold'
                  : 'border-border-hairline bg-bg-surface text-text-secondary hover:text-text-primary',
              )}
            >
              {cat === 'all' ? `All (${allPrompts.length})` : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Prompt Cards Grid */}
      <div className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-56 animate-pulse rounded-lg border border-border-hairline bg-bg-surface" />
            ))}
          </div>
        ) : isError ? (
          <QueryErrorState title="Unable to load prompts" error={error} onRetry={() => refetch()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching prompts"
            description={
              search || categoryFilter !== 'all'
                ? 'Try clearing your search or category filter.'
                : 'Create your first reusable engineering prompt template.'
            }
            actionLabel={search || categoryFilter !== 'all' ? 'Reset filters' : 'Create Prompt'}
            onAction={() => {
              if (search || categoryFilter !== 'all') {
                setSearch('');
                setCategoryFilter('all');
              } else {
                openCreate();
              }
            }}
          />
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="flex h-full flex-col justify-between gap-3 rounded-lg border border-border-hairline bg-bg-surface p-5 transition-colors hover:border-gold/50"
              >
                <div className="flex flex-col gap-3">
                  <header className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-gold">
                        <MessageSquareText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-semibold text-text-primary">
                          {item.title}
                        </h2>
                        <span className="font-mono text-[11px] text-text-muted">/{item.slug}</span>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-0.5 font-mono text-[10px] uppercase text-gold">
                      {item.category}
                    </span>
                  </header>

                  <p className="text-xs leading-relaxed text-text-secondary">{item.description}</p>

                  <pre className="line-clamp-4 overflow-hidden rounded border border-border-hairline bg-bg-terminal p-2.5 font-mono text-[11px] leading-5 text-slate-300 whitespace-pre-wrap">
                    {item.content}
                  </pre>

                  <div className="flex flex-wrap gap-1.5">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-border-hairline bg-bg-canvas px-2 py-0.5 font-mono text-[10px] text-text-muted"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                <footer className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
                  <button
                    type="button"
                    onClick={() => copyContent(item)}
                    className="inline-flex items-center gap-1 rounded border border-border-hairline bg-bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-primary hover:border-gold"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-status-success" />
                        <span className="text-status-success">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => duplicateMutation.mutate(item.id)}
                      className="rounded border border-border-hairline bg-bg-elevated p-1.5 text-text-secondary hover:border-gold hover:text-text-primary"
                      title="Duplicate prompt"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded border border-border-hairline bg-bg-elevated p-1.5 text-text-primary hover:border-gold"
                      title="Edit prompt"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(item)}
                      className="rounded border border-rose-500/40 bg-rose-500/10 p-1.5 text-status-danger hover:bg-rose-500 hover:text-white"
                      title="Delete prompt"
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </footer>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Prompt Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit Prompt: ${editing.title}` : 'Create Prompt Template'}
        subtitle={`prompts/${editing?.slug || 'new-prompt'}`}
        maxWidthClass="max-w-3xl"
      >
        {editing && (
          <form onSubmit={submitForm} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 space-y-4 overflow-y-auto p-6">
                {formError && (
                  <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-status-danger">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                    <span>Prompt Title</span>
                    <input
                      required
                      value={editing.title || ''}
                      onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 text-sm text-text-primary focus:border-gold focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                    <span>Category</span>
                    <select
                      value={editing.category || 'architecture'}
                      onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 text-sm capitalize text-text-primary focus:border-gold focus:outline-none"
                    >
                      {CATEGORIES.filter((c) => c !== 'all').map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                    <span>Description</span>
                    <input
                      required
                      value={editing.description || ''}
                      onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 text-sm text-text-primary focus:border-gold focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                    <span>Tags (comma-separated)</span>
                    <input
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      placeholder="react, api, security"
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                  <span>Prompt Template Content</span>
                  <textarea
                    required
                    rows={8}
                    value={editing.content || ''}
                    onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                    className="rounded border border-border-hairline bg-bg-terminal p-4 font-mono text-xs leading-relaxed text-slate-200 focus:border-gold focus:outline-none"
                  />
                </label>
              </div>

              <footer className="flex items-center justify-between gap-3 border-t border-border-hairline bg-bg-canvas px-6 py-4">
                {editing.id ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(editing as PromptTemplate)}
                    className="min-h-[38px] rounded border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-status-danger hover:bg-rose-500 hover:text-white"
                  >
                    Delete Prompt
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
                    {saveMutation.isPending ? 'Saving...' : 'Save Prompt'}
                  </button>
                </div>
              </footer>
            </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete ${confirmDelete?.title || 'Prompt'}?`}
        description="This removes the prompt template from SQLite permanently."
        confirmLabel="Delete Prompt"
        busy={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) deleteMutation.mutate(confirmDelete.id);
        }}
      />
    </div>
  );
};
