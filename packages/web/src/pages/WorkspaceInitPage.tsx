import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Folder,
  FolderOpen,
  GitBranch,
  HardDrive,
  Search,
  Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { QueryErrorState } from '@/components/ui/QueryStates';
import { SeoHead } from '@/components/SeoHead';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { useTranslation } from '@/i18n/useTranslation';
import { getSiteUrl, ROUTE_SEO, WIKIDATA_ENTITIES } from '@/seo/catalog';
import type { Workspace } from '@/types/padai';

export const WorkspaceInitPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const { t, language } = useTranslation();
  const seo = ROUTE_SEO.workspace;
  const wsAlternates = useMemo(
    () => [
      { hreflang: 'en', path: seo.enPath },
      { hreflang: 'ta', path: seo.taPath },
      { hreflang: 'x-default', path: seo.enPath },
    ],
    [seo.enPath, seo.taPath],
  );
  const wsJsonLd = useMemo(() => {
    const siteUrl = getSiteUrl();
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'PadAI (படை)',
        url: `${siteUrl}/`,
        inLanguage: ['en', 'ta'],
        potentialAction: {
          '@type': 'SearchAction',
          target: `${siteUrl}/docs?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'PadAI (படை)',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Windows, macOS, Linux',
        license: 'https://opensource.org/licenses/MIT',
        inLanguage: ['en', 'ta'],
        description: seo.description[language],
        about: [
          WIKIDATA_ENTITIES.multiAgentSystem,
          WIKIDATA_ENTITIES.largeLanguageModel,
          WIKIDATA_ENTITIES.sqlite,
          WIKIDATA_ENTITIES.tamilLanguage,
        ],
      },
    ];
  }, [language, seo.description]);

  const [localPath, setLocalPath] = useState('');
  const [gitUrl, setGitUrl] = useState('');
  const [parentDir, setParentDir] = useState('');
  const [cloneLogs, setCloneLogs] = useState<string[]>([]);
  const [cloneProgress, setCloneProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pickerTarget, setPickerTarget] = useState<'local' | 'cloneParent' | null>(null);
  const [browsePath, setBrowsePath] = useState<string | undefined>(undefined);
  const [confirmRemoveWs, setConfirmRemoveWs] = useState<Workspace | null>(null);
  const [wsSearch, setWsSearch] = useState('');

  const {
    data: wsList,
    isError: wsListError,
    error: wsListErrObj,
    refetch: refetchWsList,
  } = useQuery({
    queryKey: ['workspaces'],
    queryFn: api.listWorkspaces,
  });

  const { data: agentsData } = useQuery({
    queryKey: ['agents'],
    queryFn: () => api.listAgents(),
  });

  const { data: dirListing } = useQuery({
    queryKey: ['browse-dirs', browsePath],
    queryFn: () => api.browseDirs(browsePath),
    enabled: pickerTarget !== null,
  });

  useEffect(() => {
    if (dirListing?.currentPath && !parentDir) {
      setParentDir(dirListing.currentPath);
    }
  }, [dirListing?.currentPath, parentDir]);

  const initMutation = useMutation({
    mutationFn: api.initWorkspace,
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['workspaces'] });
      navigate(`/workspace/${res.workspace.id}/setup`);
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
    },
  });

  const deleteWsMutation = useMutation({
    mutationFn: api.deleteWorkspace,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspaces'] });
      pushToast('Workspace removed from PadAI', 'info');
      setConfirmRemoveWs(null);
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const handleOpenLocal = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!localPath.trim()) return;
    initMutation.mutate({ mode: 'local', localPath: localPath.trim() });
  };

  const handleCloneRepo = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!gitUrl.trim() || !parentDir.trim()) return;

    const cloneId = crypto.randomUUID();
    setCloneLogs(['Starting git clone --progress...']);
    setCloneProgress(5);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          cloneId?: string;
          progress?: number;
          message?: string;
          error?: string;
        };
        if (msg.cloneId !== cloneId) return;
        if (msg.type === 'clone:progress') {
          if (typeof msg.progress === 'number') setCloneProgress(msg.progress);
          if (msg.message) setCloneLogs((prev) => [...prev.slice(-8), msg.message!]);
        } else if (msg.type === 'clone:error') {
          setCloneLogs((prev) => [...prev, `Error: ${msg.error || 'Clone failed'}`]);
        }
      } catch {
        // ignore
      }
    };

    initMutation.mutate(
      {
        mode: 'clone',
        gitUrl: gitUrl.trim(),
        parentDir: parentDir.trim(),
        cloneId,
      },
      {
        onSettled: () => ws.close(),
      },
    );
  };

  const previewAgents = (agentsData?.agents || []).slice(0, 4);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
      <SeoHead
        title={seo.title[language]}
        description={seo.description[language]}
        canonicalPath={language === 'ta' ? seo.taPath : seo.enPath}
        locale={language}
        alternates={wsAlternates}
        mdMirrorPath={seo.mdPath}
        jsonLd={wsJsonLd}
      />
      {/* Centered Hero matching squad_launcher */}
      <section className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-border-hairline bg-bg-surface px-3 py-1">
          <span className="h-2 w-2 rounded-full bg-status-success" />
          <span className="text-[11px] font-semibold leading-relaxed text-text-secondary">
            {t('dashboard.stageOneBadge')}
          </span>
        </div>

        <h1 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold leading-snug tracking-tight text-text-primary">
          {t('dashboard.welcomeHeadline')}
        </h1>
        <p className="text-xs sm:text-sm leading-relaxed text-text-secondary">
          {t('dashboard.welcomeSubtext')}
        </p>


        {/* Squad Avatar Preview Strip */}
        {previewAgents.length > 0 && (
          <div className="mt-1 flex items-center gap-3 rounded-full border border-border-hairline bg-bg-surface px-3.5 py-1.5">
            <div className="flex -space-x-2">
              {previewAgents.map((a) => (
                <div
                  key={a.id}
                  title={`${a.name} — ${a.roleTitle}`}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-slate-950 ring-2 ring-bg-surface"
                  style={{ backgroundColor: a.avatarColor }}
                >
                  {a.name.slice(0, 2).toUpperCase()}
                </div>
              ))}
            </div>
            <span className="font-mono text-[11px] text-text-secondary">
              {previewAgents.map((a) => a.name).join(' • ')}
            </span>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-status-danger">
          {errorMsg}
        </div>
      )}

      {/* Two Primary Action Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Card 1: Open Local Folder */}
        <form
          onSubmit={handleOpenLocal}
          className="flex flex-col justify-between gap-5 rounded-lg border border-gold/60 bg-bg-surface p-5 transition-colors hover:bg-bg-elevated/70"
        >
          <div className="flex flex-col gap-4">
            <header className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-gold/40 bg-gold-soft text-gold">
                  <FolderOpen className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-[var(--font-display)] text-base font-semibold leading-relaxed text-text-primary">
                    {t('dashboard.openLocalTab')}
                  </h2>
                  <p className="text-xs leading-relaxed text-text-secondary">
                    {t('dashboard.localPathLabel')}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-[11px] font-semibold text-gold">
                Recommended
              </span>
            </header>

            <div className="flex flex-wrap gap-1.5 border-y border-border-subtle py-2.5 font-mono text-[11px] text-text-secondary">
              <span className="rounded border border-border-hairline bg-bg-canvas px-2 py-0.5">
                chokidar watch
              </span>
              <span className="rounded border border-border-hairline bg-bg-canvas px-2 py-0.5">
                simple-git status
              </span>
              <span className="rounded border border-border-hairline bg-bg-canvas px-2 py-0.5">
                scanner.ts
              </span>
            </div>

            <label className="block text-xs font-medium leading-relaxed text-text-secondary">
              {t('dashboard.localPathLabel')}
              <div className="mt-1.5 flex gap-2">
                <input
                  required
                  value={localPath}
                  onChange={(e) => setLocalPath(e.target.value)}
                  placeholder={t('dashboard.localPathPlaceholder')}
                  className="min-h-[42px] flex-1 rounded border border-border-hairline bg-bg-canvas px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setBrowsePath(localPath || undefined);
                    setPickerTarget('local');
                  }}
                  className="min-h-[42px] rounded border border-border-hairline bg-bg-elevated px-3 text-xs font-medium leading-relaxed text-text-primary hover:border-gold"
                >
                  {t('dashboard.browseFolder')}
                </button>
              </div>
            </label>
          </div>

          <button
            type="submit"
            disabled={initMutation.isPending}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded bg-gold px-4 text-sm font-semibold leading-relaxed text-on-gold hover:bg-gold-hover disabled:opacity-50 transition-colors"
          >
            <span>{initMutation.isPending ? t('common.scanning') : t('dashboard.openLocalBtn')}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {/* Card 2: Clone GitHub Repository */}
        <form
          onSubmit={handleCloneRepo}
          className="flex flex-col justify-between gap-5 rounded-lg border border-border-hairline bg-bg-surface p-5 transition-colors hover:border-gold/50"
        >
          <div className="flex flex-col gap-4">
            <header className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-400/40 bg-sky-500/15 text-sky-accent">
                  <GitBranch className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-[var(--font-display)] text-base font-semibold text-text-primary">
                    Clone GitHub Repository
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Real-time <code className="font-mono">git clone --progress</code> stream
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-border-hairline bg-bg-elevated px-2.5 py-0.5 font-mono text-[11px] text-text-muted">
                HTTPS / SSH
              </span>
            </header>

            <div className="space-y-3 border-t border-border-subtle pt-3">
              <label className="block text-xs font-medium text-text-secondary">
                Git Repository URL
                <input
                  required
                  value={gitUrl}
                  onChange={(e) => setGitUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo.git"
                  className="mt-1.5 min-h-[42px] w-full rounded border border-border-hairline bg-bg-canvas px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-text-secondary">
                Parent Directory
                <div className="mt-1.5 flex gap-2">
                  <input
                    required
                    value={parentDir}
                    onChange={(e) => setParentDir(e.target.value)}
                    placeholder="F:\Projects"
                    className="min-h-[42px] flex-1 rounded border border-border-hairline bg-bg-canvas px-3 font-mono text-xs text-text-primary focus:border-gold focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setBrowsePath(parentDir || undefined);
                      setPickerTarget('cloneParent');
                    }}
                    className="min-h-[42px] rounded border border-border-hairline bg-bg-elevated px-3 text-xs font-medium text-text-primary hover:border-gold"
                  >
                    Browse
                  </button>
                </div>
              </label>

              {cloneLogs.length > 0 && (
                <div className="rounded border border-border-hairline bg-bg-terminal p-2.5">
                  <div className="mb-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-gold transition-all"
                      style={{ width: `${Math.min(100, Math.max(5, cloneProgress))}%` }}
                    />
                  </div>
                  <div className="max-h-20 overflow-y-auto font-mono text-[11px] text-slate-300 tabular-nums">
                    {cloneLogs.map((l, i) => (
                      <div key={i}>{l}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={initMutation.isPending}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded border border-gold/50 bg-gold-soft px-4 text-sm font-semibold text-gold hover:bg-gold hover:text-on-gold disabled:opacity-50 transition-colors"
          >
            <span>{initMutation.isPending ? 'Cloning...' : 'Clone & Scan Repository'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Recent Workspaces */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2 className="font-[var(--font-display)] text-sm font-semibold uppercase tracking-wider text-text-muted">
              {t('dashboard.recentWorkspaces')}
            </h2>
            <span className="font-mono text-xs text-text-muted tabular-nums">
              {t('dashboard.indexedCount', { count: (wsList?.workspaces || []).length })}
            </span>
          </div>

          {(wsList?.workspaces || []).length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <input
                value={wsSearch}
                onChange={(e) => setWsSearch(e.target.value)}
                placeholder={t('dashboard.filterWorkspacesPlaceholder')}
                className="w-full rounded-lg border border-border-hairline bg-bg-surface py-1.5 pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:border-gold focus:outline-none"
              />
            </div>
          )}
        </div>

        {wsListError ? (
          <div className="mt-3">
            <QueryErrorState
              title={t('errors.unableToLoadRecentWorkspaces')}
              error={wsListErrObj}
              onRetry={() => refetchWsList()}
            />
          </div>
        ) : (wsList?.workspaces || []).length === 0 ? (
          <div className="mt-3 rounded-lg border border-dashed border-border-hairline bg-bg-surface/50 p-8 text-center text-sm leading-relaxed text-text-muted">
            {t('dashboard.noWorkspacesYet')}
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {wsList!.workspaces
              .filter((ws) => {
                const q = wsSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  ws.name.toLowerCase().includes(q) ||
                  ws.rootPath.toLowerCase().includes(q) ||
                  ws.techStack.some((t) => t.toLowerCase().includes(q))
                );
              })
              .map((ws) => (
              <article
                key={ws.id}
                className="flex flex-col justify-between rounded-lg border border-border-hairline bg-bg-surface p-4 hover:border-gold/50 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-text-primary">{ws.name}</h3>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-text-muted">
                        {ws.rootPath}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveWs(ws)}
                      className="rounded p-1.5 text-text-muted hover:bg-rose-500/10 hover:text-status-danger"
                      title="Remove workspace"
                      aria-label={`Remove ${ws.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {ws.techStack.slice(0, 5).map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-border-hairline bg-bg-canvas px-2 py-0.5 font-mono text-[10px] text-text-secondary"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-border-subtle pt-3">
                  <button
                    type="button"
                    onClick={() => navigate(`/workspace/${ws.id}`)}
                    className="flex-1 min-h-[36px] rounded bg-bg-elevated border border-border-hairline px-3 text-xs font-semibold leading-relaxed text-text-primary hover:border-gold"
                  >
                    {t('dashboard.openWorkspace')}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/workspace/${ws.id}/setup`)}
                    className="min-h-[36px] rounded border border-border-hairline px-3 text-xs leading-relaxed text-text-secondary hover:bg-bg-interactive"
                  >
                    {t('dashboard.setupSquad')}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Local Directory Browser Modal */}
      <Modal
        open={Boolean(pickerTarget)}
        onClose={() => setPickerTarget(null)}
        title={t('dashboard.folderPickerTitle')}
        icon={<HardDrive className="h-4 w-4 text-gold" />}
        maxWidthClass="max-w-lg"
      >
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-border-subtle bg-bg-canvas px-4 py-2 font-mono text-xs text-text-secondary">
            <div>{dirListing?.currentPath || 'Loading...'}</div>
            {(dirListing?.drives || []).length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {dirListing!.drives!.map((drv) => (
                  <button
                    key={drv}
                    type="button"
                    onClick={() => setBrowsePath(drv)}
                    className="rounded border border-border-hairline bg-bg-elevated px-2 py-0.5 font-mono text-[11px] text-text-primary hover:border-gold hover:text-gold"
                  >
                    {drv}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="max-h-72 flex-1 overflow-y-auto p-2">
            {dirListing?.parentPath && (
              <button
                type="button"
                onClick={() => setBrowsePath(dirListing.parentPath!)}
                className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs font-medium text-text-secondary hover:bg-bg-interactive"
              >
                <Folder className="h-4 w-4 text-text-muted" />
                <span>.. (Parent Directory)</span>
              </button>
            )}
            {(dirListing?.directories || []).map((dir) => (
              <button
                key={dir.path}
                type="button"
                onClick={() => setBrowsePath(dir.path)}
                className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs text-text-primary hover:bg-bg-interactive"
              >
                <Folder className="h-4 w-4 text-gold" />
                <span className="truncate">{dir.name}</span>
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-border-hairline bg-bg-canvas p-3">
            <button
              type="button"
              onClick={() => setPickerTarget(null)}
              className="min-h-[38px] rounded border border-border-hairline px-3 text-xs text-text-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (dirListing?.currentPath) {
                  if (pickerTarget === 'local') setLocalPath(dirListing.currentPath);
                  else setParentDir(dirListing.currentPath);
                }
                setPickerTarget(null);
              }}
              className="min-h-[38px] rounded bg-gold px-4 text-xs font-semibold text-on-gold hover:bg-gold-hover"
            >
              Use This Folder
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmRemoveWs)}
        title={`Remove "${confirmRemoveWs?.name || 'Workspace'}"?`}
        description="This removes the workspace entry and its saved PadAI chat history from SQLite. Your local folder on disk is not touched."
        confirmLabel="Remove Workspace"
        busy={deleteWsMutation.isPending}
        onCancel={() => setConfirmRemoveWs(null)}
        onConfirm={() => {
          if (confirmRemoveWs) deleteWsMutation.mutate(confirmRemoveWs.id);
        }}
      />
    </div>
  );
};
