import React, { useState } from "react";
import { Calendar } from "lucide-react";
import ERPCard from "./ERPCard";
import UniversalSpinner from "../ui/UniversalSpinner";
import { formatWeekday } from "../../../utils/dateUtils";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function ERPWeeklyTimetable({
  timetable = [],
  loading = false,
  onRefresh,
}) {
  const todayName = formatWeekday(new Date(), "long");
  const [activeDay, setActiveDay] = useState(
    DAYS.includes(todayName) ? todayName : "Monday"
  );

  const slotsByDay = timetable.reduce((acc, item) => {
    const day = item.day || item.dayOfWeek || "Monday";
    if (!acc[day]) acc[day] = [];
    acc[day].push(item);
    return acc;
  }, {});

  const currentSlots = slotsByDay[activeDay] || [];

  return (
    <ERPCard
      title="Class Time Table"
      onRefresh={onRefresh}
      isRefreshing={loading}
      bodyClassName="p-0"
    >
      {/* Day Selector Ribbon: Clean hairline divider, no rainbow border */}
      <div className="flex border-b border-line/60 overflow-x-auto bg-surface-subtle/50 scrollbar-none">
        {DAYS.map((day) => {
          const isSelected = activeDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setActiveDay(day)}
              className={`flex-1 min-w-[75px] py-2 px-1 text-center text-xs font-semibold transition-all relative whitespace-nowrap cursor-pointer ${
                isSelected
                  ? "text-primary font-bold bg-primary/10"
                  : "text-ink-muted hover:text-ink hover:bg-surface-subtle"
              }`}
            >
              {day}
              {isSelected && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
          );
        })}
      </div>

      {/* Slots Matrix for Selected Day */}
      <div className="p-3 divide-y divide-line/60 overflow-y-auto max-h-56 scrollbar-thin">
        {loading ? (
          <UniversalSpinner size="sm" label="Loading timetable..." className="py-4" />
        ) : currentSlots.length === 0 ? (
          <div className="p-8 text-center bg-surface-subtle/50 flex flex-col items-center justify-center space-y-2 rounded-xl">
            <Calendar className="w-8 h-8 text-ink-muted/60" />
            <p className="text-xs font-semibold text-ink-muted">No lectures scheduled on {activeDay}.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {currentSlots.map((slot, idx) => {
              const code = slot.subject?.subjectCode || slot.subjectCode || "SUB";
              const name = slot.subject?.subjectName || slot.subjectName || "Subject Name";
              const teacher = slot.teacher?.name || slot.teacherName || "Designated Faculty";
              const room = slot.roomNumber || slot.room || "Room 101";
              const time = slot.timeSlot || slot.time || `0${idx + 9}:00 - 0${idx + 10}:00`;

              return (
                <div
                  key={slot._id || idx}
                  className="p-3 rounded-xl bg-surface border border-line/70 flex items-center justify-between text-xs hover:border-primary/40 hover:bg-surface-subtle/40 transition-colors shadow-2xs"
                >
                  <div className="min-w-0 pr-2 text-left">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-primary font-mono text-[11px]">
                        [{code}]
                      </span>
                      <span className="font-semibold text-ink truncate">
                        {name}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5">
                      {teacher} · <span className="text-ink-faint">{room}</span>
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-ink-muted bg-surface-subtle px-2 py-1 rounded-lg border border-line/80 font-mono tnum shrink-0">
                    {time}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ERPCard>
  );
}
