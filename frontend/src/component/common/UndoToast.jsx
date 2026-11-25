import React, { useState, useEffect, createContext, useContext, useCallback, useRef } from 'react';

const UndoToastContext = createContext(null);

export const UndoToastProvider = ({ children }) => {
  const [activeToast, setActiveToast] = useState(null);
  const [progress, setProgress] = useState(100);
  const timerRef = useRef(null);
  const intervalRef = useRef(null);

  const clearTimers = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
  };

  const showUndoToast = useCallback(({
    message,
    duration = 5000,
    onUndo,
    onCommit
  }) => {
    clearTimers();
    setProgress(100);

    const toastData = {
      id: Date.now(),
      message,
      onUndo,
      onCommit,
      duration
    };

    setActiveToast(toastData);

    const startTime = Date.now();
    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remainingPercent = Math.max(0, 100 - (elapsed / duration) * 100);
      setProgress(remainingPercent);
    }, 50);

    timerRef.current = setTimeout(() => {
      clearTimers();
      if (typeof onCommit === 'function') {
        try {
          onCommit();
        } catch (err) {
          console.error('Error committing undoable action', err);
        }
      }
      setActiveToast(null);
    }, duration);
  }, []);

  const handleUndo = useCallback(() => {
    if (activeToast && typeof activeToast.onUndo === 'function') {
      try {
        activeToast.onUndo();
      } catch (err) {
        console.error('Error executing undo callback', err);
      }
    }
    clearTimers();
    setActiveToast(null);
  }, [activeToast]);

  const handleDismiss = useCallback(() => {
    if (activeToast && typeof activeToast.onCommit === 'function') {
      try {
        activeToast.onCommit();
      } catch (err) {
        console.error('Error committing action on manual dismiss', err);
      }
    }
    clearTimers();
    setActiveToast(null);
  }, [activeToast]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  return (
    <UndoToastContext.Provider value={{ showUndoToast }}>
      {children}
      {activeToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex flex-col overflow-hidden w-96 rounded-2xl bg-surface border border-line/80 shadow-2xl backdrop-blur-xl animate-bounce-in"
          style={{ animationDuration: '250ms' }}
        >
          <div className="flex items-center justify-between p-4 gap-3">
            <div className="flex items-center space-x-3 text-ink text-sm font-medium">
              <span className="flex h-2.5 w-2.5 rounded-full bg-amber-500 animate-ping" />
              <span>{activeToast.message}</span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleUndo}
                className="px-3 py-1.5 text-xs font-bold text-white bg-primary hover:bg-primary-hover active:scale-95 rounded-lg shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary/40 cursor-pointer"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                className="text-ink-muted hover:text-ink p-1 text-sm rounded-lg cursor-pointer"
                aria-label="Dismiss notification"
              >
                &times;
              </button>
            </div>
          </div>
          {/* Animated 5-second progress countdown bar */}
          <div className="h-1 w-full bg-line/40">
            <div
              className="h-full bg-amber-500 transition-all duration-75 ease-linear"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}
    </UndoToastContext.Provider>
  );
};

export const useUndoToast = () => {
  const context = useContext(UndoToastContext);
  if (!context) {
    throw new Error('useUndoToast must be used within an UndoToastProvider');
  }
  return context;
};

export default UndoToastProvider;
