import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Scan,
  Camera,
  CameraOff,
  CheckCircle,
  AlertCircle,
  Building,
  Users,
  ArrowDownLeft,
  ArrowUpRight,
  AlertTriangle,
  ShieldAlert,
} from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import api from "../../utils/api";
import { logError } from "../../utils/logger";
import Button from "../common/ui/Button";
import Card from "../common/ui/Card";
import Badge from "../common/ui/Badge";
import DashboardHeader from "../common/ui/DashboardHeader";
import useCameraPermission from "../../hooks/useCameraPermission";
import CameraPermissionPrompt from "../common/CameraPermissionPrompt";

// Web Audio API beep helper for instant gate confirmation sound
const playAudioTone = (type = "success") => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "success") {
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08); // A5
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } else {
      osc.frequency.setValueAtTime(220, ctx.currentTime); // A3
      osc.frequency.setValueAtTime(164.81, ctx.currentTime + 0.1); // E3
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    }
  } catch (e) {
    // AudioContext blocked by browser policy until user gesture
  }
};

export default function CampusGateScanner() {
  const [allowedGates, setAllowedGates] = useState([
    "Main Campus Ingress Gate",
    "Central Turnstile Gate 1",
    "Central Turnstile Gate 2",
    "North Academic Turnstile",
    "Library Ingress Lane",
    "Hostel Perimeter Gate",
  ]);
  const [gateId, setGateId] = useState("Main Campus Ingress Gate");
  const [direction, setDirection] = useState("IN"); // 'IN' or 'OUT'
  const [isScanning, setIsScanning] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [manualToken, setManualToken] = useState("");
  const [passbackWarning, setPassbackWarning] = useState(null);
  const [photoDeniedWarning, setPhotoDeniedWarning] = useState(null);
  const [recentScans, setRecentScans] = useState([]);
  const [cameraError, setCameraError] = useState(null);

  const {
    status: permissionStatus,
    errorInfo: permissionErrorInfo,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    refreshDevices,
  } = useCameraPermission();

  const html5QrCodeRef = useRef(null);
  const lastScannedTokenRef = useRef("");
  const lastScanTimeRef = useRef(0);

  // Load configured gate lanes from tenant settings
  useEffect(() => {
    api
      .get("/campus-access/settings", { skipUpgradeModal: true })
      .then((res) => {
        if (res.data?.success && res.data?.data?.allowedGates?.length > 0) {
          setAllowedGates(res.data.data.allowedGates);
          setGateId(res.data.data.allowedGates[0]);
        }
      })
      .catch(() => { });
  }, []);

  // Stop camera helper safely
  const stopScanner = useCallback(async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        html5QrCodeRef.current.clear();
      } catch (err) {
        logError("Failed to stop scanner", err);
      } finally {
        setIsScanning(false);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current) {
        try {
          if (html5QrCodeRef.current.isScanning) {
            html5QrCodeRef.current.stop().catch(() => { });
          }
          html5QrCodeRef.current.clear();
        } catch (e) { }
      }
    };
  }, []);

  const verifyQRCode = useCallback(
    async (token, overridePassback = false) => {
      if (!token || verifying) return;

      // Prevent immediate duplicate reading of the same QR in a 3-second frame
      const now = Date.now();
      if (!overridePassback && token === lastScannedTokenRef.current && now - lastScanTimeRef.current < 3000) {
        return;
      }
      lastScannedTokenRef.current = token;
      lastScanTimeRef.current = now;

      setVerifying(true);
      setScanResult(null);
      setPassbackWarning(null);
      setPhotoDeniedWarning(null);

      try {
        const res = await api.post("/campus-access/scan", {
          token: token.trim(),
          gateId,
          direction,
          overridePassback,
        });

        const data = res.data;
        if (data.success) {
          playAudioTone("success");
          const scanItem = {
            id: Date.now(),
            student: data.student,
            direction: data.direction,
            timestamp: data.timestamp,
            gateId: data.gateId,
          };
          setScanResult({
            success: true,
            student: data.student,
            direction: data.direction,
            timestamp: data.timestamp,
            gateId: data.gateId,
            message: `Entry cleared for ${data.student.name}`,
          });
          setRecentScans((prev) => [scanItem, ...prev.slice(0, 19)]);
        }
      } catch (err) {
        playAudioTone("error");
        const status = err.response?.status;
        const respData = err.response?.data;

        if (status === 409 && respData?.code === "ANTI_PASSBACK_VIOLATION") {
          setPassbackWarning({
            token,
            message: respData.message,
            student: respData.student,
          });
        } else if (respData?.code === "PHOTO_NOT_VERIFIED") {
          setPhotoDeniedWarning({
            message: respData.message,
            student: respData.student,
            avatarStatus: respData.avatarStatus,
          });
        } else {
          setScanResult({
            success: false,
            message: respData?.message || err.message || "Invalid or unverified pass token.",
            expired: respData?.expired || false,
          });
        }
      } finally {
        setVerifying(false);
      }
    },
    [gateId, direction, verifying]
  );

  const startScanner = async () => {
    setCameraError(null);
    try {
      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode("turnstile-qr-reader");
      }

      const cameraConfig = selectedDeviceId
        ? { deviceId: { exact: selectedDeviceId } }
        : { facingMode: "environment" };

      await html5QrCodeRef.current.start(
        cameraConfig,
        {
          fps: 15,
          qrbox: { width: 260, height: 260 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          verifyQRCode(decodedText);
        },
        () => {
          // ignore frame scan parse misses
        }
      );
      setIsScanning(true);
      refreshDevices();
    } catch (err) {
      logError("Camera access failed", err);
      const isNotAllowed =
        err?.name === "NotAllowedError" ||
        String(err?.message || err).includes("NotAllowedError") ||
        String(err?.message || err).includes("Permission");
      const isNotReadable =
        err?.name === "NotReadableError" ||
        String(err?.message || err).includes("NotReadableError");

      const errObj = {
        type: isNotAllowed ? "NotAllowedError" : isNotReadable ? "NotReadableError" : err?.name || "Unknown",
        message: isNotAllowed
          ? "Camera permission denied or blocked."
          : isNotReadable
            ? "Camera is currently held by another program (Zoom, Meet, Teams)."
            : err?.message || "Failed to access camera",
        action: isNotAllowed
          ? "Click the lock icon in the address bar to allow camera access."
          : "Please verify device camera permissions.",
      };
      setCameraError(errObj);
      setIsScanning(false);
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (manualToken.trim()) {
      verifyQRCode(manualToken.trim());
      setManualToken("");
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <DashboardHeader
        title="Campus Turnstile & Gate Terminal"
        subtitle="Real-time optical scanner for student ingress and egress authentication"
        badge={
          <Badge variant="success" className="flex items-center gap-1.5 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Terminal Active
          </Badge>
        }
      />

      {/* Control Strip: Direction & Gate Configuration */}
      <Card className="p-4 bg-surface border border-line">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-ink-faint uppercase tracking-wider">Mode:</span>
            <div className="inline-flex rounded-xl p-1 bg-background border border-line shadow-inner">
              <button
                type="button"
                onClick={() => setDirection("IN")}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${direction === "IN"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-ink-soft hover:text-ink"
                  }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                Ingress / Entry (IN)
              </button>
              <button
                type="button"
                onClick={() => setDirection("OUT")}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${direction === "OUT"
                  ? "bg-amber-600 text-white shadow-sm"
                  : "text-ink-soft hover:text-ink"
                  }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Egress / Exit (OUT)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-ink-faint uppercase tracking-wider flex items-center gap-1.5 shrink-0">
              <Building className="w-3.5 h-3.5 text-primary" />
              Gate Lane:
            </label>
            <select
              value={gateId}
              onChange={(e) => setGateId(e.target.value)}
              className="px-3 py-1.5 bg-background border border-line rounded-xl text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              {allowedGates.map((gate) => (
                <option key={gate} value={gate}>
                  {gate}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Main Scanner Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left: Camera Viewfinder */}
        <Card className="p-5 flex flex-col items-center justify-center border border-line relative overflow-hidden bg-background">
          <div className="w-full max-w-[320px] rounded-2xl overflow-hidden shadow-lg border border-line bg-black min-h-[300px] flex items-center justify-center relative">
            {/* Dedicated, empty DOM container for Html5Qrcode - permanently rendered with dimensions */}
            <div
              id="turnstile-qr-reader"
              className="w-full h-full min-h-[300px]"
            />

            {/* Sibling idle state or permission gate overlay */}
            {!isScanning && (
              <div className="absolute inset-0 z-10 bg-surface flex flex-col items-center justify-center p-4">
                {permissionStatus === "denied" || cameraError ? (
                  <CameraPermissionPrompt
                    status={permissionStatus === "denied" || cameraError?.type === "NotAllowedError" ? "denied" : "prompt"}
                    errorInfo={cameraError || permissionErrorInfo}
                    featureName="Campus Gate Scanner"
                    featureDescription="Allow camera access so the turnstile scanner can read student QR access passes in real time."
                    onRequestPermission={startScanner}
                    onRetry={startScanner}
                    devices={devices}
                    selectedDeviceId={selectedDeviceId}
                    onSelectDevice={setSelectedDeviceId}
                    className="w-full h-full"
                  />
                ) : (
                  <div className="text-center p-6 space-y-3">
                    <div className="w-14 h-14 rounded-full bg-surface border border-line flex items-center justify-center mx-auto text-ink-faint shadow-sm">
                      <CameraOff className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-ink">Camera Viewfinder Idle</p>
                      <p className="text-xs text-ink-faint mt-0.5">Click below to start optical scanning</p>
                    </div>
                    {devices.length > 1 && (
                      <div className="pt-2 text-left w-full max-w-[220px] mx-auto">
                        <label className="block text-[10px] font-semibold text-ink-faint mb-1">Select Camera</label>
                        <select
                          value={selectedDeviceId}
                          onChange={(e) => setSelectedDeviceId(e.target.value)}
                          className="w-full px-2 py-1 bg-surface border border-line rounded-lg text-xs text-ink outline-none"
                        >
                          {devices.map((d) => (
                            <option key={d.deviceId} value={d.deviceId}>
                              {d.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-5 flex gap-3 w-full max-w-[320px]">
            {!isScanning ? (
              <Button
                variant="primary"
                onClick={startScanner}
                leftIcon={Camera}
                className="w-full justify-center shadow-md font-semibold text-xs"
              >
                Open Camera Scanner
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={stopScanner}
                leftIcon={CameraOff}
                className="w-full justify-center text-xs"
              >
                Close Camera
              </Button>
            )}
          </div>

          {/* Manual Input Fallback */}
          <form onSubmit={handleManualSubmit} className="mt-5 w-full max-w-[320px] pt-4 border-t border-line space-y-2">
            <span className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
              Manual Token / Card Fallback
            </span>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Paste pass token string..."
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs bg-surface border border-line rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              <Button variant="outline" size="sm" type="submit" disabled={!manualToken.trim() || verifying}>
                Verify
              </Button>
            </div>
          </form>
        </Card>

        {/* Right: Verification Card & Photo Display */}
        <div className="space-y-4">
          {verifying && (
            <Card className="p-8 border border-line flex flex-col items-center justify-center text-center space-y-3 bg-surface">
              <div className="w-12 h-12 rounded-full border-4 border-primary border-t-transparent animate-spin" />
              <p className="text-sm font-bold text-ink">Verifying Cryptographic Pass...</p>
              <p className="text-xs text-ink-faint">Decrypting HMAC token and cross-checking gate state</p>
            </Card>
          )}

          {/* Photo Verification Failure Alert */}
          {photoDeniedWarning && !verifying && (
            <Card className="p-6 border-2 border-rose-500 bg-rose-500/10 space-y-4 shadow-lg animate-in zoom-in-95 duration-200">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-rose-600 text-white shrink-0 shadow">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <Badge variant="danger" className="text-xs font-bold uppercase tracking-wider">
                      PHOTO NOT VERIFIED • TURNSTILE LOCKED
                    </Badge>
                  </div>
                  <h4 className="text-sm font-bold text-rose-700 dark:text-rose-400 mt-1">
                    Entry Denied: Verified Institutional Photo ID Required
                  </h4>
                  <p className="text-xs text-ink-soft mt-1">
                    {photoDeniedWarning.message}
                  </p>
                </div>
              </div>

              {photoDeniedWarning.student && (
                <div className="p-3 bg-surface rounded-xl border border-line flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl bg-background border-2 border-rose-500/40 flex items-center justify-center overflow-hidden font-bold text-ink-soft shrink-0 relative">
                    {photoDeniedWarning.student.avatar ? (
                      <>
                        <img
                          src={photoDeniedWarning.student.avatar}
                          alt="Student Portrait"
                          className="w-full h-full object-cover filter blur-[0.5px]"
                        />
                        <div className="absolute inset-0 bg-rose-950/40 flex items-center justify-center text-[9px] font-bold text-white uppercase text-center p-0.5">
                          {photoDeniedWarning.avatarStatus || "Unverified"}
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-[10px] text-rose-600 font-bold text-center p-1">
                        <CameraOff className="w-4 h-4 mb-0.5" />
                        NO PHOTO
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink truncate">{photoDeniedWarning.student.name}</p>
                    <p className="text-xs font-mono font-semibold text-primary">{photoDeniedWarning.student.rollNo}</p>
                    <p className="text-xs text-ink-faint truncate">
                      {photoDeniedWarning.student.course} • Sec {photoDeniedWarning.student.section || "A"}
                    </p>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-700 dark:text-rose-300">
                      Status: {photoDeniedWarning.avatarStatus === "pending" ? "Pending Mentor Approval" : photoDeniedWarning.avatarStatus === "rejected" ? "Photo Rejected" : "No Photo Uploaded"}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <Button variant="outline" size="sm" onClick={() => setPhotoDeniedWarning(null)}>
                  Dismiss Alert
                </Button>
              </div>
            </Card>
          )}

          {/* Anti-Passback Warning Dialogue */}
          {passbackWarning && !verifying && (
            <Card className="p-6 border-2 border-amber-500/50 bg-amber-500/5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 border border-amber-500/20">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-ink">Anti-Passback Breach Detected</h4>
                  <p className="text-xs text-ink-soft mt-1">{passbackWarning.message}</p>
                </div>
              </div>

              {passbackWarning.student && (
                <div className="p-3 bg-surface rounded-xl border border-line flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-background border border-line flex items-center justify-center overflow-hidden font-bold text-ink-soft">
                    {passbackWarning.student.avatar ? (
                      <img
                        src={passbackWarning.student.avatar}
                        alt="Student"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      passbackWarning.student.name?.charAt(0) || "S"
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-ink">{passbackWarning.student.name}</p>
                    <p className="text-xs font-mono text-ink-faint">{passbackWarning.student.rollNo}</p>
                  </div>
                </div>
              )}

              <div className="flex gap-2 justify-end pt-2">
                <Button variant="outline" size="sm" onClick={() => setPassbackWarning(null)}>
                  Reject Entry
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => verifyQRCode(passbackWarning.token, true)}
                  className="bg-amber-600 hover:bg-amber-700 text-white"
                >
                  Guard Override & Grant Entry
                </Button>
              </div>
            </Card>
          )}

          {/* Verified Success Display */}
          {scanResult && scanResult.success && !verifying && (
            <Card className="p-6 border-2 border-emerald-500/40 bg-surface shadow-pop space-y-5 animate-in fade-in duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-line">
                <Badge variant="success" className="px-3 py-1 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4" />
                  ACCESS GRANTED • {scanResult.direction === "IN" ? "INGRESS" : "EGRESS"}
                </Badge>
                <span className="text-xs font-mono font-bold text-ink-faint">
                  {new Date(scanResult.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </span>
              </div>

              <div className="flex items-center gap-4">
                {/* Big Student Profile Picture Billboard */}
                <div className="w-24 h-24 rounded-2xl bg-background border-2 border-emerald-500/40 flex items-center justify-center overflow-hidden font-bold text-2xl text-primary shadow-md flex-shrink-0 relative group">
                  {scanResult.student.avatar ? (
                    <img
                      src={scanResult.student.avatar}
                      alt={scanResult.student.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    scanResult.student.name?.charAt(0) || "S"
                  )}
                  <div className="absolute bottom-0 inset-x-0 bg-black/60 text-[9px] font-bold text-white text-center py-0.5 uppercase tracking-wider">
                    Verified ID
                  </div>
                </div>

                <div className="space-y-1 min-w-0">
                  <h3 className="text-lg font-bold text-ink truncate">{scanResult.student.name}</h3>
                  <p className="text-xs font-mono font-semibold text-primary">{scanResult.student.rollNo || scanResult.student.employeeId}</p>
                  <p className="text-xs text-ink-soft truncate">
                    {scanResult.student.course ? `${scanResult.student.course} • Section ${scanResult.student.section || "A"} (Sem ${scanResult.student.semester || 1})` : scanResult.student.department || "Faculty / Staff"}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                    ✓ Photo Match Confirmed
                  </span>
                </div>
              </div>

              <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                <span>{scanResult.gateId}</span>
                <span className="font-bold">Turnstile Cleared ✓</span>
              </div>
            </Card>
          )}

          {/* Failure Alert */}
          {scanResult && !scanResult.success && !verifying && !passbackWarning && !photoDeniedWarning && (
            <Card className="p-6 border-2 border-rose-500/40 bg-rose-500/5 space-y-3">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-5 h-5" />
                <h4 className="text-sm font-bold uppercase tracking-wider">Access Denied</h4>
              </div>
              <p className="text-xs text-ink-soft">{scanResult.message}</p>
              {scanResult.expired && (
                <p className="text-[11px] text-rose-600 font-semibold">
                  Dynamic rolling pass expired. Ask student to refresh their app screen.
                </p>
              )}
            </Card>
          )}

          {!scanResult && !verifying && !passbackWarning && !photoDeniedWarning && (
            <Card className="p-8 border border-line text-center text-ink-faint space-y-2 bg-surface">
              <Scan className="w-10 h-10 mx-auto opacity-40 text-primary" />
              <p className="text-sm font-semibold text-ink">Ready for Next Scan</p>
              <p className="text-xs">Align student QR code inside camera viewfinder</p>
            </Card>
          )}
        </div>
      </div >

      {/* Recent Scans Roster for this Session */}
      {
        recentScans.length > 0 && (
          <Card className="p-5 border border-line space-y-3 bg-surface">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-ink-faint uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                Recent Scans in this Terminal Session ({recentScans.length})
              </h4>
              <span className="text-[11px] text-ink-faint font-mono">Live Ingress Stream</span>
            </div>

            <div className="divide-y divide-line max-h-60 overflow-y-auto pr-1">
              {recentScans.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-background border border-line flex items-center justify-center font-bold text-ink-soft overflow-hidden shrink-0">
                      {item.student.avatar ? (
                        <img src={item.student.avatar} alt="Thumb" className="w-full h-full object-cover" />
                      ) : (
                        item.student.name?.charAt(0) || "S"
                      )}
                    </div>
                    <div className="truncate">
                      <p className="font-semibold text-ink truncate">{item.student.name}</p>
                      <p className="text-[10px] font-mono text-ink-faint">{item.student.rollNo}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant={item.direction === "IN" ? "success" : "warning"} className="text-[10px] px-2 py-0.5">
                      {item.direction === "IN" ? "INGRESS" : "EGRESS"}
                    </Badge>
                    <span className="font-mono text-[11px] text-ink-faint">
                      {new Date(item.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )
      }
    </div >
  );
}
