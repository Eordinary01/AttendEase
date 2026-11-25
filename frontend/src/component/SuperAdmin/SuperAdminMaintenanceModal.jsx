// src/component/SuperAdmin/SuperAdminMaintenanceModal.jsx
import { useConfirm } from '../../contexts/ConfirmContext';
// Platform Maintenance Command Center for Super Admin
import React, { useState, useEffect } from "react";
import {
  Wrench,
  AlertTriangle,
  Clock,
  Key,
  Shield,
  Radio,
  CheckCircle2,
  X,
  Copy,
  RefreshCw,
  Power,
  Users,
  Send,
  Loader2,
} from "lucide-react";
import api from "../../utils/api";
import { logError } from "../../utils/logger";
import Modal from "../common/ui/Modal";
import Button from "../common/ui/Button";

export default function SuperAdminMaintenanceModal({ isOpen, onClose, onUpdated }) {
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const [settings, setSettings] = useState({
    isEnabled: false,
    title: "Scheduled Platform Maintenance",
    message: "AttendEase is undergoing system enhancements. All services will resume shortly.",
    startAt: "",
    endAt: "",
    countdownMinutes: 15,
    scheduleType: "countdown", // "now" | "countdown" | "scheduled"
    allowedIPsText: "",
    bypassToken: "",
    notify: true,
  });

  const fetchSettings = async () => {
    setLoading(true);
    setActionError(null);
    try {
      const res = await api.get("/admin/maintenance/settings");
      if (res.data?.success && res.data.data) {
        const s = res.data.data;
        const now = new Date();
        const start = s.startAt ? new Date(s.startAt) : null;
        let scheduleType = "now";
        if (start && start > now) {
          scheduleType = "scheduled";
        }

        setSettings({
          isEnabled: !!s.isEnabled,
          title: s.title || "Scheduled Platform Maintenance",
          message: s.message || "AttendEase is undergoing system enhancements. All services will resume shortly.",
          startAt: s.startAt ? new Date(s.startAt).toISOString().slice(0, 16) : "",
          endAt: s.endAt ? new Date(s.endAt).toISOString().slice(0, 16) : "",
          countdownMinutes: 15,
          immediateDurationMinutes: 5,
          scheduleType,
          allowedIPsText: Array.isArray(s.allowedIPs) ? s.allowedIPs.join("\n") : "",
          bypassToken: s.bypassToken || "",
          notify: true,
        });
      }
    } catch (err) {
      logError("Fetch Maintenance Settings", err);
      setActionError(err.response?.data?.message || "Failed to load maintenance settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchSettings();
      setActionSuccess(null);
      setActionError(null);
    }
  }, [isOpen]);

  const handleGenerateToken = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let token = "BYPASS_";
    for (let i = 0; i < 20; i++) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setSettings((prev) => ({ ...prev, bypassToken: token }));
  };

  const handleCopyToken = () => {
    if (!settings.bypassToken) return;
    navigator.clipboard.writeText(settings.bypassToken);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleStartOrUpdate = async () => {
    setSaving(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      let finalStartAt = new Date();
      let finalEndAt = settings.endAt ? new Date(settings.endAt) : null;

      if (settings.scheduleType === "now") {
        finalStartAt = new Date();
        if (settings.immediateDurationMinutes > 0) {
          finalEndAt = new Date(Date.now() + settings.immediateDurationMinutes * 60 * 1000);
        } else {
          finalEndAt = null;
        }
      } else if (settings.scheduleType === "countdown") {
        finalStartAt = new Date(Date.now() + (parseInt(settings.countdownMinutes, 10) || 15) * 60 * 1000);
        finalEndAt = null;
      } else if (settings.scheduleType === "scheduled" && settings.startAt) {
        finalStartAt = new Date(settings.startAt);
        finalEndAt = settings.endAt ? new Date(settings.endAt) : null;
      }

      const allowedIPs = settings.allowedIPsText
        .split(/[\n,]/)
        .map((ip) => ip.trim())
        .filter(Boolean);

      const payload = {
        title: settings.title,
        message: settings.message,
        startAt: finalStartAt.toISOString(),
        endAt: finalEndAt ? finalEndAt.toISOString() : null,
        allowedIPs,
        bypassToken: settings.bypassToken || null,
        notify: settings.notify,
      };

      const res = await api.post("/admin/maintenance/start", payload);
      if (res.data?.success) {
        setActionSuccess(
          settings.scheduleType === "now"
            ? `Global 503 Lockdown activated immediately (${settings.immediateDurationMinutes > 0 ? `Duration: ${settings.immediateDurationMinutes} mins` : 'Indefinite'})!`
            : "Global Maintenance mode successfully scheduled!"
        );
        setSettings((prev) => ({
          ...prev,
          isEnabled: true,
          startAt: finalStartAt.toISOString(),
          endAt: finalEndAt ? finalEndAt.toISOString() : "",
        }));
        if (onUpdated) onUpdated();
      }
    } catch (err) {
      logError("Start Maintenance", err);
      setActionError(err.response?.data?.message || "Failed to activate maintenance mode");
    } finally {
      setSaving(false);
    }
  };

  const handleEndMaintenance = async () => {
    if (!(await confirm({ title: "Conclude Maintenance Mode", description: "Are you sure you want to conclude Maintenance Mode? All platform services and logins will immediately unlock.", confirmLabel: "Conclude", confirmVariant: "primary" }))) {
      return;
    }

    setSaving(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await api.post("/admin/maintenance/end");
      if (res.data?.success) {
        setActionSuccess("Maintenance mode concluded! Platform services unlocked for all tenants.");
        setSettings((prev) => ({ ...prev, isEnabled: false }));
        if (onUpdated) onUpdated();
      }
    } catch (err) {
      logError("End Maintenance", err);
      setActionError(err.response?.data?.message || "Failed to end maintenance mode");
    } finally {
      setSaving(false);
    }
  };

  const handleBroadcastAnnouncement = async () => {
    setSaving(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await api.post("/admin/maintenance/notify", {
        title: settings.title,
        message: settings.message,
      });
      if (res.data?.success) {
        setActionSuccess(res.data.message || "Advance warning broadcasted to all connected tenant sessions!");
      }
    } catch (err) {
      logError("Broadcast Announcement", err);
      setActionError(err.response?.data?.message || "Failed to broadcast notification");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Global Platform Maintenance Center"
      subtitle="Govern system-wide downtime, scheduled migration freezes, and support bypass credentials."
      size="xl"
    >
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="text-xs text-slate-500 font-mono">Loading platform telemetry & maintenance states...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Status Alert Banner */}
          {settings.isEnabled ? (
            (() => {
              const now = new Date();
              const isCurrentlyLocking =
                (!settings.startAt || new Date(settings.startAt) <= now) &&
                (!settings.endAt || new Date(settings.endAt) > now);

              return (
                <div
                  className={`p-4 rounded-xl border flex items-start gap-3 ${
                    isCurrentlyLocking
                      ? "bg-rose-500/10 border-rose-500/30"
                      : "bg-amber-500/10 border-amber-500/30"
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg text-white shrink-0 mt-0.5 ${
                      isCurrentlyLocking ? "bg-rose-600" : "bg-amber-500"
                    }`}
                  >
                    <AlertTriangle className="w-5 h-5 animate-pulse" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4
                        className={`text-sm font-bold font-sans ${
                          isCurrentlyLocking ? "text-rose-950" : "text-amber-900"
                        }`}
                      >
                        {isCurrentlyLocking
                          ? "GLOBAL 503 LOCKDOWN IS ACTIVE NOW"
                          : "MAINTENANCE IS SCHEDULED (ADVANCE NOTICE COUNTDOWN)"}
                      </h4>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                          isCurrentlyLocking
                            ? "bg-rose-200 text-rose-900"
                            : "bg-amber-200 text-amber-800"
                        }`}
                      >
                        {isCurrentlyLocking ? "HTTP 503 Active (Logins Blocked)" : "Notice Active (Logins Allowed)"}
                      </span>
                    </div>
                    <p
                      className={`text-xs mt-1 leading-relaxed ${
                        isCurrentlyLocking ? "text-rose-900 font-medium" : "text-amber-800"
                      }`}
                    >
                      {isCurrentlyLocking
                        ? `Platform services and tenant logins are locked. ${
                            settings.endAt
                              ? `Auto-unlocks at ${new Date(settings.endAt).toLocaleTimeString()}.`
                              : "Remains locked until manually concluded."
                          }`
                        : `Advance warning countdown in effect. System lockdown begins at ${
                            settings.startAt ? new Date(settings.startAt).toLocaleTimeString() : "scheduled time"
                          }. Logins are permitted until that time.`}
                    </p>
                    <div className="mt-3 flex items-center gap-3">
                      <button
                        onClick={handleEndMaintenance}
                        disabled={saving}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5"
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>Conclude Maintenance & Unlock All Tenants</span>
                      </button>
                      <button
                        onClick={handleBroadcastAnnouncement}
                        disabled={saving}
                        className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-50 text-amber-900 text-xs font-semibold transition flex items-center gap-1.5"
                      >
                        <Radio className="w-3.5 h-3.5 text-amber-600" />
                        <span>Re-Broadcast Warning (SSE)</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-emerald-900 font-sans">
                    Platform Services Fully Operational
                  </h4>
                  <p className="text-xs text-emerald-700">
                    No downtime scheduled. All tenant nodes, API gateways, and biometric streams are open.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 font-mono">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                <span>100% Availability</span>
              </span>
            </div>
          )}

          {actionSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{actionSuccess}</span>
            </div>
          )}

          {actionError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-center gap-2">
              <X className="w-4 h-4 text-rose-600" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Configuration Form */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Left Column: Timing & Announcements */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 font-mono mb-1.5">
                  Announcement Title
                </label>
                <input
                  type="text"
                  value={settings.title}
                  onChange={(e) => setSettings({ ...settings, title: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  placeholder="e.g. Scheduled Core Database Upgrade"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 font-mono mb-1.5">
                  Announcement Notice (Markdown / Plain Text)
                </label>
                <textarea
                  rows={3}
                  value={settings.message}
                  onChange={(e) => setSettings({ ...settings, message: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none leading-relaxed"
                  placeholder="Explain reason for downtime, expected duration, and emergency contact..."
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 font-mono mb-1.5">
                  Activation Timing Strategy
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "now", label: "Immediate Downtime" },
                    { id: "countdown", label: "Advance Notice" },
                    { id: "scheduled", label: "Future Window" },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSettings({ ...settings, scheduleType: st.id })}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                        settings.scheduleType === st.id
                          ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {settings.scheduleType === "now" && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 font-mono mb-1.5">
                    Downtime Duration (Starts Immediately)
                  </label>
                  <div className="flex gap-2">
                    {[
                      { mins: 5, label: "5m" },
                      { mins: 15, label: "15m" },
                      { mins: 30, label: "30m" },
                      { mins: 60, label: "1h" },
                      { mins: 0, label: "Until Stopped" },
                    ].map((d) => (
                      <button
                        key={d.mins}
                        type="button"
                        onClick={() => setSettings({ ...settings, immediateDurationMinutes: d.mins })}
                        className={`flex-1 py-1.5 rounded-lg border text-xs font-mono font-bold ${
                          settings.immediateDurationMinutes === d.mins
                            ? "bg-rose-600 text-white border-rose-700"
                            : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {settings.immediateDurationMinutes > 0
                      ? `HTTP 503 lockdown starts immediately and automatically unlocks after ${settings.immediateDurationMinutes} minutes.`
                      : "HTTP 503 lockdown starts immediately and stays active until you manually stop it."}
                  </p>
                </div>
              )}

              {settings.scheduleType === "countdown" && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 font-mono mb-1.5">
                    Advance Warning Countdown Duration
                  </label>
                  <div className="flex gap-2">
                    {[5, 10, 15, 30, 60].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setSettings({ ...settings, countdownMinutes: mins })}
                        className={`flex-1 py-1.5 rounded-lg border text-xs font-mono font-bold ${
                          settings.countdownMinutes === mins
                            ? "bg-amber-500 text-white border-amber-600"
                            : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Users will see an advance countdown banner for {settings.countdownMinutes} minutes before the 503 lock begins.
                  </p>
                </div>
              )}

              {settings.scheduleType === "scheduled" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 font-mono mb-1">
                      Start Timestamp
                    </label>
                    <input
                      type="datetime-local"
                      value={settings.startAt}
                      onChange={(e) => setSettings({ ...settings, startAt: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-primary outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 font-mono mb-1">
                      Estimated End Timestamp
                    </label>
                    <input
                      type="datetime-local"
                      value={settings.endAt}
                      onChange={(e) => setSettings({ ...settings, endAt: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-primary outline-none font-mono"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Whitelist, Security Bypass & SSE */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 font-mono mb-1.5">
                  Support Bypass Access Token
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      readOnly
                      value={settings.bypassToken || "No token configured"}
                      className="w-full px-3.5 py-2 pr-10 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono text-slate-800"
                    />
                    <Key className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyToken}
                    disabled={!settings.bypassToken}
                    className="p-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-xl text-slate-700 transition"
                    title="Copy Token"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateToken}
                    className="px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 rounded-xl transition"
                  >
                    Generate
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Engineers can enter this token in the Maintenance Screen dialog or pass{" "}
                  <code className="text-primary font-mono font-semibold">x-maintenance-token</code> to bypass the 503 guard.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 font-mono mb-1.5">
                  Allowed IP Whitelist (Bypasses Lock)
                </label>
                <textarea
                  rows={4}
                  value={settings.allowedIPsText}
                  onChange={(e) => setSettings({ ...settings, allowedIPsText: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:border-primary outline-none resize-none"
                  placeholder="127.0.0.1&#10;192.168.1.1&#10;203.0.113.45"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Enter one IPv4/IPv6 address per line. Traffic from these IPs will not receive 503 errors.
                </p>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={settings.notify}
                    onChange={(e) => setSettings({ ...settings, notify: e.target.checked })}
                    className="rounded border-slate-300 text-primary focus:ring-primary w-4 h-4"
                  />
                  <span>Broadcast real-time SSE warning to active tenant browser tabs</span>
                </label>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold transition"
            >
              Close
            </button>

            <div className="flex items-center gap-2">
              {settings.isEnabled && (
                <button
                  type="button"
                  onClick={handleEndMaintenance}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Power className="w-3.5 h-3.5 text-rose-600" />
                  <span>Disable Maintenance</span>
                </button>
              )}
              <Button
                variant="primary"
                size="sm"
                onClick={handleStartOrUpdate}
                loading={saving}
                disabled={saving}
              >
                {settings.isEnabled ? "Update Maintenance Parameters" : "Engage Maintenance Mode"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
