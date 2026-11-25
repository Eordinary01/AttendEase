import { useState, useEffect, useCallback, useRef } from 'react';
import { saveDraft, getDraft, clearDraft } from './indexedDBStorage';

/**
 * Hook to manage auto-saving and restoring form drafts via IndexedDB with localStorage fallback.
 *
 * @param {string} draftKey Unique key identifying this form draft
 * @param {object} formData Current form state object
 * @param {Function} setFormData State setter for formData
 * @param {boolean} [isOpen=true] Whether the form/modal is currently open
 * @param {boolean} [isEditing=false] Whether currently editing an existing item (drafts ignored when editing)
 * @param {Function} [hasContentFn=null] Custom validator to check if draft/form has meaningful content
 * @returns {{
 *   hasDraft: boolean,
 *   draftRestoredTime: string,
 *   discardDraft: (resetState?: object) => Promise<void>,
 *   clearOnSubmit: () => Promise<void>,
 *   setHasDraft: (val: boolean) => void,
 * }}
 */
export function useFormDraft(
  draftKey,
  formData,
  setFormData,
  isOpen = true,
  isEditing = false,
  hasContentFn = null
) {
  const [hasDraft, setHasDraft] = useState(false);
  const [draftRestoredTime, setDraftRestoredTime] = useState('');
  const checkedRef = useRef(false);

  const defaultHasContent = useCallback((data) => {
    if (!data || typeof data !== 'object') return false;
    return Object.values(data).some((val) => {
      if (val === null || val === undefined) return false;
      if (typeof val === 'string') return val.trim().length > 0;
      if (Array.isArray(val)) return val.length > 0;
      if (typeof val === 'number') return val > 0;
      return false;
    });
  }, []);

  const checkContent = hasContentFn || defaultHasContent;

  // 1. Restore draft when opened and not editing
  useEffect(() => {
    if (!isOpen || isEditing) {
      checkedRef.current = false;
      return;
    }

    if (checkedRef.current) return;

    let isMounted = true;
    (async () => {
      try {
        const savedDraft = await getDraft(draftKey);
        if (isMounted && savedDraft && savedDraft.data && checkContent(savedDraft.data)) {
          setFormData(savedDraft.data);
          setHasDraft(true);
          setDraftRestoredTime(
            savedDraft.updatedAt
              ? new Date(savedDraft.updatedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'earlier'
          );
        }
      } catch {
        // Silently proceed if draft read fails
      } finally {
        checkedRef.current = true;
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [isOpen, isEditing, draftKey, checkContent, setFormData]);

  // 2. Debounced auto-save when form data changes
  useEffect(() => {
    if (!isOpen || isEditing) return;

    if (!checkContent(formData)) return;

    const timer = setTimeout(() => {
      saveDraft(draftKey, formData).catch(() => {});
    }, 600);

    return () => clearTimeout(timer);
  }, [formData, isOpen, isEditing, draftKey, checkContent]);

  // 3. Discard draft helper
  const discardDraft = useCallback(
    async (resetState = null) => {
      await clearDraft(draftKey);
      setHasDraft(false);
      setDraftRestoredTime('');
      if (resetState) {
        setFormData(resetState);
      }
    },
    [draftKey, setFormData]
  );

  // 4. Clear draft on successful submit helper
  const clearOnSubmit = useCallback(async () => {
    await clearDraft(draftKey);
    setHasDraft(false);
    setDraftRestoredTime('');
  }, [draftKey]);

  return {
    hasDraft,
    draftRestoredTime,
    discardDraft,
    clearOnSubmit,
    setHasDraft,
  };
}

export default useFormDraft;

