import React, { useState, useEffect } from 'react';
import { Download, RefreshCw, X, Share, PlusSquare } from 'lucide-react';

const DISMISS_KEY = 'attendease_pwa_prompt_dismissed_until';
const DISMISS_HOURS = 48; // Don't prompt again for 48 hours if dismissed

export default function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSHint, setShowIOSHint] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState(null);

  useEffect(() => {
    // 1. Check if user recently dismissed the install prompt
    const dismissedUntil = localStorage.getItem(DISMISS_KEY);
    const isDismissed = dismissedUntil && Date.now() < parseInt(dismissedUntil, 10);

    // 2. Check if already running in standalone mode (installed PWA)
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
                         window.navigator.standalone === true;

    // 3. Detect iOS Safari
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isAppleDevice = /iphone|ipad|ipod/.test(userAgent);
    const isSafari = /safari/.test(userAgent) && !/crios|fxios|edgios/.test(userAgent);
    const isIosSafari = isAppleDevice && isSafari && !isStandalone;
    setIsIOS(isIosSafari);

    // 4. Chrome / Android beforeinstallprompt event
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      if (!isDismissed && !isStandalone) {
        setShowInstallBanner(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    // 5. iOS fallback prompt (if not already installed or dismissed)
    if (isIosSafari && !isDismissed && !isStandalone) {
      setShowInstallBanner(true);
    }

    // 6. Listen for SW update notifications
    const handleUpdate = (e) => {
      setWaitingWorker(e.detail?.waiting || null);
      setUpdateAvailable(true);
    };
    window.addEventListener('pwa-update-available', handleUpdate);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('pwa-update-available', handleUpdate);
    };
  }, []);

  const handleInstallClick = async () => {
    if (isIOS) {
      setShowIOSHint(true);
      return;
    }

    if (!deferredPrompt) {
      // Fallback navigation to public install guide route
      window.location.href = '/install';
      return;
    }

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      console.info('[PWA] User accepted the installation');
    }
    setDeferredPrompt(null);
    setShowInstallBanner(false);
  };

  const handleDismiss = () => {
    setShowInstallBanner(false);
    setShowIOSHint(false);
    const dismissTimestamp = Date.now() + DISMISS_HOURS * 60 * 60 * 1000;
    localStorage.setItem(DISMISS_KEY, dismissTimestamp.toString());
  };

  const handleReloadUpdate = () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  };

  // If update is available, show high-priority update pill
  if (updateAvailable) {
    return (
      <aside aria-label="Update notification" className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:w-96 z-50 animate-slide-up">
        <div className="bg-primary-900 border border-primary-500/40 text-white p-4 rounded-xl shadow-2xl backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <RefreshCw className="w-5 h-5 text-primary-300 animate-spin flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold">Update Available</p>
              <p className="text-xs text-primary-200">A new version of AttendEase is ready.</p>
            </div>
          </div>
          <button
            onClick={handleReloadUpdate}
            className="px-3 py-1.5 bg-primary-500 hover:bg-primary-400 text-white text-xs font-semibold rounded-lg shadow transition"
          >
            Reload
          </button>
        </div>
      </aside>
    );
  }

  // If install banner is visible
  if (showInstallBanner) {
    return (
      <aside aria-label="Install prompt" className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:w-96 z-50 animate-slide-up">
        <div className="bg-surface-elevated/95 dark:bg-zinc-900/95 border border-line dark:border-zinc-800 text-ink dark:text-zinc-100 p-4 rounded-2xl shadow-xl backdrop-blur-md">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-ink dark:text-zinc-100">Install AttendEase</h4>
                <p className="text-xs text-ink-muted dark:text-zinc-400">Install for faster loading & offline attendance.</p>
              </div>
            </div>
            <button
              onClick={handleDismiss}
              className="p-1 text-ink-muted hover:text-ink rounded-lg transition"
              aria-label="Dismiss install banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {showIOSHint ? (
            <div className="mt-3 p-3 bg-primary/5 dark:bg-zinc-800/80 rounded-xl text-xs space-y-1.5 border border-primary/20">
              <p className="font-semibold text-primary">To install on iOS Safari:</p>
              <div className="flex items-center gap-2 text-ink-muted dark:text-zinc-300">
                <span>1. Tap the Share button</span>
                <Share className="w-4 h-4 text-primary" />
                <span>at bottom of screen.</span>
              </div>
              <div className="flex items-center gap-2 text-ink-muted dark:text-zinc-300">
                <span>2. Scroll down & tap</span>
                <span className="font-medium inline-flex items-center gap-1 text-ink dark:text-zinc-100">
                  <PlusSquare className="w-3.5 h-3.5 text-primary" /> Add to Home Screen
                </span>.
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={handleInstallClick}
                className="flex-1 py-2 px-3 bg-primary hover:bg-primary-hover text-white text-xs font-semibold rounded-xl shadow-xs transition text-center"
              >
                {isIOS ? 'How to Install' : 'Install App'}
              </button>
              <a
                href="/install"
                className="py-2 px-3 border border-line hover:bg-surface-subtle dark:border-zinc-700 text-xs text-ink-muted font-medium rounded-xl transition text-center"
              >
                User Guide
              </a>
            </div>
          )}
        </div>
      </aside>
    );
  }

  return null;
}
