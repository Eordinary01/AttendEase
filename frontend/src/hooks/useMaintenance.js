import { useState, useEffect, useCallback } from 'react';
import api from '../utils/api';

export const useMaintenance = () => {
  const [isMaintenance, setIsMaintenance] = useState(false);
  const [isScheduled, setIsScheduled] = useState(false);
  const [maintenanceData, setMaintenanceData] = useState(null);
  const [scheduledData, setScheduledData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bypassActive, setBypassActive] = useState(() => {
    return (
      !!sessionStorage.getItem('attendease:maintenance_bypass_token') ||
      !!localStorage.getItem('attendease:maintenance_bypass_token')
    );
  });
  const [countdown, setCountdown] = useState({ hours: 0, minutes: 0, seconds: 0, totalSeconds: 0 });
  const [scheduledCountdown, setScheduledCountdown] = useState({ hours: 0, minutes: 0, seconds: 0, totalSeconds: 0 });

  const calculateCountdown = useCallback((targetDate) => {
    if (!targetDate) return { hours: 0, minutes: 0, seconds: 0, totalSeconds: 0 };
    const diff = Math.max(0, Math.floor((new Date(targetDate).getTime() - Date.now()) / 1000));
    const hours = Math.floor(diff / 3600);
    const minutes = Math.floor((diff % 3600) / 60);
    const seconds = diff % 60;
    return { hours, minutes, seconds, totalSeconds: diff };
  }, []);

  const checkStatus = useCallback(async () => {
    try {
      const subdomain = localStorage.getItem('tenantSubdomain');
      const res = await api.get('/maintenance/status', {
        params: subdomain && subdomain !== 'demo' ? { subdomain } : {},
      });

      if (res.data?.success && res.data?.data) {
        const { global, tenant } = res.data.data;
        const now = new Date();

        const activeItem = (tenant && tenant.isActive) ? tenant : (global && global.isActive) ? global : null;
        
        const isGlobalScheduled =
          global?.isEnabled &&
          global?.startAt &&
          new Date(global.startAt) > now;

        const isTenantScheduled =
          tenant?.isEnabled &&
          tenant?.startAt &&
          new Date(tenant.startAt) > now;

        const scheduledItem = isTenantScheduled ? tenant : isGlobalScheduled ? global : null;
        const currentRole = localStorage.getItem('role');

        const isTenantActive = Boolean(tenant && tenant.isActive);
        const isAdminBypassingTenant = isTenantActive && currentRole === 'admin';

        if (activeItem && !bypassActive && currentRole !== 'super_admin' && !isAdminBypassingTenant) {
          setIsMaintenance(true);
          setIsScheduled(false);
          setMaintenanceData(activeItem);
          setScheduledData(null);
          if (activeItem.endAt) {
            setCountdown(calculateCountdown(activeItem.endAt));
          }
        } else if (scheduledItem && currentRole !== 'super_admin') {
          setIsMaintenance(false);
          setIsScheduled(true);
          setMaintenanceData(null);
          setScheduledData(scheduledItem);
          setScheduledCountdown(calculateCountdown(scheduledItem.startAt));
        } else {
          setIsMaintenance(false);
          setIsScheduled(false);
          setMaintenanceData(null);
          setScheduledData(null);
        }
      }
    } catch (err) {
      // If endpoint itself 503s with maintenance data
      const currentRole = localStorage.getItem('role');
      const isTenant = err.response?.data?.scope === 'tenant';
      if (
        err.response?.status === 503 &&
        err.response?.data?.maintenance &&
        currentRole !== 'super_admin' &&
        !(isTenant && currentRole === 'admin')
      ) {
        setIsMaintenance(true);
        setIsScheduled(false);
        setMaintenanceData(err.response.data);
        if (err.response.data.endAt) {
          setCountdown(calculateCountdown(err.response.data.endAt));
        }
      }
    } finally {
      setLoading(false);
    }
  }, [bypassActive, calculateCountdown]);

  // Initial check and periodic polling every 20 seconds
  useEffect(() => {
    checkStatus();
    const interval = setInterval(checkStatus, 20000);
    return () => clearInterval(interval);
  }, [checkStatus]);

  // Countdown timer for ACTIVE maintenance
  useEffect(() => {
    if (!isMaintenance || !maintenanceData?.endAt) return;

    const timer = setInterval(() => {
      const cd = calculateCountdown(maintenanceData.endAt);
      setCountdown(cd);
      if (cd.totalSeconds <= 0) {
        checkStatus();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isMaintenance, maintenanceData, calculateCountdown, checkStatus]);

  // Countdown timer for SCHEDULED advance notice
  useEffect(() => {
    if (!isScheduled || !scheduledData?.startAt) return;

    const timer = setInterval(() => {
      const cd = calculateCountdown(scheduledData.startAt);
      setScheduledCountdown(cd);
      if (cd.totalSeconds <= 0) {
        // Scheduled time arrived - transition to active lockdown
        checkStatus();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isScheduled, scheduledData, calculateCountdown, checkStatus]);

  // Listen to axios 503 event, real-time maintenance-triggered, and maintenance-ended events
  useEffect(() => {
    const handleTriggered = (e) => {
      const currentRole = localStorage.getItem('role');
      const detail = e.detail || {};
      const isTenant = detail.scope === 'tenant';
      if (currentRole === 'super_admin' || (isTenant && currentRole === 'admin')) return;

      const now = new Date();
      const isAdvance = detail.startAt && new Date(detail.startAt) > now;

      if (isAdvance) {
        setIsScheduled(true);
        setIsMaintenance(false);
        setScheduledData(detail);
        setScheduledCountdown(calculateCountdown(detail.startAt));
      } else if (!bypassActive) {
        setIsMaintenance(true);
        setIsScheduled(false);
        setMaintenanceData(detail);
        if (detail.endAt) {
          setCountdown(calculateCountdown(detail.endAt));
        }
      }
    };

    const handleEnded = () => {
      setIsMaintenance(false);
      setIsScheduled(false);
      setMaintenanceData(null);
      setScheduledData(null);
    };

    window.addEventListener('attendease:maintenance-triggered', handleTriggered);
    window.addEventListener('attendease:maintenance-ended', handleEnded);
    return () => {
      window.removeEventListener('attendease:maintenance-triggered', handleTriggered);
      window.removeEventListener('attendease:maintenance-ended', handleEnded);
    };
  }, [bypassActive, calculateCountdown]);

  // Apply bypass token
  const applyBypassToken = (token) => {
    if (!token) return false;
    const cleanToken = token.trim();
    sessionStorage.setItem('attendease:maintenance_bypass_token', cleanToken);
    setBypassActive(true);
    setIsMaintenance(false);
    window.location.reload();
    return true;
  };

  // Clear bypass
  const clearBypass = () => {
    sessionStorage.removeItem('attendease:maintenance_bypass_token');
    localStorage.removeItem('attendease:maintenance_bypass_token');
    setBypassActive(false);
    checkStatus();
  };

  return {
    isMaintenance,
    isScheduled,
    maintenanceData,
    scheduledData,
    loading,
    countdown,
    scheduledCountdown,
    bypassActive,
    checkStatus,
    applyBypassToken,
    clearBypass,
  };
};

export default useMaintenance;
