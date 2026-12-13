import React from 'react';
import { ArrowRight, CheckCircle2, Cpu, RefreshCw } from 'lucide-react';
import { SuggestedSquadGrid } from '@/components/workspace/SuggestedSquadGrid';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/utils';
import type { RepoProfile, SuggestedAgent } from '@/types/padai';

interface ModeAExistingViewProps {
  profile: RepoProfile;
  agents: SuggestedAgent[];
  selectedSlugs: Set<string>;
  scanning: boolean;
  submitting: boolean;
  anyByokReady: boolean;
  onRescan: () => void;
  onToggleAgent: (slug: string) => void;
  onUpdatePrompt: (slug: string, nextPrompt: string) => void;
  onBack: () => void;
  onConfigureByok: () => void;
  onSubmit: () => void;
}

export const ModeAExistingView: React.FC<ModeAExistingViewProps> = ({
  profile,
  agents,
  selectedSlugs,
  scanning,
  submitting,
  anyByokReady,
  onRescan,
  onToggleAgent,
  onUpdatePrompt,
  onBack,
  onConfigureByok,
  onSubmit,
}) => {
  const { t } = useTranslation();

  const badges: Array<{ label: string; group: string }> = [
    ...profile.languages.map((l) => ({ label: l, group: 'lang' })),
    ...profile.frameworks.map((f) => ({ label: f, group: 'fw' })),
    ...profile.databases.map((d) => ({ label: d, group: 'db' })),
    ...profile.testRunners.map((r) => ({ label: r, group: 'test' })),
  ];

  return (
    <>
      <section className="mt-6 rounded-xl border border-border-hairline bg-bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
            <Cpu className="h-4 w-4 text-gold" />
            <span>{t('dashboard.setupDetectedStack')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profile.packageManager !== 'unknown' && (
              <span className="rounded border border-border-hairline bg-bg-elevated px-2 py-0.5 font-mono text-[11px] text-text-secondary">
                pm: {profile.packageManager}
              </span>
            )}
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px]',
                profile.hasExistingAgentDocs
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-status-success'
                  : 'border-border-hairline bg-bg-elevated text-text-muted',
              )}
            >
              {profile.hasExistingAgentDocs && <CheckCircle2 className="h-3 w-3" />}
              <span>
                {profile.hasExistingAgentDocs ? 'Agent docs detected' : 'No AGENTS.md yet'}
              </span>
            </span>

            <button
              type="button"
              disabled={scanning}
              onClick={onRescan}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-elevated px-3 text-xs font-medium text-text-secondary hover:border-gold/50 hover:text-text-primary disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', scanning && 'animate-spin')} />
              <span>{scanning ? t('common.scanning') : t('dashboard.setupRescanBtn')}</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {badges.length > 0 ? (
            badges.map((b) => (
              <span
                key={`${b.group}-${b.label}`}
                className="rounded-full border border-gold/30 bg-gold-soft px-3 py-1 font-mono text-xs font-medium text-gold"
              >
                {b.label}
              </span>
            ))
          ) : (
            <span className="text-xs text-text-muted">General Repository</span>
          )}
        </div>
      </section>

      <SuggestedSquadGrid
        agents={agents}
        selectedSlugs={selectedSlugs}
        onToggle={onToggleAgent}
        onUpdatePrompt={onUpdatePrompt}
      />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline pt-5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] rounded-lg border border-border-hairline px-4 text-sm text-text-secondary hover:bg-bg-interactive"
        >
          ← Back
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {!anyByokReady && (
            <button
              type="button"
              disabled={submitting}
              onClick={onConfigureByok}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border-hairline bg-bg-surface px-4 text-sm font-medium text-text-primary hover:border-gold disabled:opacity-50"
            >
              <span>{t('dashboard.setupConfigureByokBtn')}</span>
            </button>
          )}

          <button
            type="button"
            disabled={submitting || selectedSlugs.size === 0}
            onClick={onSubmit}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gold px-5 text-sm font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-50 transition-colors"
          >
            <span>{t('dashboard.setupExistingCreateCta')}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );
};
