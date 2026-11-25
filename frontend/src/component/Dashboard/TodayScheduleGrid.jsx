import React from 'react';
import { motion } from 'framer-motion';
import { Clock } from 'lucide-react';
import EmptyState from '../common/ui/EmptyState';
import { cardEnter } from '../../utils/motion';

export default function TodayScheduleGrid({
  todaySchedule = [],
  currentDayName = '',
  onViewTimetable,
}) {
  return (
    <motion.div
      initial={cardEnter.initial}
      animate={cardEnter.animate}
      transition={{ ...cardEnter.transition, delay: 0.1 }}
      className="rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-line/50">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-primary shrink-0" />
          <h3 className="text-base font-bold text-ink">
            Today's Academic Agenda — {currentDayName}
          </h3>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <span className="text-xs font-semibold text-primary px-2.5 py-0.5 rounded-full bg-primary/10 whitespace-nowrap">
            {todaySchedule.length} {todaySchedule.length === 1 ? 'Class' : 'Classes'} Scheduled
          </span>
          {onViewTimetable && (
            <button
              onClick={onViewTimetable}
              className="text-xs text-primary font-bold hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Full Timetable</span>
              <span>→</span>
            </button>
          )}
        </div>
      </div>

      {todaySchedule.length === 0 ? (
        <EmptyState
          icon={<Clock className="w-5 h-5 text-ink-muted" />}
          title="No lectures scheduled for today"
          description="Enjoy your study day or catch up on coursework."
          className="py-6"
        />
      ) : (
        <>
          {/* Desktop Grid */}
          <div className="hidden sm:grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {todaySchedule.map((slot, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-background border border-line/60 hover:border-primary/40 transition space-y-2 flex flex-col justify-between shadow-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-primary px-2 py-0.5 rounded bg-primary/10">
                      {slot.subjectCode || slot.subject?.subjectCode || `P${idx + 1}`}
                    </span>
                    <span className="font-mono text-ink-soft">
                      {slot.room ? `Room ${slot.room}` : 'Main Hall'}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-ink truncate mt-1">
                    {slot.subject?.subjectName || slot.subjectName || 'Lecture Session'}
                  </h4>
                </div>
                <div className="text-[11px] font-semibold text-ink-muted font-mono pt-2 border-t border-line/40 flex items-center justify-between">
                  <span>Time</span>
                  <span>{slot.time || `${slot.startTime || '09:00'} - ${slot.endTime || '10:00'}`}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Mobile Horizontal Snap-Scroll */}
          <div className="sm:hidden flex overflow-x-auto snap-x snap-mandatory gap-3 pb-2 -mx-1 px-1 scrollbar-thin">
            {todaySchedule.map((slot, idx) => (
              <div
                key={idx}
                className="snap-start shrink-0 w-[75vw] p-4 rounded-xl bg-background border border-line/60 space-y-2 flex flex-col justify-between shadow-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-primary px-2 py-0.5 rounded bg-primary/10">
                      {slot.subjectCode || slot.subject?.subjectCode || `P${idx + 1}`}
                    </span>
                    <span className="font-mono text-ink-soft">
                      {slot.room ? `Room ${slot.room}` : 'Main Hall'}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-ink truncate mt-1">
                    {slot.subject?.subjectName || slot.subjectName || 'Lecture Session'}
                  </h4>
                </div>
                <div className="text-[11px] font-semibold text-ink-muted font-mono pt-2 border-t border-line/40 flex items-center justify-between">
                  <span>Time</span>
                  <span>{slot.time || `${slot.startTime || '09:00'} - ${slot.endTime || '10:00'}`}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </motion.div>
  );
}
