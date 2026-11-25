import React, { useState } from 'react';
import {
  Wrench,
  Clock,
  RefreshCw,
  ExternalLink,
  KeyRound,
  ArrowRight,
  X,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useMaintenance } from '../../hooks/useMaintenance';

/**
 * MaintenanceMode
 * Sleek, modern, enterprise-grade maintenance lockdown overlay.
 * Locks the entire UI during active downtime, showing live restoration countdown
 * and an administrative bypass option.
 */
export const MaintenanceMode = () => {
  const {
    isMaintenance,
    maintenanceData,
    countdown,
    checkStatus,
    applyBypassToken,
  } = useMaintenance();

  const [showBypassModal, setShowBypassModal] = useState(false);
  const [bypassInput, setBypassInput] = useState('');
  const [bypassError, setBypassError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const userRole = typeof window !== 'undefined' ? localStorage.getItem('role') : null;
  const isTenantMaintenance = maintenanceData?.scope === 'tenant';
  if (!isMaintenance || userRole === 'super_admin' || (isTenantMaintenance && userRole === 'admin')) return null;

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await checkStatus();
    setTimeout(() => setIsRefreshing(false), 600);
  };

  const handleBypassSubmit = (e) => {
    e.preventDefault();
    if (!bypassInput.trim()) {
      setBypassError('Please enter an authorization bypass key');
      return;
    }
    const success = applyBypassToken(bypassInput.trim());
    if (success) {
      setShowBypassModal(false);
    }
  };

  const title =
    maintenanceData?.title ||
    (maintenanceData?.scope === 'tenant'
      ? `${maintenanceData?.tenantName || 'Campus'} Scheduled Maintenance`
      : 'Scheduled System Maintenance');

  const message =
    maintenanceData?.message ||
    'AttendEase platform is currently undergoing scheduled infrastructure upgrades. System services will resume shortly.';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="maintenance-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#090D16] text-slate-100 overflow-y-auto px-4 py-8"
    >
      {/* Subtle, refined background grid */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      <div className="relative z-10 w-full max-w-lg mx-auto text-center flex flex-col items-center">
        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-mono font-medium mb-6">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span>System Maintenance Active</span>
        </div>

        {/* Central Icon Mark */}
        <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-200 mb-6 shadow-sm">
          <Wrench className="w-6 h-6 text-slate-300" />
        </div>

        {/* Title & Editorial Description */}
        <h1
          id="maintenance-title"
          className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-3"
        >
          {title}
        </h1>

        <p className="text-slate-400 text-sm leading-relaxed max-w-md mb-8 font-normal">
          {message}
        </p>

        {/* Minimal Digital Countdown Timer */}
        {maintenanceData?.endAt && countdown.totalSeconds > 0 && (
          <div className="mb-8 p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 w-full">
            <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-3">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Estimated Time Remaining</span>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-slate-950/80 rounded-xl py-3 border border-slate-800/60">
                <span className="text-2xl sm:text-3xl font-bold text-white font-mono tabular-nums">
                  {String(countdown.hours).padStart(2, '0')}
                </span>
                <p className="text-[10px] text-slate-400 uppercase font-mono mt-1">Hours</p>
              </div>
              <div className="bg-slate-950/80 rounded-xl py-3 border border-slate-800/60">
                <span className="text-2xl sm:text-3xl font-bold text-white font-mono tabular-nums">
                  {String(countdown.minutes).padStart(2, '0')}
                </span>
                <p className="text-[10px] text-slate-400 uppercase font-mono mt-1">Minutes</p>
              </div>
              <div className="bg-slate-950/80 rounded-xl py-3 border border-slate-800/60">
                <span className="text-2xl sm:text-3xl font-bold text-amber-300 font-mono tabular-nums">
                  {String(countdown.seconds).padStart(2, '0')}
                </span>
                <p className="text-[10px] text-slate-400 uppercase font-mono mt-1">Seconds</p>
              </div>
            </div>

            <p className="text-xs text-slate-400 mt-3 font-mono">
              Expected restoration:{' '}
              <span className="text-slate-200 font-medium">
                {new Date(maintenanceData.endAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </p>
          </div>
        )}

        {/* Action Row */}
        <div className="flex items-center justify-center gap-3 w-full">
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-900 border border-slate-700 text-white font-medium text-xs sm:text-sm flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Check Status</span>
          </button>

          <a
            href="/status"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-slate-900/60 hover:bg-slate-900 border border-slate-800 text-slate-300 hover:text-white font-medium text-xs sm:text-sm flex items-center gap-1.5 transition-colors"
          >
            <span>Live Status Page</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </a>
        </div>

        {/* Staff Bypass Link */}
        <div className="mt-8">
          <button
            onClick={() => setShowBypassModal(true)}
            className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-4 transition-colors inline-flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Authorized staff bypass</span>
          </button>
        </div>

        {/* Security & Data Integrity Note */}
        <div className="mt-10 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Encrypted data partitions remain protected. Zero data loss.</span>
        </div>
      </div>

      {/* Administrative Bypass Modal */}
      {showBypassModal && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#10141D] border border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <button
              onClick={() => setShowBypassModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 mb-3 text-slate-200">
              <KeyRound className="w-5 h-5 text-amber-400" />
              <h3 className="text-base font-semibold text-white">Administrative Bypass</h3>
            </div>
            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              Authorized personnel may enter their assigned maintenance bypass key to access the
              platform during downtime.
            </p>

            <form onSubmit={handleBypassSubmit} className="space-y-3">
              <div>
                <input
                  type="password"
                  placeholder="Enter bypass key..."
                  value={bypassInput}
                  onChange={(e) => {
                    setBypassInput(e.target.value);
                    setBypassError('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 font-mono outline-none focus:border-slate-600 transition-colors"
                />
                {bypassError && <p className="text-xs text-rose-400 mt-1">{bypassError}</p>}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBypassModal(false)}
                  className="px-3.5 py-2 rounded-xl text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-200 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                >
                  <span>Authorize Access</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MaintenanceMode;
