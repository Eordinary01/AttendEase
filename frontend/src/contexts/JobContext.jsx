import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api from '../utils/api';

const JobContext = createContext({
  jobs: [],
  activeCount: 0,
  trackJob: () => {},
  cancelJob: () => {},
  dismissJob: () => {},
});

export const useJobs = () => useContext(JobContext);

export const JobProvider = ({ children, isAuthenticated }) => {
  const [jobs, setJobs] = useState([]);
  const [dismissedIds, setDismissedIds] = useState(() => new Set());
  const timerRef = useRef(null);

  const activeJobs = jobs.filter(
    (j) => (j.status === 'processing' || j.status === 'queued') && !dismissedIds.has(j.jobId)
  );

  const fetchActiveJobs = useCallback(async () => {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token || isAuthenticated === false) {
      setJobs([]);
      return;
    }
    try {
      const res = await api.get('/tasks/active', { skipUpgradeModal: true });
      if (res.data?.success && Array.isArray(res.data.data)) {
        setJobs(res.data.data);
      }
    } catch {
      // Quiet background poll error
    }
  }, [isAuthenticated]);

  // Adaptive polling: 1.5s when active tasks exist, 12s when idle (only when authenticated)
  useEffect(() => {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token || isAuthenticated === false) {
      setJobs([]);
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    fetchActiveJobs();

    const intervalMs = activeJobs.length > 0 ? 1500 : 12000;
    timerRef.current = setInterval(fetchActiveJobs, intervalMs);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetchActiveJobs, activeJobs.length, isAuthenticated]);

  const trackJob = useCallback((jobId) => {
    if (!jobId) return;
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.delete(jobId);
      return next;
    });
    fetchActiveJobs();
  }, [fetchActiveJobs]);

  const cancelJob = useCallback(async (jobId) => {
    try {
      await api.post(`/tasks/${jobId}/cancel`);
      fetchActiveJobs();
    } catch {
      // Ignore
    }
  }, [fetchActiveJobs]);

  const dismissJob = useCallback((jobId) => {
    setDismissedIds((prev) => new Set([...prev, jobId]));
  }, []);

  return (
    <JobContext.Provider
      value={{
        jobs: jobs.filter((j) => !dismissedIds.has(j.jobId)),
        activeCount: activeJobs.length,
        trackJob,
        cancelJob,
        dismissJob,
      }}
    >
      {children}
    </JobContext.Provider>
  );
};

export default JobContext;
