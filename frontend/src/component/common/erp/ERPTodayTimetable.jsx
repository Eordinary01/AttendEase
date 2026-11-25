import React from "react";
import { Clock, MapPin, User, Calendar } from "lucide-react";
import ERPCard from "./ERPCard";
import UniversalSpinner from "../ui/UniversalSpinner";
import { formatWeekday } from "../../../utils/dateUtils";

export default function ERPTodayTimetable({
  schedule = [],
  loading = false,
  onRefresh,
  currentDayName = "",
}) {
  const day = currentDayName || formatWeekday(new Date(), "long");

  return (
    <ERPCard
      title="Today's Time Table"
      badge={day}
      onRefresh={onRefresh}
      isRefreshing={loading}
      bodyClassName="p-0"
    >
      {/* Table Header Bar: Clean single hairline bottom border */}
      <div className="grid grid-cols-12 px-4 py-2.5 bg-surface-subtle/80 border-b border-line text-[11px] font-bold text-ink-muted uppercase tracking-wider">
        <div className="col-span-4 flex items-center gap-1.5 text-left">
          <Clock className="w-3 h-3 text-primary" />
          <span>Slot</span>
        </div>
        <div className="col-span-8 flex items-center gap-1 text-left">
          <span>Course / Faculty</span>
        </div>
      </div>

      {/* Table Content */}
      <div className="divide-y divide-line/60 overflow-y-auto max-h-56 scrollbar-thin">
        {loading ? (
          <UniversalSpinner size="sm" label="Loading today's schedule..." className="py-6" />
        ) : schedule.length === 0 ? (
          <div className="p-8 text-center bg-surface-subtle/50 flex flex-col items-center justify-center space-y-2">
            <Calendar className="w-8 h-8 text-ink-muted/60" />
            <p className="text-xs font-semibold text-ink-muted">No classes scheduled for today ({day}).</p>
          </div>
        ) : (
          schedule.map((item, idx) => {
            const subjectCode = item.subject?.subjectCode || item.subjectCode || "SUB";
            const subjectName = item.subject?.subjectName || item.subjectName || "Subject";
            const teacherName = item.teacher?.name || item.teacherName || "Faculty Assigned";
            const room = item.roomNumber || item.room || "Room 101";
            const timeSlot = item.timeSlot || item.time || `0${idx + 9}:00 - 0${idx + 10}:00`;

            return (
              <div
                key={item._id || idx}
                className="grid grid-cols-12 px-4 py-2.5 items-center hover:bg-surface-subtle/60 transition-colors text-xs"
              >
                <div className="col-span-4 pr-2 text-left">
                  <span className="font-semibold text-ink text-[11px] font-mono tnum block truncate">
                    {timeSlot}
                  </span>
                  <span className="text-[10px] text-ink-muted flex items-center gap-1 mt-0.5">
                    <MapPin className="w-2.5 h-2.5 text-primary" />
                    {room}
                  </span>
                </div>

                <div className="col-span-8 min-w-0 text-left">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-primary font-mono text-xs truncate">
                      [{subjectCode}]
                    </span>
                    <span className="font-medium text-ink truncate text-xs">
                      {subjectName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-ink-muted mt-0.5 truncate">
                    <User className="w-2.5 h-2.5 text-ink-faint" />
                    <span>{teacherName}</span>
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
