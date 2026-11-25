/**
 * IndexedDB Draft Storage Helper for Form Auto-Recovery
 * Persists incomplete form inputs locally so user inputs are never lost
 * due to accidental clicks outside, modal closures, tab reloads, or network disruptions.
 * Gracefully falls back to localStorage if IndexedDB is blocked or unsupported.
 */

const DB_NAME = 'attendease_drafts_db';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported'));
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

/**
 * Save draft data to IndexedDB (with localStorage fallback)
 * @param {string} key Unique draft key, e.g. 'event_form_draft_create'
 * @param {object} data Form state object
 */
export async function saveDraft(key, data) {
  if (!key) return;
  const payload = {
    key,
    data,
    updatedAt: Date.now(),
  };

  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(payload);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    // Fallback to localStorage
    try {
      localStorage.setItem(`attendease_draft_${key}`, JSON.stringify(payload));
    } catch {
      // Storage quota or private browsing error ignored
    }
  }
}

/**
 * Retrieve draft data
 * @param {string} key Unique draft key
 * @returns {Promise<{ data: object, updatedAt: number } | null>}
 */
export async function loadDraft(key) {
  const res = await getDraft(key);
  return res ? res.data : null;
}

export async function getDraft(key) {
  if (!key) return null;

  try {
    const db = await openDatabase();
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });

    if (result && result.data) {
      return result;
    }
  } catch {
    // Attempt localStorage fallback
  }

  try {
    const raw = localStorage.getItem(`attendease_draft_${key}`);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Delete draft once submitted or discarded
 * @param {string} key
 */
export async function clearDraft(key) {
  if (!key) return;

  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback cleanup
  }

  try {
    localStorage.removeItem(`attendease_draft_${key}`);
  } catch {
    // ignore
  }
}

