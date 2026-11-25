import React from 'react';
import { motion } from 'framer-motion';
import { CalendarDays } from 'lucide-react';
import EmptyState from '../common/ui/EmptyState';
import { getDateBadgeParts } from '../../utils/dateUtils';
import { cardEnter } from '../../utils/motion';

export default function CalendarStrip({
  displayedCalendarEvents = [],
  currentMonthEvents = [],
  upcomingEvents = [],
  currentMonthName = '',
  totalHolidays = 0,
  onViewCalendar,
}) {
  return (
    <motion.div
      initial={cardEnter.initial}
      animate={cardEnter.animate}
      transition={{ ...cardEnter.transition, delay: 0.15 }}
      className="rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-4 flex flex-col justify-between"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-line/50">
          <h3 className="text-base font-bold text-ink flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-primary" /> Academic Calendar
          </h3>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-bold font-mono">
            {currentMonthEvents.length > 0
              ? `${currentMonthName} (${currentMonthEvents.length})`
              : `Upcoming (${upcomingEvents.length})`}
          </span>
        </div>

        {displayedCalendarEvents.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="w-6 h-6 text-primary" />}
            title="No upcoming events"
            description="University calendar schedule will appear here."
            className="py-8"
          />
        ) : (
          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1 scrollbar-thin">
            {displayedCalendarEvents.map((h, idx) => {
              const { month: monthStr, day: dayNum, weekday: dayName } = getDateBadgeParts(
                h.date || h.startDate
              );

              return (
                <div
                  key={h._id || idx}
                  className="p-3 rounded-xl bg-background border border-line/50 flex items-center gap-3 hover:border-primary/40 transition shadow-xs"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex flex-col items-center justify-center text-primary shrink-0">
                    <span className="text-[9px] font-bold uppercase leading-none font-mono">
                      {monthStr}
                    </span>
                    <span className="text-xs font-black leading-tight mt-0.5">{dayNum}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-bold text-ink truncate">{h.title}</h4>
                    <div className="flex items-center gap-1.5 text-[11px] text-ink-soft mt-0.5 font-mono">
                      <span>{dayName}</span>
                      <span>•</span>
                      <span className="capitalize font-semibold text-primary">
                        {h.type || 'Holiday'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {totalHolidays > 5 && onViewCalendar && (
        <button
          onClick={onViewCalendar}
          className="text-xs text-primary font-semibold hover:underline text-left pt-3 border-t border-line/50 cursor-pointer"
        >
          View full academic schedule →
        </button>
      )}
    </motion.div>
  );
}
