import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, AlertCircle, Sparkles } from 'lucide-react';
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
