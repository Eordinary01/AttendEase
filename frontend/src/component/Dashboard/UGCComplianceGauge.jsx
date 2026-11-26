import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, AlertCircle, Sparkles, SlidersHorizontal, RotateCcw } from 'lucide-react';
import Badge from '../common/ui/Badge';
import StatTile from '../common/ui/StatTile';
import { cardEnter } from '../../utils/motion';

export default function UGCComplianceGauge({
  attendance,
  overallPercent,
  totalClasses,
  attendedClasses,
  absentClasses,
  ugcSafetyMargin,
  subjectPercentages = [],
}) {
  const [simAttend, setSimAttend] = useState(0);
  const [simMiss, setSimMiss] = useState(0);

  const simTotal = totalClasses + simAttend + simMiss;
  const simAttended = attendedClasses + simAttend;
  const simPercent = simTotal > 0 ? Number(((simAttended / simTotal) * 100).toFixed(1)) : 0;
  const isSimActive = simAttend > 0 || simMiss > 0;
  return (
    <motion.div
      initial={cardEnter.initial}
      animate={cardEnter.animate}
      transition={{ ...cardEnter.transition, delay: 0.05 }}
      className="lg:col-span-7 rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-5 flex flex-col justify-between"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted block">
              Attendance Status
            </span>
            <h3 className="text-base font-bold text-ink">Attendance Buffer</h3>
          </div>
          <Badge
            tone={
              totalClasses === 0
                ? 'neutral'
                : overallPercent === null
                ? 'primary'
                : overallPercent >= 75
                ? 'success'
                : 'danger'
            }
            size="sm"
          >
            {totalClasses === 0
              ? 'Semester Commencing'
              : overallPercent === null
              ? 'Evaluating'
              : overallPercent >= 75
              ? 'Examination Safe (≥75%)'
              : 'Statutory Deficit (<75%)'}
          </Badge>
        </div>

        <StatTile
          value={totalClasses > 0 && overallPercent !== null ? `${overallPercent}%` : '--'}
          subtitle="/ 75.0% statutory threshold"
          progress={totalClasses > 0 ? overallPercent ?? 0 : 0}
          progressColor={
            totalClasses === 0 || overallPercent === null
              ? 'primary'
              : overallPercent >= 75
              ? 'green'
              : 'red'
          }
          sparklineData={subjectPercentages.length > 1 ? subjectPercentages : undefined}
          sparklineColor={
            totalClasses === 0 || overallPercent === null
              ? 'primary'
              : overallPercent >= 75
              ? 'green'
              : 'red'
          }
          variant="hero"
          accent
        />

        {/* UGC Calculated Margin Banner */}
        <div
          className={`p-3.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${
            ugcSafetyMargin.status === 'safe'
              ? 'bg-status-success-bg border-status-success-border text-status-success-text'
              : ugcSafetyMargin.status === 'deficit'
              ? 'bg-status-error-bg border-status-error-border text-status-error-text'
              : 'bg-primary/10 border-primary/20 text-ink'
          }`}
        >
          {ugcSafetyMargin.status === 'safe' ? (
            <ShieldCheck className="w-4 h-4 text-status-success-text shrink-0 mt-0.5" />
          ) : ugcSafetyMargin.status === 'deficit' ? (
            <AlertCircle className="w-4 h-4 text-status-error-text shrink-0 mt-0.5" />
          ) : (
            <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          )}
          <div>
            <strong className="font-bold block">
              {ugcSafetyMargin.status === 'safe'
                ? `Statutory Buffer: ${ugcSafetyMargin.canMissCount} ${
                    ugcSafetyMargin.canMissCount === 1 ? 'lecture' : 'lectures'
                  } safe to miss`
                : ugcSafetyMargin.status === 'deficit'
                ? `Recovery Protocol: ${ugcSafetyMargin.mustAttendCount} consecutive ${
                    ugcSafetyMargin.mustAttendCount === 1 ? 'lecture' : 'lectures'
                  } required`
                : 'Fresh Academic Semester'}
            </strong>
            <span className="opacity-90">{ugcSafetyMargin.message}</span>
          </div>
        </div>

        {/* Interactive What-If Attendance Simulator */}
        <div className="p-3.5 rounded-xl border border-line bg-surface-subtle/50 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
              What-If Simulator
            </span>
            <div className="flex items-center gap-2">
              {isSimActive && (
                <button
                  type="button"
                  onClick={() => {
                    setSimAttend(0);
                    setSimMiss(0);
                  }}
                  className="text-[10px] font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md border ${
                  simTotal === 0
                    ? 'bg-surface border-line text-ink-muted'
                    : simPercent >= 75
                    ? 'bg-status-success-bg border-status-success-border text-status-success-text'
                    : 'bg-status-error-bg border-status-error-border text-status-error-text'
                }`}
              >
                {simTotal > 0 ? `${simPercent}%` : '--'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <div className="flex justify-between text-[11px] text-ink-muted">
                <span>Attend next classes</span>
                <strong className="font-mono text-ink">+{simAttend}</strong>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                value={simAttend}
                onChange={(e) => setSimAttend(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[11px] text-ink-muted">
                <span>Miss next classes</span>
                <strong className="font-mono text-ink">-{simMiss}</strong>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                value={simMiss}
                onChange={(e) => setSimMiss(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-ink-soft pt-3 border-t border-line/50">
        <span>
          Attended: <strong className="text-ink font-bold">{attendedClasses}</strong>
        </span>
        <span>
          Absent: <strong className="text-ink font-bold text-status-error-text">{absentClasses}</strong>
        </span>
        <span>
          Conducted: <strong className="text-ink font-bold">{totalClasses}</strong>
        </span>
      </div>
    </motion.div>
  );
}
