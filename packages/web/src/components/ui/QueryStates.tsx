import React from 'react';
import { AlertTriangle, RotateCcw, SearchX } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';

export const QueryErrorState: React.FC<{
  title?: string;
  error: unknown;
  onRetry?: () => void;
}> = ({ title, error, onRetry }) => {
  const { t } = useTranslation();
  const msg = error instanceof Error ? error.message : t('errors.unexpectedServerError');
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/5 p-8 text-center"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/10 text-status-danger">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h2 className="mt-3 font-[var(--font-display)] text-sm font-semibold leading-relaxed text-text-primary">
        {title ?? t('errors.unableToLoadData')}
      </h2>
      <p className="mt-1 max-w-md font-mono text-xs text-status-danger">{msg}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-surface px-4 text-xs font-semibold leading-relaxed text-text-primary hover:border-gold"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t('common.retry')}</span>
        </button>
      )}
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}> = ({ title, description, actionLabel, onAction, icon }) => {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-hairline bg-bg-surface/60 p-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border-hairline bg-bg-elevated text-gold">
        {icon || <SearchX className="h-5 w-5" />}
      </div>
      <h2 className="mt-3 font-[var(--font-display)] text-sm font-semibold text-text-primary">
        {title}
      </h2>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-text-secondary">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gold px-4 text-xs font-semibold text-on-gold hover:bg-gold-hover"
        >
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
};
