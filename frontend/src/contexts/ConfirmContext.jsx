import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import ConfirmDialog from '../component/common/ui/ConfirmDialog';

const ConfirmContext = createContext(null);

/**
 * Global promise-based confirmation dialog provider backed by ConfirmDialog.
 * Replaces native browser window.confirm() calls with accessible, themed modals.
 */
export const ConfirmProvider = ({ children }) => {
  const [dialogState, setDialogState] = useState({
    open: false,
    title: 'Confirm Action',
    description: 'Are you sure you want to proceed?',
    confirmLabel: 'Confirm',
    cancelLabel: 'Cancel',
    confirmVariant: 'danger',
  });

  const resolverRef = useRef(null);

  const confirm = useCallback((options = {}) => {
    const normalized =
      typeof options === 'string'
        ? { description: options }
        : options;

    return new Promise((resolve) => {
      if (resolverRef.current) {
        resolverRef.current(false);
      }
      resolverRef.current = resolve;
      setDialogState({
        open: true,
        title: normalized.title || 'Confirm Action',
        description: normalized.description || 'Are you sure you want to proceed?',
        confirmLabel: normalized.confirmLabel || 'Confirm',
        cancelLabel: normalized.cancelLabel || 'Cancel',
        confirmVariant: normalized.confirmVariant || 'danger',
      });
    });
  }, []);

  const handleClose = useCallback(() => {
    setDialogState((prev) => ({ ...prev, open: false }));
    if (resolverRef.current) {
      resolverRef.current(false);
      resolverRef.current = null;
    }
  }, []);

  const handleConfirm = useCallback(() => {
    setDialogState((prev) => ({ ...prev, open: false }));
    if (resolverRef.current) {
      resolverRef.current(true);
      resolverRef.current = null;
    }
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog
        open={dialogState.open}
        onClose={handleClose}
        onConfirm={handleConfirm}
        title={dialogState.title}
        description={dialogState.description}
        confirmLabel={dialogState.confirmLabel}
        cancelLabel={dialogState.cancelLabel}
        confirmVariant={dialogState.confirmVariant}
      />
    </ConfirmContext.Provider>
  );
};

export const useConfirm = () => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    return (opts) =>
      Promise.resolve(
        typeof window !== 'undefined'
          ? window.confirm(typeof opts === 'string' ? opts : opts?.description || opts?.title || 'Confirm?')
          : false
      );
  }
  return ctx;
};

export default ConfirmContext;
