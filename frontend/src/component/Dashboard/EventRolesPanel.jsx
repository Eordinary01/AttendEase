import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Calendar, Clock, Scan, ArrowRight } from 'lucide-react';
import { cardEnter } from '../../utils/motion';

export default function EventRolesPanel({
  activeEventAssignments = [],
  concludedEventAssignments = [],
  onNavigateEvent,
}) {
  if (activeEventAssignments.length === 0 && concludedEventAssignments.length === 0) {
    return null;
  }

  const labelMap = {
    'events:scan_entry': 'Gate Entry Scanner',
    'events:scan_exit': 'Gate Exit Verification',
    'events:view_roster': 'View Attendee Roster',
    'events:waive': 'Authorize Stay Waiver',
    'events:manage_roles': 'Delegate Sub-Roles',
    'events:manage': 'Manage Event Schedule',
  };

  return (
    <div className="space-y-4">
      {/* Active Roles */}
      {activeEventAssignments.length > 0 && (
        <motion.div
          {...cardEnter}
          className="rounded-2xl bg-status-success-bg/60 border border-status-success-border/60 p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-status-success-border/40">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-status-success-bg text-status-success-text">
                <Sparkles className="w-5 h-5 text-status-success-text" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-sm sm:text-base text-ink tracking-tight">
                    Your Event Roles
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-status-success-bg text-status-success-text border border-status-success-border">
                    {activeEventAssignments.length} Active{' '}
                    {activeEventAssignments.length === 1 ? 'Role' : 'Roles'}
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Roles assigned to you for upcoming events.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeEventAssignments.map((assignment) => {
              const ev = assignment.eventId;
              if (!ev) return null;
              const perms = assignment.permissions || [];
              const canScan =
                perms.includes('events:scan_entry') || perms.includes('events:scan_exit');
              const isCancelled = ev.status === 'Cancelled';
              const isCompleted = ev.status === 'Completed';

              return (
                <div
                  key={assignment._id}
                  className="p-4 rounded-xl bg-surface/90 border border-status-success-border/50 shadow-2xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-status-success-bg text-status-success-text border border-status-success-border">
                        {assignment.roleName}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                        {ev.category}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-sm text-ink line-clamp-1">
                        {ev.heading || ev.title}
                      </h4>
                      {ev.subHeading && (
                        <p className="text-xs text-primary font-medium line-clamp-1 mt-0.5">
                          {ev.subHeading}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 text-xs text-ink-muted font-mono pt-1">
                      <div className="flex items-center gap-1.5 truncate">
                        <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span>
                          Starts:{' '}
                          {new Date(ev.startDate).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                          at{' '}
                          {new Date(ev.startDate).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 truncate">
                        <Clock className="w-3.5 h-3.5 text-status-error-text shrink-0" />
                        <span>
                          Ends:{' '}
                          {new Date(ev.endDate).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                          at{' '}
                          {new Date(ev.endDate).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    {/* Permissions */}
                    <div className="pt-2 border-t border-line/60 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">
                        Your Permissions:
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {perms.map((p) => (
                          <span
                            key={p}
                            className="px-2 py-0.5 rounded text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20"
                          >
                            ✓ {labelMap[p] || p}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-3 border-t border-line/60 flex items-center justify-between gap-2">
                    {canScan && !isCancelled && !isCompleted && (
                      <a
                        href={`/events/scanner?eventId=${ev._id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-primary text-on-primary hover:opacity-95 transition shadow-xs"
                      >
                        <Scan className="w-3.5 h-3.5" />
                        <span>Open Scanner</span>
                      </a>
                    )}

                    {onNavigateEvent && (
                      <button
                        type="button"
                        onClick={() => onNavigateEvent(ev._id)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline ml-auto cursor-pointer"
                      >
                        <span>View Event Details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Concluded Roles */}
      {concludedEventAssignments.length > 0 && (
        <div className="rounded-2xl bg-surface-subtle/50 border border-line p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-ink-muted" />
              <h4 className="font-bold text-xs uppercase tracking-wider text-ink-muted">
                Past Events
              </h4>
            </div>
            <span className="text-[10px] font-bold text-ink-faint">
              {concludedEventAssignments.length}{' '}
              {concludedEventAssignments.length === 1 ? 'Duty' : 'Duties'} Completed
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {concludedEventAssignments.map((assignment) => {
              const ev = assignment.eventId;
              if (!ev) return null;
              return (
                <div
                  key={assignment._id}
                  className="p-3.5 rounded-xl bg-surface border border-line/60 flex items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs text-ink truncate">
                        {ev.heading || ev.title}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-surface-subtle text-ink-muted border border-line">
                        {assignment.roleName}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5 truncate">
                      Concluded{' '}
                      {new Date(ev.endDate).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}{' '}
                      • Completed
                    </p>
                  </div>

                  {onNavigateEvent && (
                    <button
                      type="button"
                      onClick={() => onNavigateEvent(ev._id)}
                      className="text-xs font-bold text-primary hover:underline shrink-0 cursor-pointer"
                    >
                      Details
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
