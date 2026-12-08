import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidthClass="max-w-md">
      <div className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 text-status-danger">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <p className="text-sm leading-relaxed text-text-secondary">{description}</p>
        </div>

        <footer className="flex items-center justify-end gap-2.5 border-t border-border-subtle pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[38px] rounded border border-border-hairline bg-bg-elevated px-4 text-xs font-medium leading-relaxed text-text-primary hover:bg-bg-interactive disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-[38px] rounded bg-rose-600 px-4 text-xs font-semibold leading-relaxed text-white hover:bg-rose-500 disabled:opacity-50"
          >
            {busy ? t('common.working') : (confirmLabel ?? t('common.delete'))}
          </button>
        </footer>
      </div>
    </Modal>
  );
};
