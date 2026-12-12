import React, { Suspense, lazy, useMemo } from 'react';
import { History, Sparkles, Terminal as TerminalIcon, X } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/utils';
import type { Agent, Skill, Workspace } from '@/types/padai';

const WebTerminal = lazy(() =>
  import('@/components/WebTerminal').then((m) => ({ default: m.WebTerminal })),
);

interface InspectorPanelProps {
  workspaceId: string;
  workspace?: Workspace;
  inspectorTab: 'inspector' | 'terminal';
  setInspectorTab: (tab: 'inspector' | 'terminal') => void;
  onClose: () => void;
  turnCount: number;
  effectiveTurn: number;
  onSelectTurn: (idx: number) => void;
  tokenTotals: number;
  skills: Skill[];
  squadAgents: Agent[];
  onToggleSkill: (skillId: string) => void;
  onOverrideModel: (payload: { agentId: string; provider: string; model: string }) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = React.memo(({
  workspaceId,
  workspace,
  inspectorTab,
  setInspectorTab,
  onClose,
  turnCount,
  effectiveTurn,
  onSelectTurn,
  tokenTotals,
  skills,
  squadAgents,
  onToggleSkill,
  onOverrideModel,
}) => {
  const { t } = useTranslation();
  const enabledSkillSet = useMemo(
    () => new Set(workspace?.squadSkillIds || []),
    [workspace?.squadSkillIds],
  );
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border-hairline bg-bg-surface px-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setInspectorTab('inspector')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium',
              inspectorTab === 'inspector'
                ? 'border border-gold/40 bg-gold-soft text-gold'
                : 'text-text-secondary hover:bg-bg-interactive hover:text-text-primary',
            )}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t('dashboard.inspectorTab')}</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('terminal')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium',
              inspectorTab === 'terminal'
                ? 'border border-gold/40 bg-gold-soft text-gold'
                : 'text-text-secondary hover:bg-bg-interactive hover:text-text-primary',
            )}
          >
            <TerminalIcon className="h-3.5 w-3.5" />
            <span>{t('dashboard.terminalTab')}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={t('dashboard.collapseInspector')}
          title={t('dashboard.collapseInspector')}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-bg-interactive hover:text-text-primary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      {/* Time-Travel Turn Scrubber */}
      <div className="flex items-center justify-between gap-2 border-b border-border-hairline bg-bg-canvas px-3 py-2">
        <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
          <History className="h-3.5 w-3.5 text-gold" />
          <span className="text-text-primary">
            {t('dashboard.turnIndicator', {
              current: turnCount > 0 ? effectiveTurn + 1 : 0,
              total: turnCount,
            })}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={turnCount === 0 || effectiveTurn <= 0}
            onClick={() => onSelectTurn(Math.max(0, effectiveTurn - 1))}
            className="rounded border border-border-hairline bg-bg-surface px-2 py-0.5 text-[11px] text-text-secondary hover:text-text-primary disabled:opacity-40"
          >
            {t('common.prev')}
          </button>
          <button
            type="button"
            disabled={turnCount === 0 || effectiveTurn >= turnCount - 1}
            onClick={() => onSelectTurn(Math.min(turnCount - 1, effectiveTurn + 1))}
            className="rounded border border-border-hairline bg-bg-surface px-2 py-0.5 text-[11px] text-text-secondary hover:text-text-primary disabled:opacity-40"
          >
            {t('common.next')}
          </button>
        </div>
      </div>

      {inspectorTab === 'inspector' ? (
        <div className="flex-1 space-y-5 overflow-y-auto p-3.5">
          <div className="rounded border border-border-hairline bg-bg-elevated p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              {t('dashboard.channelTokenUsage')}
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-gold tabular-nums">
              {tokenTotals.toLocaleString()}{' '}
              <span className="text-xs font-normal text-text-muted">{t('dashboard.tokensUnit')}</span>
            </div>
          </div>

          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              {t('dashboard.activeSkillsLabel')}
            </h3>
            <div className="mt-2 space-y-1.5">
              {skills.map((skill) => {
                const enabled = enabledSkillSet.has(skill.id);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => onToggleSkill(skill.id)}
                    aria-pressed={Boolean(enabled)}
                    className={cn(
                      'flex w-full items-center justify-between rounded border px-2.5 py-2 text-left text-xs transition-colors',
                      enabled
                        ? 'border-gold/40 bg-gold-soft/50 text-text-primary'
                        : 'border-border-hairline bg-bg-elevated text-text-muted',
                    )}
                  >
                    <span className="truncate font-medium">{skill.name}</span>
                    <span
                      className={cn(
                        'ml-2 font-mono text-[10px]',
                        enabled ? 'text-status-success' : 'text-text-muted',
                      )}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              {t('dashboard.modelOverridesLabel')}
            </h3>
            <div className="mt-2 space-y-2">
              {squadAgents.map((agent) => {
                const ov = workspace?.agentModelOverrides?.[agent.id];
                const currentProv = ov?.provider || agent.defaultProvider;
                const currentModel = ov?.model || agent.defaultModel;
                return (
                  <div
                    key={agent.id}
                    className="rounded border border-border-hairline bg-bg-elevated p-2.5"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-text-primary">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: agent.avatarColor }}
                      />
                      <span>{agent.name}</span>
                    </div>
                    <div className="mt-1.5 flex gap-1.5">
                      <select
                        aria-label={`${agent.name} provider`}
                        value={currentProv}
                        onChange={(e) =>
                          onOverrideModel({
                            agentId: agent.id,
                            provider: e.target.value,
                            model:
                              e.target.value === 'anthropic'
                                ? 'claude-sonnet-4-20250514'
                                : e.target.value === 'google'
                                  ? 'gemini-2.5-pro'
                                  : e.target.value === 'openai'
                                    ? 'gpt-4o'
                                    : 'llama3.2',
                          })
                        }
                        className="w-24 rounded border border-border-hairline bg-bg-surface px-1.5 py-1 text-[11px] text-text-primary"
                      >
                        <option value="anthropic">Claude</option>
                        <option value="google">Gemini</option>
                        <option value="openai">OpenAI</option>
                        <option value="ollama">Ollama</option>
                      </select>
                      <input
                        aria-label={`${agent.name} model`}
                        value={currentModel}
                        onChange={(e) =>
                          onOverrideModel({
                            agentId: agent.id,
                            provider: currentProv,
                            model: e.target.value,
                          })
                        }
                        className="min-w-0 flex-1 rounded border border-border-hairline bg-bg-surface px-2 py-1 font-mono text-[11px] text-text-primary"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between p-2.5">
          <Suspense fallback={null}>
            <WebTerminal workspaceId={workspaceId} />
          </Suspense>
        </div>
      )}

      <footer className="flex items-center justify-between border-t border-border-hairline bg-bg-surface px-3 py-2 font-mono text-[11px] text-text-muted tabular-nums">
        <span className="truncate">{workspace?.name || 'padai'}</span>
        <span className="text-status-success">{t('common.connected')}</span>
      </footer>
    </div>
  );
});
