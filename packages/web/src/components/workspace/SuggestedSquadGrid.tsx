import React, { useState } from 'react';
import { Check, Pencil, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/utils';
import type { SuggestedAgent } from '@/types/padai';

interface SuggestedSquadGridProps {
  agents: SuggestedAgent[];
  selectedSlugs: Set<string>;
  onToggle: (slug: string) => void;
  onUpdatePrompt: (slug: string, nextPrompt: string) => void;
  title?: string;
  subtitle?: string;
}

const SLUG_COLORS: Record<string, string> = {
  thalaivan: '#F59E0B',
  'kavi-ui': '#38BDF8',
  'porul-api': '#10B981',
  kaval: '#F43F5E',
  'schema-guard': '#A855F7',
  'qa-sentinel': '#EC4899',
  'release-ops': '#14B8A6',
};

export const SuggestedSquadGrid: React.FC<SuggestedSquadGridProps> = ({
  agents,
  selectedSlugs,
  onToggle,
  onUpdatePrompt,
  title = 'Recommended Squad Agents',
  subtitle = 'Toggle specialists to provision for this workspace and customize their prompts.',
}) => {
  const { t } = useTranslation();
  const [editingAgent, setEditingAgent] = useState<SuggestedAgent | null>(null);
  const [draftPrompt, setDraftPrompt] = useState('');

  const openEditor = (agent: SuggestedAgent) => {
    setEditingAgent(agent);
    setDraftPrompt(agent.systemPrompt);
  };

  const saveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAgent) return;
    const trimmed = draftPrompt.trim();
    if (trimmed) onUpdatePrompt(editingAgent.slug, trimmed);
    setEditingAgent(null);
  };

  return (
    <section className="mt-6">
      <h2 className="font-[var(--font-display)] text-base font-semibold text-text-primary">
        {title}
      </h2>
      <p className="mt-0.5 text-xs text-text-secondary">{subtitle}</p>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {agents.map((agent) => {
          const active = selectedSlugs.has(agent.slug);
          const color = SLUG_COLORS[agent.slug] || '#A855F7';
          return (
            <div
              key={agent.slug}
              className={cn(
                'flex flex-col justify-between rounded-xl border p-4 transition-all',
                active
                  ? 'border-gold bg-gold-soft/40'
                  : 'border-border-hairline bg-bg-surface hover:border-text-muted',
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onToggle(agent.slug)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                      style={{ backgroundColor: color }}
                    >
                      {agent.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-text-primary">
                        {agent.name}
                      </div>
                      <div className="truncate text-[11px] text-text-secondary">{agent.role}</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Toggle ${agent.name}`}
                    onClick={() => onToggle(agent.slug)}
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded border',
                      active ? 'border-gold bg-gold text-on-gold' : 'border-border-hairline',
                    )}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {agent.rationale && (
                  <p className="mt-2.5 rounded-md border border-border-hairline bg-bg-elevated px-2.5 py-1.5 text-[11px] text-text-secondary">
                    {agent.rationale}
                  </p>
                )}

                {agent.recommendedSkillSlugs.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {agent.recommendedSkillSlugs.map((slug) => (
                      <span
                        key={slug}
                        className="inline-flex items-center gap-1 rounded-full border border-border-hairline bg-bg-canvas px-2 py-0.5 font-mono text-[10px] text-text-muted"
                      >
                        <Sparkles className="h-2.5 w-2.5 text-gold" />
                        <span>{slug}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-border-hairline/70 pt-2.5">
                <span className="font-mono text-[10px] text-text-muted">{agent.slug}</span>
                <button
                  type="button"
                  onClick={() => openEditor(agent)}
                  className="inline-flex items-center gap-1 rounded border border-border-hairline bg-bg-elevated px-2.5 py-1 text-[11px] font-medium text-text-secondary hover:border-gold/50 hover:text-text-primary"
                >
                  <Pencil className="h-3 w-3" />
                  <span>{t('dashboard.setupEditPromptBtn')}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={Boolean(editingAgent)}
        onClose={() => setEditingAgent(null)}
        title={editingAgent ? `${editingAgent.name} — System Prompt` : ''}
        subtitle={editingAgent?.role}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={saveEditor} className="space-y-4 p-5">
          <textarea
            required
            rows={7}
            value={draftPrompt}
            onChange={(e) => setDraftPrompt(e.target.value)}
            className="w-full rounded-lg border border-border-hairline bg-bg-elevated p-3 font-mono text-xs leading-relaxed text-text-primary focus:border-gold focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingAgent(null)}
              className="min-h-[40px] rounded-lg border border-border-hairline px-4 text-xs text-text-secondary hover:bg-bg-interactive"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-gold px-4 text-xs font-semibold text-on-gold hover:bg-gold-hover"
            >
              {t('common.save')}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
};
