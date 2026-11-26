import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Scan,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Search,
  Camera,
  CameraOff,
  UserCheck,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import useCameraPermission from '../../hooks/useCameraPermission';
import CameraPermissionPrompt from '../common/CameraPermissionPrompt';

export default function EventScanner() {
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [scanMode, setScanMode] = useState('check-in'); // 'check-in' | 'check-out'
  const [cameraActive, setCameraActive] = useState(false);
  const [manualRollNo, setManualRollNo] = useState('');
  const [processing, setProcessing] = useState(false);

  const [lastScanResult, setLastScanResult] = useState(null);
  const [recentScans, setRecentScans] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorInfo, setErrorInfo] = useState(null);

  const {
    status: permissionStatus,
    errorInfo: permissionErrorInfo,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    refreshDevices,
  } = useCameraPermission();

  const html5QrCodeRef = useRef(null);
  const responseTimeoutRef = useRef(null);

  // Auto-dismiss response / error card after 4 seconds
  const triggerResponseTimeout = useCallback(() => {
    if (responseTimeoutRef.current) {
      clearTimeout(responseTimeoutRef.current);
    }
    responseTimeoutRef.current = setTimeout(() => {
      setLastScanResult(null);
      setErrorMsg('');
    }, 4000);
  }, []);
  const scannerContainerId = 'event-gate-qr-reader';

  // Load upcoming and ongoing events
  useEffect(() => {
    api
      .get('/events?timeframe=upcoming')
      .then((res) => {
        if (res.data?.success) {
          const list = res.data.data || [];
          setEvents(list);
          const urlParams = new URLSearchParams(window.location.search);
          const queryEventId = urlParams.get('eventId');
          if (queryEventId && list.some((e) => e._id === queryEventId)) {
            setSelectedEventId(queryEventId);
          } else if (list.length > 0) {
            setSelectedEventId(list[0]._id);
          }
        }
      })
      .catch(() => {});
  }, []);

  const activeEvent = events.find((e) => e._id === selectedEventId);

  // Process a scanned student ID or parsed QR payload
  const handleScanPayload = useCallback(
    async (decodedText) => {
      if (processing || !selectedEventId) return;
      setProcessing(true);
      setErrorMsg('');

      try {
        let studentId = decodedText.trim();
        // Handle JSON or signed token payloads (e.g. from student dynamic pass: {"studentId": "...", "timestamp": ...})
        try {
          const parsed = JSON.parse(decodedText);
          if (parsed && (parsed.studentId || parsed.id || parsed._id)) {
            studentId = parsed.studentId || parsed.id || parsed._id;
          }
        } catch {
          // Plain studentId or rollNo
        }

        const endpoint = scanMode === 'check-in' ? `/events/${selectedEventId}/check-in` : `/events/${selectedEventId}/check-out`;

        const res = await api.post(endpoint, {
          studentId,
          checkInMethod: 'QR',
          checkOutMethod: 'QR',
        });

        if (res.data?.success) {
          const att = res.data.data;
          const resultObj = {
            success: true,
            message: res.data.message,
            mode: scanMode,
            status: att.status,
            durationMinutes: att.durationMinutes || 0,
            timestamp: new Date(),
          };
          setLastScanResult(resultObj);
          setRecentScans((prev) => [resultObj, ...prev.slice(0, 9)]);
          triggerResponseTimeout();
        }
      } catch (err) {
        const msg = err.response?.data?.message || 'Verification failed';
        setErrorMsg(msg);
        setLastScanResult({ success: false, message: msg, mode: scanMode, timestamp: new Date() });
        triggerResponseTimeout();
      } finally {
        setTimeout(() => setProcessing(false), 1200);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [processing, selectedEventId, scanMode]
  );

  // Start Camera QR Scanner
  const startScanner = useCallback(async () => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
    try {
      setErrorMsg('');
      setErrorInfo(null);
      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode(scannerContainerId);
      }
      const cameraConfig = selectedDeviceId
        ? { deviceId: { exact: selectedDeviceId } }
        : { facingMode: 'environment' };

      await html5QrCodeRef.current.start(
        cameraConfig,
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          handleScanPayload(decodedText);
        },
        () => {}
      );
      setCameraActive(true);
      refreshDevices();
    } catch (err) {
      const isNotAllowed =
        err?.name === 'NotAllowedError' ||
        String(err?.message || err).includes('NotAllowedError') ||
        String(err?.message || err).includes('Permission');
      const isNotReadable =
        err?.name === 'NotReadableError' ||
        String(err?.message || err).includes('NotReadableError');

      const parsed = {
        type: isNotAllowed ? 'NotAllowedError' : isNotReadable ? 'NotReadableError' : err?.name || 'Unknown',
        message: isNotAllowed
          ? 'Camera permission denied or blocked.'
          : isNotReadable
          ? 'Camera is held by another application.'
          : err?.message || 'Permission denied',
        action: isNotAllowed
          ? 'Click the lock icon in the address bar to allow camera access.'
          : 'Please verify camera permissions.',
      };
      setErrorInfo(parsed);
      setErrorMsg('Failed to access camera: ' + parsed.message);
      setCameraActive(false);
    }
  }, [handleScanPayload, selectedDeviceId, refreshDevices]);

  const stopScanner = useCallback(async () => {
    try {
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        await html5QrCodeRef.current.stop();
        html5QrCodeRef.current.clear();
      }
      setCameraActive(false);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        html5QrCodeRef.current.stop().catch(() => {});
      }
      if (responseTimeoutRef.current) {
        clearTimeout(responseTimeoutRef.current);
      }
    };
  }, []);

  // Manual roll number verification
  const handleManualLookup = async (e) => {
    e.preventDefault();
    if (!manualRollNo.trim()) return;

    try {
      const userRes = await api.get(`/users/students/search?q=${encodeURIComponent(manualRollNo.trim())}`);
      const students = userRes.data?.data?.students || userRes.data?.data || [];
      if (students.length === 0) {
        setErrorMsg(`Student with roll number "${manualRollNo}" not found.`); triggerResponseTimeout();
        return;
      }
      const student = students[0];
      await handleScanPayload(student._id);
      setManualRollNo('');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Student lookup failed'); triggerResponseTimeout();
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-surface border border-line/70 shadow-card">
        <div>
          <div className="flex items-center gap-2">
            <Scan className="w-6 h-6 text-primary" />
            <h1 className="text-xl font-extrabold text-ink tracking-tight">Event Gate Scanner</h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary uppercase font-mono">
              Live Gatekeeper
            </span>
          </div>
          <p className="text-xs text-ink-muted mt-1">
            Two-way entry and exit verification with dynamic minimum stay duration auditing.
          </p>
        </div>

        {/* Mode Segmented Toggle */}
        <div className="flex items-center rounded-xl p-1 bg-surface-subtle border border-line">
          <button
            type="button"
            onClick={() => setScanMode('check-in')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              scanMode === 'check-in'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Entry Check-In</span>
          </button>
          <button
            type="button"
            onClick={() => setScanMode('check-out')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              scanMode === 'check-out'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Exit Check-Out</span>
          </button>
        </div>
      </div>

      {/* Event Selector & Info */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div>
            <label className="block text-xs font-bold text-ink mb-1">Target Event</label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full h-9 px-3 text-xs rounded-xl border border-line bg-surface text-ink outline-none focus:border-primary"
            >
              {events.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.title} ({e.venue})
                </option>
              ))}
            </select>
          </div>
          {activeEvent && (
            <div className="flex items-center gap-4 text-xs font-mono text-ink-muted p-2 rounded-xl bg-surface-subtle border border-line">
              <div>
                <span className="text-[10px] uppercase font-bold text-ink-faint block">Min Stay</span>
                <strong className="text-ink">{activeEvent.minStayMinutes} Mins</strong>
              </div>
              <div className="border-l border-line pl-4">
                <span className="text-[10px] uppercase font-bold text-ink-faint block">Venue</span>
                <strong className="text-ink truncate">{activeEvent.venue}</strong>
              </div>
              <div className="border-l border-line pl-4">
                <span className="text-[10px] uppercase font-bold text-ink-faint block">Late Cutoff</span>
                <strong className="text-ink">{activeEvent.lateEntryCutoffMinutes || 0} Mins</strong>
              </div>
              <div className="border-l border-line pl-4">
                <span className="text-[10px] uppercase font-bold text-ink-faint block">Certificates</span>
                <strong className={activeEvent.certificatesEnabled ? 'text-emerald-600' : 'text-ink-muted'}>
                  {activeEvent.certificatesEnabled ? 'Enabled' : 'Disabled'}
                </strong>
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Timing & Gatekeeper Validation Banner */}
        {activeEvent && (() => {
          const now = new Date();
          const GATE_BUFFER = 15;
          const isCancelled = activeEvent.status === 'Cancelled';
          const isCompleted = activeEvent.status === 'Completed';
          const gateOpenTime = new Date(new Date(activeEvent.startDate).getTime() - GATE_BUFFER * 60000);
          const isFuture = now < gateOpenTime;
          const isLateCutoffExceeded = activeEvent.lateEntryCutoffMinutes > 0 && (now > new Date(new Date(activeEvent.startDate).getTime() + activeEvent.lateEntryCutoffMinutes * 60000));
          const isLive = now >= new Date(activeEvent.startDate) && now <= new Date(activeEvent.endDate);

          if (isCancelled) {
            return (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span><strong>Event Cancelled:</strong> This event was cancelled by administration. Gate check-in and check-out are disabled.</span>
              </div>
            );
          }
          if (isCompleted) {
            return (
              <div className="p-3 rounded-xl bg-slate-500/10 border border-slate-500/30 text-slate-700 dark:text-slate-300 text-xs flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                <span><strong>Event Completed:</strong> This event has already concluded. Gate session is closed.</span>
              </div>
            );
          }
          if (isFuture) {
            return (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <p className="font-bold">Gate Entry Closed — Event Has Not Started Yet</p>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    Starts on {new Date(activeEvent.startDate).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.
                    Gate check-in scanners will open 15 minutes prior to commencement.
                  </p>
                </div>
              </div>
            );
          }
          if (isLive) {
            return (
              <div className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2.5 ${isLateCutoffExceeded ? 'bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200' : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200'}`}>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0" />
                  <span><strong>Event In Progress:</strong> Live gate session active.</span>
                </div>
                <div className="font-mono text-[11px]">
                  {isLateCutoffExceeded ? (
                    <span className="text-rose-600 font-bold">Late Cutoff Passed ({activeEvent.lateEntryCutoffMinutes}m) — Staff waiver required</span>
                  ) : (
                    <span>Late entry cutoff: {activeEvent.lateEntryCutoffMinutes || 0}m after start</span>
                  )}
                </div>
              </div>
            );
          }
          return null;
        })()}
      </Card>

      {/* Real-time Error / Validation Banner */}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5 shadow-xs animate-in fade-in">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">{errorMsg}</span>
        </div>
      )}

      {/* Scanner Viewport */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-5 flex flex-col items-center justify-center min-h-[340px] text-center relative overflow-hidden bg-black/5 dark:bg-black/30 border-dashed">
            <div id={scannerContainerId} className={`w-full max-w-sm rounded-xl overflow-hidden ${cameraActive ? 'block' : 'hidden'}`} />

            {!cameraActive && (
              permissionStatus === 'denied' || errorInfo ? (
                <CameraPermissionPrompt
                  status={permissionStatus === 'denied' || errorInfo?.type === 'NotAllowedError' ? 'denied' : 'prompt'}
                  errorInfo={errorInfo || permissionErrorInfo}
                  featureName="Campus Event Check-in"
                  featureDescription="Allow camera access to scan attendee QR passes at the event entrance."
                  onRequestPermission={startScanner}
                  onRetry={startScanner}
                  devices={devices}
                  selectedDeviceId={selectedDeviceId}
                  onSelectDevice={setSelectedDeviceId}
                  className="w-full h-full min-h-[300px]"
                />
              ) : (
                <div className="space-y-3 py-8">
                  <div className="w-16 h-16 rounded-2xl bg-surface border border-line mx-auto flex items-center justify-center text-primary shadow-xs">
                    <Scan className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="font-bold text-ink text-sm">Gate Optical Scanner Inactive</h3>
                    <p className="text-xs text-ink-muted mt-1 max-w-xs mx-auto">
                      Activate camera scanner to verify dynamic student QR passes and face attendance.
                    </p>
                  </div>
                  {devices.length > 1 && (
                    <div className="w-full max-w-xs mx-auto text-left">
                      <select
                        value={selectedDeviceId}
                        onChange={(e) => setSelectedDeviceId(e.target.value)}
                        className="w-full px-2.5 py-1 text-xs border border-line rounded-lg bg-surface text-ink outline-none"
                      >
                        {devices.map((d) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <Button variant="primary" onClick={startScanner}>
                    <Camera className="w-4 h-4" />
                    <span>Activate Camera Scanner</span>
                  </Button>
                </div>
              )
            )}

            {cameraActive && (
              <div className="mt-3">
                <Button variant="secondary" size="sm" onClick={stopScanner}>
                  <CameraOff className="w-3.5 h-3.5" />
                  <span>Stop Scanner</span>
                </Button>
              </div>
            )}
          </Card>

          {/* Manual Fallback Entry */}
          <form onSubmit={handleManualLookup} className="flex gap-2">
            <input
              type="text"
              value={manualRollNo}
              onChange={(e) => setManualRollNo(e.target.value)}
              placeholder="Or enter student Roll Number manually (e.g. CS-2026-042)..."
              className="flex-1 px-4 h-10 text-xs rounded-xl border border-line bg-surface text-ink outline-none focus:border-primary font-mono"
            />
            <Button variant="secondary" type="submit" disabled={processing || !manualRollNo.trim()}>
              <Search className="w-4 h-4" />
              <span>Verify</span>
            </Button>
          </form>
        </div>

        {/* Live Feedback & Feed */}
        <div className="space-y-4">
          {/* Latest Result Card */}
          {lastScanResult ? (
            <div
              className={`p-4 rounded-2xl border text-xs space-y-2 animate-in fade-in zoom-in-95 duration-200 ${
                lastScanResult.success
                  ? lastScanResult.status === 'Early-Exit'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {lastScanResult.success ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
                <span className="font-bold text-sm">
                  {lastScanResult.success ? 'Verification Confirmed' : 'Verification Rejected'}
                </span>
              </div>
              <p className="font-medium text-ink">{lastScanResult.message}</p>
              {lastScanResult.durationMinutes > 0 && (
                <div className="p-2 rounded-lg bg-surface/80 border border-line/60 font-mono text-[11px] flex justify-between">
                  <span>Duration:</span>
                  <strong>{lastScanResult.durationMinutes} Minutes</strong>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-2xl border border-dashed border-line text-center text-xs text-ink-muted">
              Ready to scan attendees.
            </div>
          )}

          {/* Recent Scans Feed */}
          <Card className="p-4 space-y-3">
            <p className="text-xs font-bold text-ink">Recent Gate Scans ({recentScans.length})</p>
            {recentScans.length === 0 ? (
              <p className="text-[11px] text-ink-faint italic">No scans recorded yet in this session.</p>
            ) : (
              <div className="divide-y divide-line text-[11px] max-h-56 overflow-y-auto">
                {recentScans.map((scan, i) => (
                  <div key={i} className="py-2 flex items-center justify-between gap-2">
                    <div className="truncate">
                      <span className="font-semibold text-ink truncate block">{scan.message}</span>
                      <span className="text-[10px] text-ink-muted font-mono">{scan.timestamp.toLocaleTimeString()}</span>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase font-mono shrink-0 ${
                        scan.mode === 'check-in'
                          ? 'bg-emerald-500/10 text-emerald-600'
                          : 'bg-amber-500/10 text-amber-600'
                      }`}
                    >
                      {scan.mode}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

