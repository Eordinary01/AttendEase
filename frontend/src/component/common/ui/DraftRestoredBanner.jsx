import React from 'react';
import { Sparkles } from 'lucide-react';

/**
 * Reusable banner indicating unsaved form draft was restored from local IndexedDB storage.
 *
 * @param {boolean} hasDraft Whether a draft was restored
 * @param {string} [draftRestoredTime] Timestamp string of auto-save (e.g. "14:23")
 * @param {Function} [onDiscard] Callback when user clicks 'Discard Draft'
 * @param {string} [storageLabel] Storage label (default: "local storage")
 * @param {string} [className] Extra styling classes
 */
export default function DraftRestoredBanner({
  hasDraft,
  draftRestoredTime,
  onDiscard,
  storageLabel = 'local storage',
  className = '',
}) {
  if (!hasDraft) return null;

  return (
    <div
      className={`p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-3 text-xs ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
        <Sparkles className="w-4 h-4 shrink-0 text-amber-500 animate-pulse" />
        <span>
          <strong>Unsaved draft restored</strong> from your {storageLabel}
          {draftRestoredTime ? ` (auto-saved at ${draftRestoredTime})` : ''}.
        </span>
      </div>
      {onDiscard && (
        <button
          type="button"
          onClick={onDiscard}
          className="text-amber-800 dark:text-amber-300 hover:underline font-semibold shrink-0 cursor-pointer transition-colors"
        >
          Discard Draft
        </button>
      )}
    </div>
  );
}

