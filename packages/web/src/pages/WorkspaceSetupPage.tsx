import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw, X } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useToast } from '@/components/ui/Toast';
import { ModeAExistingView } from '@/components/workspace/ModeAExistingView';
import { ModeBGreenfieldView } from '@/components/workspace/ModeBGreenfieldView';
import { useTranslation } from '@/i18n/useTranslation';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type {
  GreenfieldBootstrapInput,
  GreenfieldDocBundle,
  ProviderId,
  RepoProfile,
  SuggestedAgent,
} from '@/types/padai';

export const WorkspaceSetupPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const { t } = useTranslation();

  const { data: wsData, isLoading } = useQuery({
    queryKey: ['workspace', id],
    queryFn: () => api.getWorkspace(id!),
    enabled: Boolean(id),
  });

  const { data: byokData } = useQuery({
    queryKey: ['byok'],
    queryFn: () => api.listByok(),
  });

  const [profile, setProfile] = useState<RepoProfile | null>(null);
  const [suggestedAgents, setSuggestedAgents] = useState<SuggestedAgent[]>([]);
  const [selectedSlugs, setSelectedSlugs] = useState<Set<string>>(new Set());

  // Mode B (greenfield) state
  const [greenfieldBundle, setGreenfieldBundle] = useState<GreenfieldDocBundle | null>(null);
  const [docStatuses, setDocStatuses] = useState<Record<string, 'pending' | 'accepted' | 'rejected'>>({});

  // Custom Agent drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customRole, setCustomRole] = useState('');
  const [customColor, setCustomColor] = useState('#A855F7');
  const [customProvider, setCustomProvider] = useState<ProviderId>('anthropic');
  const [customPrompt, setCustomPrompt] = useState(
    'You are a specialized engineer joining the PadAI squad.',
  );

  const scannedIdRef = useRef<string | null>(null);

  const applyScanResult = useCallback(
    (nextProfile: RepoProfile, nextAgents: SuggestedAgent[]) => {
      setProfile(nextProfile);
      setSuggestedAgents(nextAgents);
      setSelectedSlugs(new Set(nextAgents.filter((a) => a.selectedByDefault).map((a) => a.slug)));
    },
    [],
  );

  const scanMutation = useMutation({
    mutationFn: () => api.scanWorkspace(id!),
    onSuccess: (res) => {
      applyScanResult(res.profile, res.suggestedAgents);
      void qc.invalidateQueries({ queryKey: ['workspace', id] });
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  useEffect(() => {
    if (!id || scannedIdRef.current === id) return;
    scannedIdRef.current = id;
    scanMutation.mutate();
  }, [id]);

  const greenfieldMutation = useMutation({
    mutationFn: (payload: GreenfieldBootstrapInput) => api.bootstrapGreenfield(id!, payload),
    onSuccess: (bundle) => {
      setGreenfieldBundle(bundle);
      const initialStatuses: Record<string, 'pending' | 'accepted' | 'rejected'> = {};
      for (const f of bundle.files) initialStatuses[f.path] = 'pending';
      setDocStatuses(initialStatuses);
      setSuggestedAgents(bundle.suggestedAgents);
      setSelectedSlugs(
        new Set(bundle.suggestedAgents.filter((a) => a.selectedByDefault).map((a) => a.slug)),
      );
      pushToast('Blueprint generated — review DiffCards before writing to disk', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const bootstrapAgentsMutation = useMutation({
    mutationFn: async (targetRoute: 'command-center' | 'byok') => {
      const selected = suggestedAgents.filter((a) => selectedSlugs.has(a.slug));
      if (selected.length > 0) {
        await api.bootstrapAgents(id!, selected);
      }
      await api.updateSquad(id!, { stage: targetRoute === 'byok' ? 3 : 4 });
      return targetRoute;
    },
    onSuccess: (targetRoute) => {
      void qc.invalidateQueries({ queryKey: ['workspace', id] });
      void qc.invalidateQueries({ queryKey: ['agents'] });
      navigate(targetRoute === 'byok' ? `/workspace/${id}/byok` : `/workspace/${id}`);
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const approveGreenfieldMutation = useMutation({
    mutationFn: async (targetRoute: 'command-center' | 'byok') => {
      if (greenfieldBundle) {
        const pendingFiles = greenfieldBundle.files
          .filter((f) => (docStatuses[f.path] || 'pending') === 'pending')
          .map((f) => ({ path: f.path, content: f.content }));
        if (pendingFiles.length > 0) {
          await api.applyWorkspaceFiles(id!, pendingFiles);
          const next = { ...docStatuses };
          for (const f of pendingFiles) next[f.path] = 'accepted';
          setDocStatuses(next);
        }
      }
      const selected = suggestedAgents.filter((a) => selectedSlugs.has(a.slug));
      if (selected.length > 0) {
        await api.bootstrapAgents(id!, selected);
      }
      await api.updateSquad(id!, { stage: targetRoute === 'byok' ? 3 : 4 });
      return targetRoute;
    },
    onSuccess: (targetRoute) => {
      void qc.invalidateQueries({ queryKey: ['workspace', id] });
      void qc.invalidateQueries({ queryKey: ['agents'] });
      void qc.invalidateQueries({ queryKey: ['workspace-files', id] });
      navigate(targetRoute === 'byok' ? `/workspace/${id}/byok` : `/workspace/${id}`);
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const createCustomAgentMutation = useMutation({
    mutationFn: async () => {
      const res = await api.createAgent({
        name: customName,
        roleTitle: customRole,
        avatarColor: customColor,
        defaultProvider: customProvider,
        defaultModel:
          customProvider === 'anthropic'
            ? 'claude-sonnet-4-20250514'
            : customProvider === 'google'
              ? 'gemini-2.5-pro'
              : customProvider === 'openai'
                ? 'gpt-4o'
                : 'llama3.2',
        systemPrompt: customPrompt,
        skillIds: wsData?.workspace.squadSkillIds.slice(0, 2) || [],
      });
      const currentIds = wsData?.workspace.squadAgentIds || [];
      await api.updateSquad(id!, { squadAgentIds: [...currentIds, res.agent.id] });
      return res;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['agents'] });
      void qc.invalidateQueries({ queryKey: ['workspace', id] });
      setCustomName('');
      setCustomRole('');
      setDrawerOpen(false);
      pushToast('Custom agent added to squad', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const handleToggleAgent = useCallback((slug: string) => {
    setSelectedSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }, []);

  const handleUpdatePrompt = useCallback((slug: string, nextPrompt: string) => {
    setSuggestedAgents((prev) =>
      prev.map((a) => (a.slug === slug ? { ...a, systemPrompt: nextPrompt } : a)),
    );
  }, []);

  const handleDiffAction = useCallback(
    async (filePath: string, action: 'accept' | 'reject') => {
      if (action === 'accept' && greenfieldBundle) {
        const target = greenfieldBundle.files.find((f) => f.path === filePath);
        if (!target) return;
        await api.applyWorkspaceFiles(id!, [{ path: target.path, content: target.content }]);
        pushToast(`Wrote ${filePath}`, 'success');
        setDocStatuses((prev) => ({ ...prev, [filePath]: 'accepted' }));
        void qc.invalidateQueries({ queryKey: ['workspace-files', id] });
      } else {
        setDocStatuses((prev) => ({ ...prev, [filePath]: 'rejected' }));
      }
    },
    [greenfieldBundle, id, pushToast, qc],
  );

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const ws = wsData?.workspace;
  const effectiveMode = useMemo(() => {
    if (profile?.mode) return profile.mode;
    if (ws?.mode === 'greenfield' || ws?.mode === 'existing') return ws.mode;
    return wsData?.scan?.profile?.mode || 'existing';
  }, [profile?.mode, ws?.mode, wsData?.scan?.profile?.mode]);

  if (isLoading || !ws) {
    return <div className="p-8 text-sm text-text-muted">Scanning workspace...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-gold">
            {t('dashboard.setupStageBadge')}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-text-primary">
              {ws.name}
            </h1>
            <span className="rounded-full border border-border-hairline bg-bg-surface px-2.5 py-0.5 font-mono text-[11px] uppercase text-gold">
              {effectiveMode}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-xs text-text-muted">{ws.rootPath}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={scanMutation.isPending}
            onClick={() => scanMutation.mutate()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border-hairline bg-bg-surface px-4 text-xs font-semibold text-text-secondary hover:border-gold/50 hover:text-text-primary disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={cn('h-4 w-4', scanMutation.isPending && 'animate-spin')} />
            <span>{scanMutation.isPending ? t('common.scanning') : t('dashboard.setupRescanBtn')}</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-gold/40 bg-gold-soft px-4 text-xs font-semibold leading-relaxed text-gold hover:bg-gold hover:text-on-gold transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>{t('dashboard.setupCustomAgentBtn')}</span>
          </button>
        </div>
      </div>

      {scanMutation.isPending && !profile ? (
        <div className="mt-6 rounded-xl border border-border-hairline bg-bg-surface p-8 text-center text-sm text-text-muted">
          Inspecting workspace files and mapping specialist squad...
        </div>
      ) : effectiveMode === 'greenfield' ? (
        <ModeBGreenfieldView
          workspaceName={ws.name}
          bundle={greenfieldBundle}
          docStatuses={docStatuses}
          agents={suggestedAgents}
          selectedSlugs={selectedSlugs}
          generating={greenfieldMutation.isPending}
          submitting={approveGreenfieldMutation.isPending}
          anyByokReady={Boolean(byokData?.anyReady)}
          onGenerate={(input) => greenfieldMutation.mutate(input)}
          onDiffAction={handleDiffAction}
          onToggleAgent={handleToggleAgent}
          onUpdatePrompt={handleUpdatePrompt}
          onBack={() => navigate('/workspace')}
          onConfigureByok={() => approveGreenfieldMutation.mutate('byok')}
          onApproveAndLaunch={() => approveGreenfieldMutation.mutate('command-center')}
        />
      ) : (
        <ModeAExistingView
          profile={
            profile || {
              mode: 'existing',
              languages: [],
              frameworks: ws.techStack,
              databases: [],
              testRunners: [],
              packageManager: 'unknown',
              hasExistingAgentDocs: false,
              detectedFiles: [],
            }
          }
          agents={suggestedAgents}
          selectedSlugs={selectedSlugs}
          scanning={scanMutation.isPending}
          submitting={bootstrapAgentsMutation.isPending}
          anyByokReady={Boolean(byokData?.anyReady)}
          onRescan={() => scanMutation.mutate()}
          onToggleAgent={handleToggleAgent}
          onUpdatePrompt={handleUpdatePrompt}
          onBack={() => navigate('/workspace')}
          onConfigureByok={() => bootstrapAgentsMutation.mutate('byok')}
          onSubmit={() => bootstrapAgentsMutation.mutate('command-center')}
        />
      )}

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col border-l border-border-hairline bg-bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border-hairline px-5 py-4">
              <h2 className="font-[var(--font-display)] text-lg font-semibold text-text-primary">
                Create Custom Agent
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded p-1 text-text-muted hover:bg-bg-interactive"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                createCustomAgentMutation.mutate();
              }}
              className="flex-1 space-y-4 overflow-y-auto p-5"
            >
              <label className="block text-xs font-medium text-text-secondary">
                Agent Name
                <input
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g., Vela"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-border-hairline bg-bg-elevated px-3 text-sm text-text-primary"
                />
              </label>

              <label className="block text-xs font-medium text-text-secondary">
                Role Title
                <input
                  required
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value)}
                  placeholder="e.g., Performance & SQL Tuner"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-border-hairline bg-bg-elevated px-3 text-sm text-text-primary"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-text-secondary">
                  Provider
                  <select
                    value={customProvider}
                    onChange={(e) => setCustomProvider(e.target.value as ProviderId)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-border-hairline bg-bg-elevated px-2.5 text-xs text-text-primary"
                  >
                    <option value="anthropic">Claude</option>
                    <option value="google">Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="ollama">Ollama</option>
                  </select>
                </label>

                <label className="block text-xs font-medium text-text-secondary">
                  Avatar Hex
                  <input
                    type="color"
                    value={customColor}
                    onChange={(e) => setCustomColor(e.target.value)}
                    className="mt-1 h-[40px] w-full cursor-pointer rounded-lg border border-border-hairline bg-bg-elevated p-1"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-text-secondary">
                System Prompt
                <textarea
                  required
                  rows={5}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-hairline bg-bg-elevated p-3 text-xs text-text-primary"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="min-h-[40px] rounded-lg border border-border-hairline px-4 text-xs text-text-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createCustomAgentMutation.isPending}
                  className="min-h-[40px] rounded-lg bg-gold px-4 text-xs font-semibold text-on-gold"
                >
                  Add to Squad
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
