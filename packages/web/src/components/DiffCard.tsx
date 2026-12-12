import React, { useMemo, useState } from 'react';
import { diffLines } from 'diff';
import { Check, Columns2, Copy, FileCode2, Rows2, X } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/utils';
import type { DiffArtifact } from '@/types/padai';

interface DiffCardProps {
  artifact: DiffArtifact;
  onAction: (artifactId: string, action: 'accept' | 'reject') => Promise<void>;
}

export const DiffCard: React.FC<DiffCardProps> = React.memo(({ artifact, onAction }) => {
  const { t } = useTranslation();
  const [viewMode, setViewMode] = useState<'unified' | 'split'>('unified');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const hunks = useMemo(
    () => diffLines(artifact.oldContent || '', artifact.newContent || ''),
    [artifact.oldContent, artifact.newContent],
  );

  const counts = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const part of hunks) {
      const n = part.count ?? part.value.replace(/\n$/, '').split('\n').length;
      if (part.added) added += n;
      if (part.removed) removed += n;
    }
    return { added, removed };
  }, [hunks]);

  const splitViewData = useMemo(() => {
    if (viewMode !== 'split') return null;
    const oldEntries: Array<{ key: string; line: string; removed?: boolean }> = [];
    const newEntries: Array<{ key: string; line: string; added?: boolean }> = [];
    for (let idx = 0; idx < hunks.length; idx++) {
      const part = hunks[idx];
      const lines = part.value.replace(/\n$/, '').split('\n');
      if (!part.added) {
        for (let lIdx = 0; lIdx < lines.length; lIdx++) {
          oldEntries.push({ key: `old-${idx}-${lIdx}`, line: lines[lIdx], removed: part.removed });
        }
      }
      if (!part.removed) {
        for (let lIdx = 0; lIdx < lines.length; lIdx++) {
          newEntries.push({ key: `new-${idx}-${lIdx}`, line: lines[lIdx], added: part.added });
        }
      }
    }
    return { oldEntries, newEntries };
  }, [hunks, viewMode]);

  const handleAction = async (action: 'accept' | 'reject') => {
    setBusy(true);
    try {
      await onAction(artifact.id, action);
    } finally {
      setBusy(false);
    }
  };

  const copyDiff = async () => {
    const text = hunks
      .map((part) => {
        const prefix = part.added ? '+' : part.removed ? '-' : ' ';
        return part.value
          .replace(/\n$/, '')
          .split('\n')
          .map((l) => `${prefix} ${l}`)
          .join('\n');
      })
      .join('\n');
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-border-hairline bg-bg-elevated">
      {/* Diff Toolbar matching code_diff_terminal */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-surface px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 font-mono text-xs tabular-nums">
          <FileCode2 className="h-4 w-4 shrink-0 text-gold" />
          <span className="truncate font-semibold text-text-primary">{artifact.filePath}</span>
          <span className="text-status-success">+{counts.added}</span>
          <span className="text-status-danger">-{counts.removed}</span>
          <span className="hidden md:inline truncate font-sans text-text-muted">
            • {artifact.summary}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-md border border-border-hairline bg-bg-canvas p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('unified')}
              className={cn(
                'flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                viewMode === 'unified'
                  ? 'bg-bg-interactive text-text-primary'
                  : 'text-text-muted hover:text-text-primary',
              )}
              title={t('dashboard.unifiedView')}
            >
              <Rows2 className="h-3 w-3" />
              <span>{t('dashboard.unifiedView')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={cn(
                'flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                viewMode === 'split'
                  ? 'bg-bg-interactive text-text-primary'
                  : 'text-text-muted hover:text-text-primary',
              )}
              title={t('dashboard.splitView')}
            >
              <Columns2 className="h-3 w-3" />
              <span>{t('dashboard.splitView')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={copyDiff}
            className="inline-flex min-h-[28px] items-center gap-1 rounded border border-border-hairline bg-bg-interactive px-2 text-[11px] font-medium text-text-secondary hover:border-gold/50 hover:text-text-primary"
          >
            <Copy className="h-3 w-3" />
            <span>{copied ? t('common.copied') : t('common.copy')}</span>
          </button>

          {artifact.status === 'pending' ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('accept')}
                className="flex min-h-[28px] items-center gap-1 rounded bg-emerald-500 px-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{t('common.accept')}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('reject')}
                className="flex min-h-[28px] items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2.5 text-xs font-semibold text-status-danger hover:bg-rose-500/20 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t('common.reject')}</span>
              </button>
            </>
          ) : (
            <span
              className={cn(
                'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide',
                artifact.status === 'accepted'
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-status-success'
                  : 'border-rose-500/30 bg-rose-500/15 text-status-danger',
              )}
            >
              {artifact.status}
            </span>
          )}
        </div>
      </div>

      {viewMode === 'unified' ? (
        <div className="max-h-72 overflow-auto bg-bg-terminal p-2 font-mono text-xs leading-5 text-slate-200 tabular-nums">
          {hunks.map((part, idx) => {
            const lines = part.value.replace(/\n$/, '').split('\n');
            return lines.map((line, lIdx) => (
              <div
                key={`${idx}-${lIdx}`}
                className={cn(
                  'whitespace-pre px-2',
                  part.added && 'bg-emerald-500/15 text-emerald-300',
                  part.removed && 'bg-rose-500/15 text-rose-300',
                )}
              >
                <span className="mr-2 inline-block w-3 select-none opacity-60">
                  {part.added ? '+' : part.removed ? '-' : ' '}
                </span>
                {line}
              </div>
            ));
          })}
        </div>
      ) : (
        <div className="grid max-h-72 grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border-hairline overflow-auto bg-bg-terminal font-mono text-xs leading-5 text-slate-200 tabular-nums">
          <div className="p-2">
            <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-400">Original</div>
            {splitViewData?.oldEntries.map((entry) => (
              <div
                key={entry.key}
                className={cn(
                  'whitespace-pre px-1.5',
                  entry.removed && 'bg-rose-500/15 text-rose-300',
                )}
              >
                {entry.line}
              </div>
            ))}
          </div>
          <div className="p-2">
            <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-400">Proposed</div>
            {splitViewData?.newEntries.map((entry) => (
              <div
                key={entry.key}
                className={cn(
                  'whitespace-pre px-1.5',
                  entry.added && 'bg-emerald-500/15 text-emerald-300',
                )}
              >
                {entry.line}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});
