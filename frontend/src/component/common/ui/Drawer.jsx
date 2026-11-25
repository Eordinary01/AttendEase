import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useReducedMotion } from '../../../hooks/useReducedMotion';
import { useFocusTrap } from '../../../hooks/useFocusTrap';

const sizeMap = {
  sm: 'max-w-xs',
  md: 'max-w-md',
  lg: 'max-w-xl',
  full: 'max-w-full',
};

export const Drawer = ({
  open = false,
  onClose,
  title,
  subtitle,
  children,
  side = 'right',
  size = 'md',
  footer,
}) => {
  const drawerRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();

  useFocusTrap(open, drawerRef);

  const isBottom = side === 'bottom';
  const isLeft = side === 'left';

  useEffect(() => {
    if (!open) return;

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
  }, [open, onClose]);

  const positionClasses = isBottom
    ? 'fixed inset-x-0 bottom-0 max-h-[85vh] w-full rounded-t-2xl border-t border-line/70'
    : isLeft
    ? `fixed inset-y-0 left-0 w-full ${sizeMap[size] || sizeMap.md} border-r border-line/70`
    : `fixed inset-y-0 right-0 w-full ${sizeMap[size] || sizeMap.md} border-l border-line/70`;

  const motionVariants = isBottom
    ? {
        initial: { y: '100%' },
        animate: { y: '0%' },
        exit: { y: '100%' },
      }
    : isLeft
    ? {
        initial: { x: '-100%' },
        animate: { x: '0%' },
        exit: { x: '-100%' },
      }
    : {
        initial: { x: '100%' },
        animate: { x: '0%' },
        exit: { x: '100%' },
      };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Scrim with click-to-dismiss */}
          <motion.div
            key="drawer-scrim"
            className="fixed inset-0 bg-ink/40 backdrop-blur-xs cursor-pointer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.15 }}
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Drawer Slide Panel */}
          <motion.div
            ref={drawerRef}
            key="drawer-slide-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? 'drawer-title' : undefined}
            tabIndex={-1}
            className={`
              z-10 bg-surface flex flex-col shadow-level4 overflow-hidden text-left outline-none
              ${positionClasses}
            `}
            initial={prefersReducedMotion ? { opacity: 0 } : motionVariants.initial}
            animate={prefersReducedMotion ? { opacity: 1 } : motionVariants.animate}
            exit={prefersReducedMotion ? { opacity: 0 } : motionVariants.exit}
            transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Institutional Roofline Strip */}
            <div className="h-[2.5px] w-full bg-gradient-to-r from-primary via-primary-light to-secondary shrink-0" />

            {/* Header */}
            <div className="px-5 py-4 border-b border-line flex items-center justify-between bg-surface shrink-0">
              <div className="min-w-0 pr-3">
                {title && (
                  <h3 id="drawer-title" className="text-base font-bold text-ink tracking-tight truncate">
                    {title}
                  </h3>
                )}
                {subtitle && (
                  <p className="text-xs text-ink-muted truncate mt-0.5">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Content Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 bg-surface text-ink text-sm">
              {children}
            </div>

            {/* Optional Footer */}
            {footer && (
              <div className="px-5 py-3.5 border-t border-line bg-surface-subtle flex items-center justify-end gap-2.5 shrink-0">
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

export default Drawer;
