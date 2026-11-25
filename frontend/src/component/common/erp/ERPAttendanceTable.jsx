import React from "react";
import { ClipboardCheck } from "lucide-react";
import ERPCard from "./ERPCard";
import UniversalSpinner from "../ui/UniversalSpinner";

export default function ERPAttendanceTable({
  bySubject = [],
  overallPercentage = "0",
  loading = false,
  onRefresh,
}) {
  return (
    <ERPCard
      title="Attendance"
      badge={`${overallPercentage}% Aggregate`}
      onRefresh={onRefresh}
      isRefreshing={loading}
      bodyClassName="p-0"
    >
      {/* Table Header Bar: Clean single hairline border, no rainbow underline */}
      <div className="grid grid-cols-12 px-4 py-2.5 bg-surface-subtle/80 border-b border-line text-[11px] font-bold text-ink-muted uppercase tracking-wider">
        <div className="col-span-6 text-left">Subject</div>
        <div className="col-span-3 text-center">Lectures</div>
        <div className="col-span-3 text-right">%</div>
      </div>

      {/* Table Content */}
      <div className="divide-y divide-line/60 overflow-y-auto max-h-56 scrollbar-thin">
        {loading ? (
          <UniversalSpinner size="sm" label="Loading attendance records..." className="py-6" />
        ) : bySubject.length === 0 ? (
          <div className="p-8 text-center bg-surface-subtle/50 flex flex-col items-center justify-center space-y-2">
            <ClipboardCheck className="w-8 h-8 text-ink-muted/60" />
            <p className="text-xs font-semibold text-ink-muted">No subject attendance records found.</p>
          </div>
        ) : (
          bySubject.map((item, idx) => {
            const pct = parseFloat(item.attendancePercentage || 0);
            const isSafe = pct >= 75;
            const isWarn = pct >= 40 && pct < 75;
            const barBg = isSafe ? "bg-emerald-500" : isWarn ? "bg-amber-500" : "bg-rose-500";
            const textTone = isSafe
              ? "text-emerald-600 dark:text-emerald-400"
              : isWarn
              ? "text-amber-600 dark:text-amber-400"
              : "text-rose-600 dark:text-rose-400";

            return (
              <div
                key={item.subjectCode || item.subjectId || idx}
                className="grid grid-cols-12 px-4 py-2.5 items-center hover:bg-surface-subtle/60 transition-colors text-xs"
              >
                <div className="col-span-6 pr-2 text-left">
                  <span className="font-bold text-ink text-xs block truncate">
                    {item.subjectName}
                  </span>
                  <span className="text-[10px] text-ink-muted font-mono">
                    {item.subjectCode}
                  </span>
                </div>

                <div className="col-span-3 text-center text-[11px] font-medium text-ink-muted">
                  <span className="text-ink font-semibold font-mono tnum">{item.present || 0}</span>
                  <span className="text-ink-muted"> / {item.total || 0}</span>
                </div>

                <div className="col-span-3 text-right">
                  <span className={`font-bold font-mono tnum text-xs ${textTone}`}>
                    {item.attendancePercentage}%
                  </span>
                  <div className="w-full bg-surface-subtle border border-line/60 rounded-full h-2 mt-1 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barBg} transition-all duration-300`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </ERPCard>
  );
}
