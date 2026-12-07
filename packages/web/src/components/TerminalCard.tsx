import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Play, Shield, SkipForward, Terminal } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TerminalArtifact } from '@/types/padai';

interface TerminalCardProps {
  artifact: TerminalArtifact;
  onAction: (artifactId: string, action: 'run' | 'skip') => Promise<void>;
}

export const TerminalCard: React.FC<TerminalCardProps> = ({ artifact, onAction }) => {
  const [expanded, setExpanded] = useState(true);
  const [busy, setBusy] = useState(false);

  const handleAction = async (action: 'run' | 'skip') => {
    setBusy(true);
    try {
      await onAction(artifact.id, action);
    } finally {
      setBusy(false);
    }
  };

  const isPending = artifact.status === 'pending';

  return (
    <div
      className={cn(
        'mt-3 overflow-hidden rounded-lg border p-4 transition-colors',
        isPending
          ? 'border-gold/50 border-l-4 border-l-gold bg-gold-soft/35'
          : 'border-border-hairline bg-bg-elevated',
      )}
    >
      {/* Header matching permission_broker_card */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex min-w-0 items-center gap-2 text-left"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-text-muted shrink-0" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-text-muted shrink-0" />
          )}
          <Shield className={cn('h-4 w-4 shrink-0', isPending ? 'text-gold' : 'text-sky-accent')} />
          <span className="text-xs font-semibold text-text-primary">
            {isPending ? 'Approval Required: Terminal Execution' : 'Terminal Command'}
          </span>
        </button>

        {isPending ? (
          <span className="inline-flex items-center rounded-full border border-gold/50 bg-gold-soft px-2.5 py-0.5 text-[11px] font-semibold text-gold">
            Pending Gate
          </span>
        ) : (
          <span
            className={cn(
              'rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
              artifact.status === 'ran' && artifact.exitCode === 0
                ? 'border-emerald-500/30 bg-emerald-500/15 text-status-success'
                : artifact.status === 'ran'
                  ? 'border-rose-500/30 bg-rose-500/15 text-status-danger'
                  : 'border-border-hairline bg-bg-surface text-text-muted',
            )}
          >
            {artifact.status === 'ran' ? `PASS • exit ${artifact.exitCode ?? 0}` : 'skipped'}
          </span>
        )}
      </div>

      {expanded && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-xs text-text-secondary">{artifact.reason}</p>

          {/* JetBrains Mono Command Block */}
          <div className="rounded border border-border-hairline bg-bg-terminal px-3.5 py-2.5">
            <div className="flex items-center gap-2 font-mono text-xs text-slate-100">
              <Terminal className="h-3.5 w-3.5 text-gold shrink-0" />
              <code className="break-all">{artifact.command}</code>
            </div>
          </div>

          {artifact.output && (
            <pre className="max-h-48 overflow-auto rounded border border-border-hairline bg-bg-terminal p-3 font-mono text-[11px] leading-5 text-slate-200 whitespace-pre-wrap tabular-nums">
              {artifact.output}
            </pre>
          )}

          {isPending && (
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('skip')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-border-hairline bg-bg-surface px-3 text-xs font-medium text-text-secondary hover:bg-bg-interactive disabled:opacity-50"
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span>Skip</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('run')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded bg-gold px-3.5 text-xs font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{busy ? 'Running...' : 'Run Command'}</span>
              </button>
            </footer>
          )}
        </div>
      )}
    </div>
  );
};
