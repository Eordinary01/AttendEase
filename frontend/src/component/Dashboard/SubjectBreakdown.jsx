import React from 'react';
import { motion } from 'framer-motion';
import { BookOpen } from 'lucide-react';
import StatTile from '../common/ui/StatTile';
import EmptyState from '../common/ui/EmptyState';
import { cardEnter } from '../../utils/motion';

export default function SubjectBreakdown({
  displaySubjects = [],
  activeSubjectsCount = 0,
  safeSubjectsCount = 0,
  onViewAll,
  onViewAttendanceHistory,
}) {
  return (
    <motion.div
      initial={cardEnter.initial}
      animate={cardEnter.animate}
      transition={{ ...cardEnter.transition, delay: 0.1 }}
      className="rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-5"
    >
      <div className="flex items-center justify-between pb-3 border-b border-line/50">
        <h3 className="text-base font-bold text-ink">Course-wise Attendance</h3>
        {onViewAll && (
          <button
            onClick={onViewAll}
            className="text-xs text-primary font-bold hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All Subjects ({displaySubjects.length})</span>
            <span>→</span>
          </button>
        )}
      </div>

      {displaySubjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6 text-primary" />}
          title="No enrolled subjects found"
          description="Your semester courses and attendance will populate here once enrolled."
          className="py-8"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {displaySubjects.slice(0, 4).map((sub) => {
            const isSafe = sub.hasAttendance ? sub.percentage >= 75 : true;

            return (
              <div
                key={sub.id}
                className="p-4 rounded-xl bg-background border border-line/60 space-y-2 hover:border-primary/40 transition shadow-xs"
              >
                <span className="text-xs font-mono font-bold text-primary block">
                  {sub.subjectCode}
                </span>
                <h4 className="text-xs font-bold text-ink truncate" title={sub.subjectName}>
                  {sub.subjectName}
                </h4>
                <StatTile
                  value={sub.hasAttendance ? `${sub.percentage}%` : '--'}
                  progress={sub.hasAttendance ? sub.percentage : 0}
                  progressColor={!sub.hasAttendance ? 'primary' : isSafe ? 'green' : 'red'}
                  variant="compact"
                />
                <div className="flex items-center justify-between text-xs text-ink-soft pt-1">
                  <span>
                    {sub.hasAttendance ? `${sub.present}/${sub.total} attended` : 'No sessions held'}
                  </span>
                  {sub.hasAttendance ? (
                    <span className={sub.absent > 3 ? 'text-status-error-text font-semibold' : ''}>
                      {sub.absent} absent
                    </span>
                  ) : (
                    <span className="text-ink-faint">Upcoming</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {displaySubjects.length > 0 && (
        <div className="flex items-center justify-between pt-3 border-t border-line/50 text-xs text-ink-soft flex-wrap gap-2">
          <p>
            {activeSubjectsCount > 0 ? (
              <>
                <strong>{safeSubjectsCount}</strong> of <strong>{activeSubjectsCount}</strong> active{' '}
                {activeSubjectsCount === 1 ? 'course is' : 'courses are'} in compliance (≥ 75%
                attendance).
              </>
            ) : (
              <>
                <strong>{displaySubjects.length}</strong> enrolled{' '}
                {displaySubjects.length === 1 ? 'subject' : 'subjects'} registered for this semester.
              </>
            )}
          </p>
          {onViewAttendanceHistory && (
            <button
              onClick={onViewAttendanceHistory}
              className="text-primary font-bold hover:underline shrink-0 flex items-center gap-1 ml-auto cursor-pointer"
            >
              <span>View full attendance breakdown</span>
              <span>→</span>
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}
