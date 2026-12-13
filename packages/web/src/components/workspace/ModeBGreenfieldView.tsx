import React, { useState } from 'react';
import { ArrowRight, FileCheck2, Rocket, Sparkles } from 'lucide-react';
import { DiffCard } from '@/components/DiffCard';
import { SuggestedSquadGrid } from '@/components/workspace/SuggestedSquadGrid';
import { useTranslation } from '@/i18n/useTranslation';
import type {
  DiffArtifact,
  GreenfieldBootstrapInput,
  GreenfieldDocBundle,
  SuggestedAgent,
} from '@/types/padai';

interface ModeBGreenfieldViewProps {
  workspaceName: string;
  bundle: GreenfieldDocBundle | null;
  docStatuses: Record<string, 'pending' | 'accepted' | 'rejected'>;
  agents: SuggestedAgent[];
  selectedSlugs: Set<string>;
  generating: boolean;
  submitting: boolean;
  anyByokReady: boolean;
  onGenerate: (input: GreenfieldBootstrapInput) => void;
  onDiffAction: (filePath: string, action: 'accept' | 'reject') => Promise<void>;
  onToggleAgent: (slug: string) => void;
  onUpdatePrompt: (slug: string, nextPrompt: string) => void;
  onBack: () => void;
  onConfigureByok: () => void;
  onApproveAndLaunch: () => void;
}

export const ModeBGreenfieldView: React.FC<ModeBGreenfieldViewProps> = ({
  workspaceName,
  bundle,
  docStatuses,
  agents,
  selectedSlugs,
  generating,
  submitting,
  anyByokReady,
  onGenerate,
  onDiffAction,
  onToggleAgent,
  onUpdatePrompt,
  onBack,
  onConfigureByok,
  onApproveAndLaunch,
}) => {
  const { t } = useTranslation();
  const [projectName, setProjectName] = useState(workspaceName);
  const [projectGoal, setProjectGoal] = useState('');
  const [preferredStack, setPreferredStack] = useState('');
  const [targetUsers, setTargetUsers] = useState('');

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim() || !projectGoal.trim()) return;
    onGenerate({
      projectName: projectName.trim(),
      projectGoal: projectGoal.trim(),
      preferredStack: preferredStack.trim() || undefined,
      targetUsers: targetUsers.trim() || undefined,
    });
  };

  return (
    <>
      <section className="mt-6 rounded-xl border border-gold/40 bg-gold-soft/40 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-gold" />
          <div>
            <div className="text-sm font-semibold text-text-primary">
              {t('dashboard.setupGreenfieldBanner')}
            </div>
            <p className="mt-1 text-xs text-text-secondary">
              Files are previewed in DiffCard approval gates and never written to disk until you
              approve them.
            </p>
          </div>
        </div>
      </section>

      <form
        onSubmit={handleSubmitForm}
        className="mt-5 rounded-xl border border-border-hairline bg-bg-surface p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-text-secondary">
            Project Name
            <input
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g., PulseLedger"
              className="mt-1 min-h-[40px] w-full rounded-lg border border-border-hairline bg-bg-elevated px-3 text-sm text-text-primary focus:border-gold focus:outline-none"
            />
          </label>

          <label className="block text-xs font-medium text-text-secondary">
            Preferred Tech Stack (optional)
            <input
              value={preferredStack}
              onChange={(e) => setPreferredStack(e.target.value)}
              placeholder="e.g., React, Hono, Drizzle, SQLite, Vitest"
              className="mt-1 min-h-[40px] w-full rounded-lg border border-border-hairline bg-bg-elevated px-3 text-sm text-text-primary focus:border-gold focus:outline-none"
            />
          </label>
        </div>

        <label className="mt-4 block text-xs font-medium text-text-secondary">
          What are you building?
          <textarea
            required
            rows={3}
            value={projectGoal}
            onChange={(e) => setProjectGoal(e.target.value)}
            placeholder="Describe the core problem, key workflows, and MVP scope..."
            className="mt-1 w-full rounded-lg border border-border-hairline bg-bg-elevated p-3 text-sm text-text-primary focus:border-gold focus:outline-none"
          />
        </label>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <label className="block flex-1 text-xs font-medium text-text-secondary">
            Target Audience (optional)
            <input
              value={targetUsers}
              onChange={(e) => setTargetUsers(e.target.value)}
              placeholder="e.g., Indie developers and small engineering teams"
              className="mt-1 min-h-[40px] w-full rounded-lg border border-border-hairline bg-bg-elevated px-3 text-sm text-text-primary focus:border-gold focus:outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={generating || !projectName.trim() || !projectGoal.trim()}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-gold px-4 text-xs font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-50"
          >
            <Rocket className="h-3.5 w-3.5" />
            <span>{generating ? 'Generating...' : t('dashboard.setupGenerateBlueprintBtn')}</span>
          </button>
        </div>
      </form>

      {bundle && (
        <>
          <section className="mt-6">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-gold" />
              <h2 className="font-[var(--font-display)] text-base font-semibold text-text-primary">
                Blueprint Document Review (DiffCard Gate)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-text-secondary">
              Accept individual files below or reject any document you want to skip before launching.
            </p>

            <div className="mt-2 space-y-3">
              {bundle.files.map((file) => {
                const artifact: DiffArtifact = {
                  kind: 'diff',
                  id: file.path,
                  filePath: file.path,
                  summary: file.summary,
                  oldContent: '',
                  newContent: file.content,
                  status: docStatuses[file.path] || 'pending',
                };
                return (
                  <DiffCard
                    key={file.path}
                    artifact={artifact}
                    onAction={(_artifactId, action) => onDiffAction(file.path, action)}
                  />
                );
              })}
            </div>
          </section>

          <SuggestedSquadGrid
            agents={agents}
            selectedSlugs={selectedSlugs}
            onToggle={onToggleAgent}
            onUpdatePrompt={onUpdatePrompt}
            title="Starter Engineering Squad"
            subtitle="Tailored starter specialists ready to build from your new blueprint."
          />
        </>
      )}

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

          {bundle && (
            <button
              type="button"
              disabled={submitting || selectedSlugs.size === 0}
              onClick={onApproveAndLaunch}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gold px-5 text-sm font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-50 transition-colors"
            >
              <span>{t('dashboard.setupGreenfieldApproveCta')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </>
  );
};
