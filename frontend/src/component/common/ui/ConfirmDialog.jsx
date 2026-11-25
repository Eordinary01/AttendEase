import React from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';

export const ConfirmDialog = ({
  open = false,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  description = 'Are you sure you want to proceed with this action?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'danger',
  loading = false,
}) => {
  const isDanger = confirmVariant === 'danger';

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      size="sm"
      title={title}
      footer={
        <div className="flex items-center justify-end gap-2.5 w-full">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={confirmVariant}
            size="sm"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="flex items-start gap-3.5 py-1">
        <div
          className={`
            w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border shadow-2xs
            ${isDanger ? 'bg-status-error-bg border-status-error-border text-status-error-text' : 'bg-primary/10 border-primary/20 text-primary'}
          `}
        >
          {isDanger ? (
            <AlertTriangle className="w-5 h-5" />
          ) : (
            <HelpCircle className="w-5 h-5" />
          )}
        </div>
        <div className="text-sm text-ink-muted leading-relaxed">
          {description}
        </div>
      </div>
    </Modal>
  );
};

export default ConfirmDialog;
