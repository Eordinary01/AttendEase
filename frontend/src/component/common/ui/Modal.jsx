import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useReducedMotion } from '../../../hooks/useReducedMotion';
import { useFocusTrap } from '../../../hooks/useFocusTrap';

const sizeMap = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-6xl',
};

const Modal = ({
  isOpen = false,
  onClose,
  title,
  subtitle,
  children,
  size = 'md',
  footer,
}) => {
  const modalRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();

  useFocusTrap(isOpen, modalRef);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-3 sm:p-4 md:p-6">
          {/* Backdrop Scrim with click-to-dismiss */}
          <motion.div
            key="modal-backdrop-scrim"
            className="fixed inset-0 bg-ink/40 backdrop-blur-xs cursor-pointer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.15 }}
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Modal Dialog Card */}
          <motion.div
            ref={modalRef}
            key="modal-dialog-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? 'modal-title' : undefined}
            tabIndex={-1}
            className={`
              relative z-10 w-full ${sizeMap[size] || sizeMap.md} max-h-[90vh] flex flex-col
              bg-surface rounded-2xl shadow-level4 border border-line-strong overflow-hidden my-auto text-left outline-none
            `}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Institutional Roofline Accent Strip */}
            <div className="h-[2.5px] w-full bg-gradient-to-r from-primary via-primary-light to-secondary shrink-0" />

            {/* Header */}
            {(title || subtitle) && (
              <div className="px-5 py-4 border-b border-line flex justify-between items-start bg-surface shrink-0">
                <div className="min-w-0 pr-3">
                  {title && (
                    <h3 id="modal-title" className="text-base font-bold text-ink tracking-tight truncate">
                      {title}
                    </h3>
                  )}
                  {subtitle && <p className="text-xs text-ink-muted mt-0.5 truncate">{subtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg transition-colors cursor-pointer shrink-0"
                  aria-label="Close dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Scrollable Body Content */}
            <div className="px-5 py-4 bg-surface text-ink text-sm overflow-y-auto flex-1">
              {children}
            </div>

            {/* Footer */}
            {footer && (
              <div className="px-5 py-3.5 border-t border-line bg-surface-subtle flex justify-end gap-2.5 shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default Modal;
