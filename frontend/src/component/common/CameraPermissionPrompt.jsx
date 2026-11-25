// src/component/common/CameraPermissionPrompt.jsx
// Production-grade in-place camera permission gate, primer, and unblock guide
import React, { useState } from "react";
import {
  Camera,
  CameraOff,
  Lock,
  RefreshCw,
  HelpCircle,
  Shield,
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  Laptop,
  Smartphone,
  CheckCircle2,
  X,
} from "lucide-react";
import Modal from "./ui/Modal";

export default function CameraPermissionPrompt({
  status = "prompt", // 'prompt' | 'denied' | 'insecure' | 'unsupported' | 'error'
  errorInfo = null,
  featureName = "Camera Scanner",
  featureDescription = "This feature requires device camera access to scan codes and verify identities.",
  onRequestPermission,
  onRetry,
  devices = [],
  selectedDeviceId = "",
  onSelectDevice,
  className = "",
}) {
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [activeBrowserTab, setActiveBrowserTab] = useState("chrome");
  const [requesting, setRequesting] = useState(false);

  const handleRequest = async () => {
    if (onRequestPermission) {
      setRequesting(true);
      try {
        await onRequestPermission();
      } finally {
        setRequesting(false);
      }
    }
  };

  const isDenied = status === "denied" || errorInfo?.type === "NotAllowedError";
  const isInsecure = status === "insecure" || errorInfo?.type === "SecurityError";
  const isBusy = errorInfo?.type === "NotReadableError";
  const isNotFound = errorInfo?.type === "NotFoundError";

  return (
    <div
      className={`relative flex flex-col items-center justify-center p-6 text-center bg-slate-900/90 text-white rounded-2xl border border-white/10 backdrop-blur-md overflow-hidden ${className}`}
    >
      {/* Background Ambience */}
      <div className="absolute inset-0 bg-radial from-primary/10 via-transparent to-transparent pointer-events-none" />

      {/* Icon Badge */}
      <div className="relative mb-3">
        <div
          className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg transition-transform ${
            isDenied
              ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
              : isInsecure || isBusy || isNotFound
              ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
              : "bg-primary/20 text-primary-light border border-primary/30"
          }`}
        >
          {isDenied ? (
            <CameraOff className="w-7 h-7" />
          ) : isInsecure ? (
            <Lock className="w-7 h-7" />
          ) : isBusy ? (
            <AlertTriangle className="w-7 h-7" />
          ) : (
            <Camera className="w-7 h-7" />
          )}
        </div>
      </div>

      {/* Title */}
      <h3 className="text-base sm:text-lg font-bold text-white mb-1.5 tracking-tight">
        {isDenied
          ? "Camera Permission Denied"
          : isInsecure
          ? "Secure Connection Required"
          : isBusy
          ? "Camera In Use by Another App"
          : isNotFound
          ? "No Camera Detected"
          : `Enable Camera for ${featureName}`}
      </h3>

      {/* Description / Action */}
      <p className="text-xs text-slate-300 max-w-sm mb-4 leading-relaxed">
        {errorInfo?.message ||
          (isDenied
            ? "Your browser is currently blocking camera access for AttendEase. Please unblock it to continue."
            : featureDescription)}
      </p>

      {/* Privacy Guarantee Pill */}
      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-slate-300 font-medium mb-5 shadow-2xs">
        <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>Privacy Protected: Local edge processing only &bull; No video stored</span>
      </div>

      {/* Multi-Camera Selector (if available) */}
      {devices.length > 1 && onSelectDevice && (
        <div className="w-full max-w-xs mb-4 text-left">
          <label className="block text-[11px] font-semibold text-slate-400 mb-1">
            Selected Video Device
          </label>
          <select
            value={selectedDeviceId}
            onChange={(e) => onSelectDevice(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-800/90 border border-white/15 rounded-xl text-xs text-white outline-none focus:ring-2 focus:ring-primary/40"
          >
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId} className="bg-slate-900 text-white">
                {d.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 w-full max-w-sm">
        {isInsecure ? (
          <>
            <button
              type="button"
              onClick={() => {
                setActiveBrowserTab("dev_ip");
                setShowHelpModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl text-xs font-bold transition shadow-sm"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Enable on Phone (Local IP Setup)</span>
            </button>

            <button
              type="button"
              disabled={requesting}
              onClick={handleRequest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/10 hover:bg-white/15 text-white rounded-xl text-xs font-semibold transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${requesting ? "animate-spin" : ""}`} />
              <span>Retry</span>
            </button>
          </>
        ) : isDenied ? (
          <>
            <button
              type="button"
              onClick={() => {
                setActiveBrowserTab("chrome");
                setShowHelpModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/10 hover:bg-white/15 text-white border border-white/15 rounded-xl text-xs font-semibold transition"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
              <span>How to Unblock</span>
            </button>

            <button
              type="button"
              disabled={requesting}
              onClick={handleRequest}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-semibold shadow-sm transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${requesting ? "animate-spin" : ""}`} />
              <span>Retry Permission</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={requesting}
            onClick={handleRequest}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-bold shadow-md shadow-primary/30 transition hover:-translate-y-0.5 disabled:opacity-50 cursor-pointer"
          >
            {requesting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            <span>{isBusy ? "Retry Camera" : "Grant Camera Access"}</span>
          </button>
        )}
      </div>

      {/* Unblock Instructions Modal */}
      <Modal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        title="How to Unblock Camera Permissions"
        size="md"
      >
        <div className="space-y-4 text-xs font-sans text-slate-800">
          <p className="text-slate-500 leading-relaxed">
            Your browser saved a previous choice to block camera access. Follow the steps below for your browser to re-enable it:
          </p>

          {/* Browser Tabs */}
          <div className="flex border-b border-slate-200 gap-1 pb-1">
            <button
              type="button"
              onClick={() => setActiveBrowserTab("chrome")}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition ${
                activeBrowserTab === "chrome"
                  ? "bg-primary text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Chrome / Edge
            </button>
            <button
              type="button"
              onClick={() => setActiveBrowserTab("safari")}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition ${
                activeBrowserTab === "safari"
                  ? "bg-primary text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Safari (Mac/iOS)
            </button>
            <button
              type="button"
              onClick={() => setActiveBrowserTab("mobile")}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition ${
                activeBrowserTab === "mobile"
                  ? "bg-primary text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Mobile Browsers
            </button>
            <button
              type="button"
              onClick={() => setActiveBrowserTab("dev_ip")}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition ${
                activeBrowserTab === "dev_ip"
                  ? "bg-amber-600 text-white"
                  : "text-amber-700 bg-amber-50 hover:bg-amber-100"
              }`}
            >
              Phone IP Testing (HTTP)
            </button>
          </div>

          {/* Tab Content */}
          {activeBrowserTab === "chrome" && (
            <div className="space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  1
                </span>
                <div>
                  <strong className="text-slate-900 block mb-0.5">Click the Lock or Site Settings Icon</strong>
                  <span className="text-slate-600 leading-normal block">
                    In your address bar at the very top, click the <strong>Lock (🔒)</strong> or <strong>Tune/Sliders</strong> icon directly to the left of the URL.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <strong className="text-slate-900 block mb-0.5">Toggle Camera to "Allow"</strong>
                  <span className="text-slate-600 leading-normal block">
                    Find <strong>Camera</strong> in the permissions dropdown and switch it from <em>Block</em> to <strong>Allow</strong>.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  3
                </span>
                <div>
                  <strong className="text-slate-900 block mb-0.5">Refresh or Click Retry</strong>
                  <span className="text-slate-600 leading-normal block">
                    Click the <strong>Retry Permission</strong> button below or refresh your page.
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeBrowserTab === "safari" && (
            <div className="space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  1
                </span>
                <div>
                  <strong className="text-slate-900 block mb-0.5">Safari Settings for this Website</strong>
                  <span className="text-slate-600 leading-normal block">
                    Go to <strong>Safari</strong> menu in the top bar &gt; <strong>Settings for This Website...</strong>
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <strong className="text-slate-900 block mb-0.5">Set Camera to "Allow"</strong>
                  <span className="text-slate-600 leading-normal block">
                    Change <strong>Camera</strong> to <strong>Allow</strong>. On iPhone/iPad, go to iOS Settings &gt; Safari &gt; Camera &gt; Allow.
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeBrowserTab === "mobile" && (
            <div className="space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  1
                </span>
                <div>
                  <strong className="text-slate-900 block mb-0.5">Address Bar Permissions</strong>
                  <span className="text-slate-600 leading-normal block">
                    Tap the <strong>Lock / Information</strong> icon beside the website address or the three dots menu &gt; <strong>Site settings</strong>.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <strong className="text-slate-900 block mb-0.5">Reset / Allow Camera Access</strong>
                  <span className="text-slate-600 leading-normal block">
                    Tap <strong>Permissions &gt; Camera</strong> and select <strong>Allow</strong>.
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeBrowserTab === "dev_ip" && (
            <div className="space-y-3 bg-amber-500/10 p-3.5 rounded-xl border border-amber-500/30 text-slate-800">
              <div className="text-[11px] font-semibold text-amber-900 leading-relaxed">
                Mobile browsers block hardware cameras on unencrypted HTTP local IPs (e.g. <code>http://10.X.X.X</code>). To test on your mobile device during development, enable Chrome's local testing flag:
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  1
                </span>
                <div className="min-w-0">
                  <strong className="text-slate-900 block mb-0.5">Open Flags in Mobile Chrome</strong>
                  <span className="text-slate-600 leading-normal block font-mono text-[11px] bg-white/70 p-1 rounded border border-amber-200 select-all">
                    chrome://flags/#unsafely-treat-insecure-origin-as-secure
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  2
                </span>
                <div className="min-w-0">
                  <strong className="text-slate-900 block mb-0.5">Enable and Add This Origin</strong>
                  <span className="text-slate-600 leading-normal block mb-1">
                    Set the flag to <strong>Enabled</strong> and paste your laptop server URL:
                  </span>
                  <div className="font-mono text-[11px] font-bold text-amber-950 bg-white p-1.5 rounded border border-amber-300 select-all break-all">
                    {typeof window !== "undefined" ? window.location.origin : "http://10.143.66.126:3000"}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  3
                </span>
                <div>
                  <strong className="text-slate-900 block mb-0.5">Relaunch Chrome &amp; Reload</strong>
                  <span className="text-slate-600 leading-normal block">
                    Tap the blue <strong>Relaunch</strong> button at the bottom of Chrome. Mobile Chrome will now treat this origin as secure and prompt for camera access normally!
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Modal Footer */}
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                setShowHelpModal(false);
                handleRequest();
              }}
              className="px-4 py-2 bg-primary hover:bg-primary-dark text-white font-semibold rounded-xl text-xs shadow-xs"
            >
              Done, Retry Permission
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
