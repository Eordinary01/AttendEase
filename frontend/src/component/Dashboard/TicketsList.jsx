import React from 'react';
import { motion } from 'framer-motion';
import { Ticket, FileText, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import Badge from '../common/ui/Badge';
import EmptyState from '../common/ui/EmptyState';
import { formatDateReadable } from '../../utils/dateUtils';
import { cardEnter } from '../../utils/motion';

export default function TicketsList({
  tickets = [],
  pendingTicketsCount = 0,
  onCreateProof,
  onFileClick,
}) {
  return (
    <motion.div
      initial={cardEnter.initial}
      animate={cardEnter.animate}
      transition={{ ...cardEnter.transition, delay: 0.25 }}
      className="rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-4 flex flex-col justify-between"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-line/50">
          <h3 className="text-base font-bold text-ink flex items-center gap-2">
            <Ticket className="w-4 h-4 text-primary" /> Absence Proofs
          </h3>
          <span
            className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
              pendingTicketsCount > 0
                ? 'bg-status-warning-bg text-status-warning-text border border-status-warning-border'
                : 'bg-status-success-bg text-status-success-text border border-status-success-border'
            }`}
          >
            {pendingTicketsCount > 0 ? `${pendingTicketsCount} In Review` : 'All Verified'}
          </span>
        </div>

        {tickets.length === 0 ? (
          <EmptyState
            icon={<Ticket className="w-6 h-6 text-primary" />}
            title="No absence proof tickets raised"
            description="Submit medical certificates or duty leaves to maintain attendance compliance."
            action={{
              label: '+ New Proof',
              onClick: onCreateProof,
            }}
            className="py-8"
          />
        ) : (
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1 scrollbar-thin">
            {tickets.map((t, idx) => {
              const status = t.verificationStatus || t.status || 'pending';
              const tone =
                status === 'approved' || status === 'verified'
                  ? 'success'
                  : status === 'rejected'
                  ? 'danger'
                  : 'warning';

              return (
                <div
                  key={t._id || idx}
                  className="p-3 rounded-xl bg-background border border-line/50 space-y-2 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-bold text-ink truncate">
                        {t.subjectId?.subjectName || t.subjectName || 'Course Session'}
                      </h4>
                      <p className="text-[11px] text-ink-soft mt-0.5 line-clamp-1">
                        {t.reasonDescription || 'Leave proof submitted'}
                      </p>
                    </div>
                    <Badge tone={tone} size="sm">
                      {status.toUpperCase()}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-ink-muted font-mono pt-1 border-t border-line/30">
                    <span>Date: {formatDateReadable(t.absenceDate || t.createdAt, false)}</span>
                    {t.files && t.files.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onFileClick && onFileClick(t._id, t.files[0])}
                        className="text-primary font-bold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>View ({t.files.length})</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {tickets.length > 0 && onCreateProof && (
        <button
          onClick={onCreateProof}
          className="text-xs text-primary font-semibold hover:underline text-left pt-3 border-t border-line/50 cursor-pointer"
        >
          + Submit another leave certificate
        </button>
      )}
    </motion.div>
  );
}
