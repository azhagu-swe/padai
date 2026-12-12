import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, QueryErrorState } from '@/components/ui/QueryStates';
import { SeoHead } from '@/components/SeoHead';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/utils';
import { getSiteUrl, ROUTE_SEO } from '@/seo/catalog';
import type { Skill } from '@/types/padai';

const ALL_TOOLS = ['fs_read', 'fs_write', 'terminal', 'git'] as const;

function renderSimpleMarkdown(md: string): React.ReactNode {
  return md.split('\n').map((line, i) => {
    if (line.startsWith('### ')) {
      return (
        <h4 key={i} className="mt-3 mb-1 text-sm font-semibold text-gold">
          {line.slice(4)}
        </h4>
      );
    }
    if (line.startsWith('## ')) {
      return (
        <h3 key={i} className="mt-4 mb-1.5 text-base font-semibold text-text-primary">
          {line.slice(3)}
        </h3>
      );
    }
    if (line.startsWith('# ')) {
      return (
        <h2 key={i} className="mt-2 mb-2 text-lg font-bold text-text-primary">
          {line.slice(2)}
        </h2>
      );
    }
    if (line.startsWith('- ')) {
      return (
        <li key={i} className="ml-4 list-disc text-xs leading-6 text-text-secondary">
          {line.slice(2)}
        </li>
      );
    }
    if (!line.trim()) return <div key={i} className="h-2" />;
    return (
      <p key={i} className="text-xs leading-6 text-text-secondary">
        {line}
      </p>
    );
  });
}

export const SkillsPage: React.FC = () => {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const { t, language } = useTranslation();
  const seo = ROUTE_SEO.skills;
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
  const [toolFilter, setToolFilter] = useState<string>('all');
  const [editing, setEditing] = useState<Partial<Skill> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Skill | null>(null);
  const [mdTab, setMdTab] = useState<'edit' | 'preview'>('edit');
  const [patternsText, setPatternsText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['skills'],
    queryFn: () => api.listSkills(),
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: Partial<Skill>) => {
      if (payload.id) return api.updateSkill(payload.id, payload);
      return api.createSkill(payload);
    },
    onSuccess: (_res, payload) => {
      void qc.invalidateQueries({ queryKey: ['skills'] });
      pushToast(payload.id ? 'Skill updated' : 'Skill created', 'success');
      setEditing(null);
      setFormError(null);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteSkill(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['skills'] });
      pushToast('Skill deleted', 'info');
      setConfirmDelete(null);
      setEditing(null);
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const allSkills = data?.skills || [];
  const filtered = useMemo(() => {
    return allSkills.filter((s) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q);
      const matchesTool = toolFilter === 'all' || s.allowedTools.includes(toolFilter);
      return matchesSearch && matchesTool;
    });
  }, [allSkills, search, toolFilter]);

  const openCreate = () => {
    setFormError(null);
    setMdTab('edit');
    setPatternsText('*.ts, *.tsx');
    setEditing({
      name: '',
      slug: '',
      description: '',
      allowedTools: ['fs_read', 'fs_write'],
      instructionsMd: '# New Skill\n\n## Objective\nDescribe what this skill teaches an agent.',
    });
  };

  const openEdit = (skill: Skill) => {
    setFormError(null);
    setMdTab('edit');
    setPatternsText(skill.triggerPatterns.join(', '));
    setEditing({ ...skill });
  };

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const triggerPatterns = patternsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    saveMutation.mutate({ ...editing, triggerPatterns });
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
      {/* Top App Bar matching skill_directory */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border-hairline bg-bg-surface px-4 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-text-primary truncate">
            Skill Directory
          </h1>
          <span className="hidden sm:inline-flex rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-0.5 font-mono text-xs text-text-secondary tabular-nums">
            {allSkills.length} SKILL.md playbooks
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

      {/* Search & Filter Bar */}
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
          <button
            type="button"
            onClick={() => setToolFilter('all')}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              toolFilter === 'all'
                ? 'border-gold bg-gold-soft text-gold'
                : 'border-border-hairline bg-bg-surface text-text-secondary hover:text-text-primary',
            )}
          >
            All Playbooks ({allSkills.length})
          </button>
          {ALL_TOOLS.map((tool) => (
            <button
              key={tool}
              type="button"
              onClick={() => setToolFilter(tool)}
              className={cn(
                'rounded-full border px-3 py-1 font-mono text-xs transition-colors',
                toolFilter === tool
                  ? 'border-gold bg-gold-soft text-gold'
                  : 'border-border-hairline bg-bg-surface text-text-secondary hover:text-text-primary',
              )}
            >
              {tool}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
        {isLoading ? (
          <div className="h-64 animate-pulse rounded-lg border border-border-hairline bg-bg-surface" />
        ) : isError ? (
          <QueryErrorState title="Unable to load skills" error={error} onRetry={() => refetch()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching skills"
            description={
              search || toolFilter !== 'all'
                ? 'Try clearing your search or tool filter.'
                : 'Create your first SKILL.md playbook.'
            }
            actionLabel={search || toolFilter !== 'all' ? 'Reset filters' : 'Create Skill'}
            onAction={() => {
              if (search || toolFilter !== 'all') {
                setSearch('');
                setToolFilter('all');
              } else {
                openCreate();
              }
            }}
          />
        ) : (
          <>
            {/* Mobile Stacked Cards (< 640px) */}
            <div className="grid grid-cols-1 gap-3 sm:hidden">
              {filtered.map((skill) => (
                <article
                  key={skill.id}
                  className="flex flex-col gap-3 rounded-lg border border-border-hairline bg-bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-soft text-gold">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold text-text-primary">{skill.name}</h2>
                        <p className="font-mono text-[11px] text-text-muted">{skill.slug}</p>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-text-secondary">{skill.description}</p>
                  <div className="flex flex-wrap gap-1">
                    {skill.allowedTools.map((t) => (
                      <span
                        key={t}
                        className="rounded-full border border-gold/25 bg-gold-soft px-2 py-0.5 font-mono text-[10px] text-gold"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2 border-t border-border-subtle pt-2.5">
                    <button
                      type="button"
                      onClick={() => openEdit(skill)}
                      className="min-h-[36px] rounded border border-border-hairline bg-bg-elevated px-3 text-xs font-medium text-text-primary"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(skill)}
                      className="min-h-[36px] rounded border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-medium text-status-danger"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Dense Skill Table (>= 640px matching skill_directory) */}
            <div className="hidden sm:block overflow-x-auto rounded-lg border border-border-hairline bg-bg-surface">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-border-hairline bg-bg-elevated">
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Skill Name
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Description
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Triggers
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Allowed Tools
                    </th>
                    <th className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {filtered.map((skill) => (
                    <tr
                      key={skill.id}
                      className="transition-colors hover:bg-bg-interactive/60"
                    >
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-text-primary">
                            {skill.name}
                          </span>
                          <span className="font-mono text-[11px] text-text-muted">
                            skills/{skill.slug}/SKILL.md
                          </span>
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3.5 align-top text-text-secondary">
                        {skill.description}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap gap-1">
                          {skill.triggerPatterns.slice(0, 3).map((pat) => (
                            <span
                              key={pat}
                              className="rounded border border-border-hairline bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-text-secondary"
                            >
                              {pat}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap gap-1">
                          {skill.allowedTools.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-status-success"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(skill)}
                            className="inline-flex items-center gap-1 rounded border border-border-hairline bg-bg-canvas px-2.5 py-1 text-xs font-medium text-text-primary hover:border-gold"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(skill)}
                            className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-status-danger hover:bg-rose-500 hover:text-white"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Skill Modal matching create_edit_skill */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit Skill: ${editing.name}` : 'Create Skill'}
        subtitle={`skills/${editing?.slug || 'new-skill'}/SKILL.md`}
        maxWidthClass="max-w-4xl"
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
                    <span>Skill Name</span>
                    <input
                      required
                      value={editing.name || ''}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 text-sm text-text-primary focus:border-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-text-primary">
                    <span>Slug</span>
                    <input
                      value={editing.slug || ''}
                      onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                      placeholder="auto-generated-from-name"
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                    <span>Trigger Patterns (comma-separated)</span>
                    <input
                      value={patternsText}
                      onChange={(e) => setPatternsText(e.target.value)}
                      placeholder="*.tsx, package.json, Dockerfile"
                      className="min-h-[40px] rounded border border-border-hairline bg-bg-canvas px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                    />
                  </label>
                </div>

                {/* Terminal-framed SKILL.md Editor */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-text-primary">
                      SKILL.md Playbook Steps
                    </span>
                    <span className="font-mono text-[11px] text-text-muted">Markdown • UTF-8</span>
                  </div>

                  <div className="overflow-hidden rounded border border-border-hairline bg-bg-terminal">
                    <div className="flex items-center justify-between border-b border-border-hairline bg-bg-canvas px-3.5 py-2 font-mono text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMdTab('edit')}
                          className={cn(
                            'rounded px-2 py-0.5 text-xs',
                            mdTab === 'edit'
                              ? 'bg-gold-soft text-gold'
                              : 'text-text-secondary hover:text-text-primary',
                          )}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setMdTab('preview')}
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs',
                            mdTab === 'preview'
                              ? 'bg-gold-soft text-gold'
                              : 'text-text-secondary hover:text-text-primary',
                          )}
                        >
                          <Eye className="h-3 w-3" />
                          <span>Preview</span>
                        </button>
                      </div>
                      <span className="text-status-success">Valid SKILL.md</span>
                    </div>

                    {mdTab === 'edit' ? (
                      <textarea
                        required
                        rows={8}
                        value={editing.instructionsMd || ''}
                        onChange={(e) => setEditing({ ...editing, instructionsMd: e.target.value })}
                        className="w-full border-0 bg-bg-terminal p-4 font-mono text-xs leading-relaxed text-slate-200 focus:outline-none"
                      />
                    ) : (
                      <div className="min-h-[192px] bg-bg-surface p-4">
                        {renderSimpleMarkdown(editing.instructionsMd || '')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Allowed Tools Toggle Cards */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-text-primary">Allowed Tools</span>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {ALL_TOOLS.map((tool) => {
                      const active = (editing.allowedTools || []).includes(tool);
                      return (
                        <button
                          key={tool}
                          type="button"
                          onClick={() => {
                            const current = editing.allowedTools || [];
                            const next = active
                              ? current.filter((t) => t !== tool)
                              : [...current, tool];
                            setEditing({ ...editing, allowedTools: next });
                          }}
                          className={cn(
                            'flex items-center justify-between rounded border p-3 text-left transition-colors',
                            active
                              ? 'border-gold bg-gold-soft/40'
                              : 'border-border-hairline bg-bg-canvas hover:border-gold/50',
                          )}
                        >
                          <div className="flex flex-col">
                            <span className="font-mono text-xs font-semibold text-text-primary">
                              {tool}
                            </span>
                            <span
                              className={cn(
                                'font-mono text-[10px]',
                                active ? 'text-status-success' : 'text-text-muted',
                              )}
                            >
                              {active ? 'Enabled' : 'Disabled'}
                            </span>
                          </div>
                          <span
                            className={cn(
                              'h-2.5 w-2.5 rounded-full',
                              active ? 'bg-gold' : 'bg-border-hairline',
                            )}
                          />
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
                    onClick={() => setConfirmDelete(editing as Skill)}
                    className="min-h-[38px] rounded border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-status-danger hover:bg-rose-500 hover:text-white"
                  >
                    Delete Skill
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
                    {saveMutation.isPending ? 'Saving...' : 'Save Skill'}
                  </button>
                </div>
              </footer>
            </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete ${confirmDelete?.name || 'Skill'}?`}
        description="This deletes the skill playbook from SQLite permanently."
        confirmLabel="Delete Skill"
        busy={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) deleteMutation.mutate(confirmDelete.id);
        }}
      />
    </div>
  );
};
