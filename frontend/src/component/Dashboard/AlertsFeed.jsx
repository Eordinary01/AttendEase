import React from 'react';
import { motion } from 'framer-motion';
import { Megaphone } from 'lucide-react';
import EmptyState from '../common/ui/EmptyState';
import { formatDateReadable } from '../../utils/dateUtils';
import { cardEnter } from '../../utils/motion';

export default function AlertsFeed({ alerts = [], onSelectNotice, onViewAllAlerts }) {
  return (
    <motion.div
      initial={cardEnter.initial}
      animate={cardEnter.animate}
      transition={{ ...cardEnter.transition, delay: 0.2 }}
      className="rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-4 flex flex-col justify-between"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-line/50">
          <h3 className="text-base font-bold text-ink flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-primary" /> Notices &amp; Circulars
          </h3>
          <span className="text-xs font-semibold text-ink-muted">{alerts.length} Published</span>
        </div>

        {alerts.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="w-6 h-6 text-primary" />}
            title="No active announcements"
            description="Institution notices and circulars will be broadcast here."
            className="py-8"
          />
        ) : (
          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1 scrollbar-thin">
            {alerts.slice(0, 4).map((a, idx) => (
              <div
                key={a._id || idx}
                onClick={() => onSelectNotice && onSelectNotice(a)}
                className="p-3 rounded-xl bg-background border border-line/50 hover:border-primary/40 transition cursor-pointer space-y-1 shadow-xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <h4 className="text-xs font-bold text-ink truncate">
                    {a.title || 'Institution Notice'}
                  </h4>
                  <span className="text-[10px] text-ink-faint shrink-0 font-mono">
                    {formatDateReadable(a.createdAt, false, 'Recent')}
                  </span>
                </div>
                <p className="text-xs text-ink-soft line-clamp-2 leading-relaxed">{a.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {alerts.length > 4 && onViewAllAlerts && (
        <button
          onClick={onViewAllAlerts}
          className="text-xs text-primary font-semibold hover:underline text-left pt-3 border-t border-line/50 cursor-pointer"
        >
          View all {alerts.length} notices →
        </button>
      )}
    </motion.div>
  );
}
