import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, Cpu, Plus, RefreshCw, Sparkles, X } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/useTranslation';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ProviderId } from '@/types/padai';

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

  const { data: agentsData } = useQuery({
    queryKey: ['agents'],
    queryFn: () => api.listAgents(),
  });

  const { data: skillsData } = useQuery({
    queryKey: ['skills'],
    queryFn: () => api.listSkills(),
  });

  const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Custom Agent drawer state
  const [customName, setCustomName] = useState('');
  const [customRole, setCustomRole] = useState('');
  const [customColor, setCustomColor] = useState('#A855F7');
  const [customProvider, setCustomProvider] = useState<ProviderId>('anthropic');
  const [customPrompt, setCustomPrompt] = useState(
    'You are a specialized engineer joining the PadAI squad.',
  );

  useEffect(() => {
    if (!wsData?.workspace) return;
    setSelectedAgents(wsData.workspace.squadAgentIds);
    setSelectedSkills(wsData.workspace.squadSkillIds);
  }, [wsData?.workspace]);

  const rescanMutation = useMutation({
    mutationFn: () => api.rescanWorkspace(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspace', id] });
      pushToast('Repository rescanned', 'success');
    },
    onError: (err: Error) => pushToast(err.message, 'error'),
  });

  const continueMutation = useMutation({
    mutationFn: async (targetStage: 3 | 4 = 3) => {
      await api.updateSquad(id!, {
        squadAgentIds: selectedAgents,
        squadSkillIds: selectedSkills,
        stage: targetStage,
      });
      return targetStage;
    },
    onSuccess: (targetStage) => {
      void qc.invalidateQueries({ queryKey: ['workspace', id] });
      navigate(targetStage === 4 ? `/workspace/${id}` : `/workspace/${id}/byok`);
    },
  });

  const createCustomAgentMutation = useMutation({
    mutationFn: () =>
      api.createAgent({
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
        skillIds: selectedSkills.slice(0, 2),
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['agents'] });
      setSelectedAgents((prev) => [...prev, res.agent.id]);
      setCustomName('');
      setCustomRole('');
      setDrawerOpen(false);
    },
  });

  // Pressing Enter outside inputs advances to Stage 3
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (drawerOpen) {
        if (e.key === 'Escape') setDrawerOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === 'Enter' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'BUTTON') {
        e.preventDefault();
        continueMutation.mutate(3);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, continueMutation]);

  const ws = wsData?.workspace;
  const scan = wsData?.scan;
  const selectedAgentSet = useMemo(() => new Set(selectedAgents), [selectedAgents]);
  const recommendedAgentSet = useMemo(
    () => new Set(scan?.recommendedAgentIds || []),
    [scan?.recommendedAgentIds],
  );
  const selectedSkillSet = useMemo(() => new Set(selectedSkills), [selectedSkills]);

  if (isLoading || !ws) {
    return <div className="p-8 text-sm text-text-muted">Scanning repository...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-gold">
            {t('dashboard.setupStageBadge')}
          </p>
          <h1 className="mt-1 font-[var(--font-display)] text-2xl font-bold tracking-tight text-text-primary">
            {ws.name}
          </h1>
          <p className="mt-0.5 font-mono text-xs text-text-muted">{ws.rootPath}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={rescanMutation.isPending}
            onClick={() => rescanMutation.mutate()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border-hairline bg-bg-surface px-4 text-xs font-semibold text-text-secondary hover:border-gold/50 hover:text-text-primary disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={cn('h-4 w-4', rescanMutation.isPending && 'animate-spin')} />
            <span>{rescanMutation.isPending ? t('common.scanning') : t('dashboard.setupRescanBtn')}</span>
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

      {/* Detected Tech Stack Badges */}
      <section className="mt-6 rounded-xl border border-border-hairline bg-bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
            <Cpu className="h-4 w-4 text-gold" />
            <span>{t('dashboard.setupDetectedStack')}</span>
          </div>
          {scan && (
            <span className="font-mono text-[11px] text-text-muted">
              {scan.summary.fileCount} files • {scan.summary.hasGit ? 'Git repo' : 'Local folder'}
              {scan.summary.packageManager ? ` • ${scan.summary.packageManager}` : ''}
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {ws.techStack.length > 0 ? (
            ws.techStack.map((tech) => (
              <span
                key={tech}
                className="rounded-full border border-gold/30 bg-gold-soft px-3 py-1 font-mono text-xs font-medium text-gold"
              >
                {tech}
              </span>
            ))
          ) : (
            <span className="text-xs text-text-muted">General Repository</span>
          )}
        </div>
      </section>

      {/* Recommended Agents */}
      <section className="mt-6">
        <h2 className="font-[var(--font-display)] text-base font-semibold text-text-primary">
          Recommended Squad Agents
        </h2>
        <p className="mt-0.5 text-xs text-text-secondary">
          Toggle who joins this workspace squad.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(agentsData?.agents || []).map((agent) => {
            const active = selectedAgentSet.has(agent.id);
            const recommended = recommendedAgentSet.has(agent.id);
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() =>
                  setSelectedAgents((prev) =>
                    active ? prev.filter((x) => x !== agent.id) : [...prev, agent.id],
                  )
                }
                className={cn(
                  'flex flex-col justify-between rounded-xl border p-4 text-left transition-all',
                  active
                    ? 'border-gold bg-gold-soft/50'
                    : 'border-border-hairline bg-bg-surface hover:border-text-muted',
                )}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                      style={{ backgroundColor: agent.avatarColor }}
                    >
                      {agent.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-text-primary">{agent.name}</div>
                      <div className="text-[11px] text-text-secondary">{agent.roleTitle}</div>
                    </div>
                  </div>
                  <div
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded border',
                      active ? 'border-gold bg-gold text-on-gold' : 'border-border-hairline',
                    )}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                  </div>
                </div>

                {recommended && (
                  <span className="mt-3 inline-block self-start rounded bg-bg-elevated px-2 py-0.5 font-mono text-[10px] text-status-success">
                    Recommended
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Recommended Skills */}
      <section className="mt-6">
        <h2 className="font-[var(--font-display)] text-base font-semibold text-text-primary">
          Recommended Skills
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(skillsData?.skills || []).map((skill) => {
            const active = selectedSkillSet.has(skill.id);
            return (
              <button
                key={skill.id}
                type="button"
                onClick={() =>
                  setSelectedSkills((prev) =>
                    active ? prev.filter((x) => x !== skill.id) : [...prev, skill.id],
                  )
                }
                className={cn(
                  'flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-all',
                  active
                    ? 'border-gold bg-gold-soft/40'
                    : 'border-border-hairline bg-bg-surface hover:border-text-muted',
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                    <Sparkles className="h-3.5 w-3.5 text-gold shrink-0" />
                    <span className="truncate">{skill.name}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-text-secondary">
                    {skill.description}
                  </p>
                </div>
                <div
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded border',
                    active ? 'border-gold bg-gold text-on-gold' : 'border-border-hairline',
                  )}
                >
                  {active && <Check className="h-3.5 w-3.5" />}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline pt-5">
        <button
          type="button"
          onClick={() => navigate('/workspace')}
          className="min-h-[44px] rounded-lg border border-border-hairline px-4 text-sm text-text-secondary hover:bg-bg-interactive"
        >
          ← Back
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={continueMutation.isPending}
            onClick={() => continueMutation.mutate(4)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border-hairline bg-bg-surface px-4 text-sm font-medium text-text-primary hover:border-gold disabled:opacity-50 transition-colors"
          >
            <span>Skip BYOK &amp; Launch</span>
          </button>

          <button
            type="button"
            disabled={continueMutation.isPending}
            onClick={() => continueMutation.mutate(3)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gold px-5 text-sm font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-50 transition-colors"
          >
            <span>Continue to AI Keys (BYOK)</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Slide-over "+ Create Custom Agent" Drawer */}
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
