import React, { useState } from 'react';
import { AlertTriangle, Clock, ChevronDown, ChevronUp, ShieldAlert, Sparkles } from 'lucide-react';
import { useMaintenance } from '../../hooks/useMaintenance';

/**
 * MaintenanceNoticeBanner
 * Continuous, high-visibility warning banner displayed across the application
 * during advance notice countdowns before maintenance downtime begins.
 */
export const MaintenanceNoticeBanner = () => {
  const { isScheduled, scheduledData, scheduledCountdown } = useMaintenance();
  const [isMinimized, setIsMinimized] = useState(false);

  const userRole = typeof window !== 'undefined' ? localStorage.getItem('role') : null;
  if (!isScheduled || userRole === 'super_admin' || !scheduledData) {
    return null;
  }

  const { hours, minutes, seconds } = scheduledCountdown;
  const formattedCountdown =
    hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const startTimeStr = scheduledData.startAt
    ? new Date(scheduledData.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'soon';

  const title =
    scheduledData.title ||
    (scheduledData.institutionName
      ? `${scheduledData.institutionName} Maintenance`
      : 'Scheduled System Maintenance');

  if (isMinimized) {
    return (
      <aside
        aria-label="Scheduled maintenance notice"
        className="fixed bottom-4 right-4 z-[9990] flex items-center gap-3 px-3.5 py-2 rounded-xl bg-amber-950/95 border border-amber-500/40 text-amber-200 shadow-2xl backdrop-blur-md animate-in fade-in duration-200"
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
        </span>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-white">Maintenance in:</span>
          <span className="font-mono font-bold text-amber-300 tabular-nums px-1.5 py-0.5 rounded bg-black/40 border border-amber-500/30">
            {formattedCountdown}
          </span>
        </div>
        <button
          onClick={() => setIsMinimized(false)}
          className="text-amber-400 hover:text-white p-1 rounded-lg hover:bg-amber-900/50 transition-colors"
          title="Expand announcement banner"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Platform maintenance announcement"
      className="sticky top-0 z-[9990] w-full bg-[#181108] border-b border-amber-500/30 text-amber-100 shadow-lg backdrop-blur-md transition-all"
    >
      <div className="max-w-7xl mx-auto px-4 py-2.5 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
        {/* Left: Icon & Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="truncate">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white tracking-wide uppercase text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-amber-300">
                Advance Notice
              </span>
              <span className="font-semibold text-amber-100 truncate">{title}</span>
            </div>
            <p className="text-[11px] text-amber-300/80 mt-0.5 truncate hidden sm:block">
              {scheduledData.message || 'Platform upgrades scheduled. Please save any in-progress tasks now.'}
            </p>
          </div>
        </div>

        {/* Center: Live Tabular Countdown */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/50 border border-amber-500/40 text-amber-200">
            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-xs text-amber-300/80 hidden sm:inline">Downtime starts in:</span>
            <span className="font-mono font-extrabold text-white text-sm sm:text-base tabular-nums tracking-wider">
              {formattedCountdown}
            </span>
          </div>

          <div className="hidden lg:flex flex-col text-[11px] text-amber-300/70 font-mono">
            <span>Starts at {startTimeStr}</span>
            <span className="text-amber-400/90 font-medium">Save all work</span>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsMinimized(true)}
            className="px-2.5 py-1 text-xs text-amber-400 hover:text-white rounded-md hover:bg-amber-900/40 transition-colors flex items-center gap-1 font-medium"
            title="Minimize to floating pill"
          >
            <span>Minimize</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default MaintenanceNoticeBanner;
