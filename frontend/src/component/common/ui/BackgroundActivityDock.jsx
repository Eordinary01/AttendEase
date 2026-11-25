import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { 
  Loader2, 
  CheckCircle2, 
  AlertCircle, 
  ChevronDown, 
  ChevronUp, 
  X, 
  Layers 
} from 'lucide-react';
import { useJobs } from '../../../contexts/JobContext';
import Progress from './Progress';

export const BackgroundActivityDock = () => {
  const { jobs, activeCount, cancelJob, dismissJob } = useJobs();
  const [minimized, setMinimized] = useState(false);

  if (!jobs || jobs.length === 0) {
    return null;
  }

  const primaryJob = jobs[0];
  const isWorking = activeCount > 0;

  return (
    <aside aria-label="Background activity tasks" className="fixed bottom-5 right-5 z-40 max-w-sm w-full pointer-events-none select-none">
      <AnimatePresence>
        {minimized ? (
          /* Minimized Compact Activity Pill */
          <motion.div
            key="minimized-pill"
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="pointer-events-auto ml-auto flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-surface/95 backdrop-blur-md border border-line-strong shadow-pop text-ink cursor-pointer hover:border-primary/40 transition-colors"
            onClick={() => setMinimized(false)}
          >
            {isWorking ? (
              <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />
            )}
            <span className="text-xs font-semibold truncate max-w-[180px]">
              {isWorking
                ? `${activeCount} task${activeCount > 1 ? 's' : ''} in progress (${primaryJob.progress?.percentage || 0}%)`
                : 'Background work complete'}
            </span>
            <ChevronUp className="w-3.5 h-3.5 text-ink-muted shrink-0" />
          </motion.div>
        ) : (
          /* Expanded Activity Dock Card */
          <motion.div
            key="expanded-dock"
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95 }}
            className="pointer-events-auto bg-surface/95 backdrop-blur-md rounded-2xl border border-line-strong shadow-pop overflow-hidden"
          >
            {/* Roofline Strip */}
            <div className="h-[2px] w-full bg-gradient-to-r from-primary via-primary-light to-secondary shrink-0" />

            {/* Header */}
            <div className="px-4 py-2.5 border-b border-line flex items-center justify-between bg-surface-subtle/50">
              <div className="flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-bold text-ink tracking-tight">
                  Background Activity
                </span>
                {activeCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                    {activeCount} active
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                  title="Minimize"
                  aria-label="Minimize dock"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Tasks List */}
            <div className="max-h-64 overflow-y-auto divide-y divide-line/50 p-2 space-y-2">
              {jobs.map((job) => {
                const isCompleted = job.status === 'completed';
                const isFailed = job.status === 'failed';
                const percentage = job.progress?.percentage || 0;

                return (
                  <div key={job.jobId} className="p-2 space-y-1.5 rounded-xl hover:bg-surface-subtle/40 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />
                        ) : isFailed ? (
                          <AlertCircle className="w-4 h-4 text-status-error-text shrink-0" />
                        ) : (
                          <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-ink truncate leading-tight">
                          {job.title}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => dismissJob(job.jobId)}
                        className="p-1 text-ink-muted hover:text-ink rounded-md transition-colors cursor-pointer shrink-0"
                        title="Dismiss"
                        aria-label="Dismiss task"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Progress Bar */}
                    {!isFailed && (
                      <Progress
                        value={percentage}
                        tone={isCompleted ? 'success' : 'primary'}
                        size="sm"
                        showLabel={false}
                      />
                    )}

                    {/* Progress Meta Subtext */}
                    <div className="flex items-center justify-between text-[11px] text-ink-muted font-mono tnum">
                      <span className="truncate pr-2">
                        {job.message || (isCompleted ? 'Finished' : 'Processing...')}
                      </span>
                      <span className="font-bold shrink-0">
                        {isCompleted ? '100%' : `${percentage}%`}
                      </span>
                    </div>

                    {isFailed && job.error && (
                      <p className="text-[10px] text-status-error-text font-medium leading-tight">
                        {job.error}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
};

export default BackgroundActivityDock;
