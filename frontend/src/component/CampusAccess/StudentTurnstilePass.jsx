import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { ShieldCheck, RefreshCw, Clock, Building, Camera, AlertTriangle, ArrowRight, UserCheck } from "lucide-react";
import api from "../../utils/api";
import Card from "../common/ui/Card";
import Badge from "../common/ui/Badge";
import Button from "../common/ui/Button";

export default function StudentTurnstilePass() {
  const [passData, setPassData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [countdown, setCountdown] = useState(30);
  const [nowTimeStr, setNowTimeStr] = useState("");
  const timerRef = useRef(null);

  const fetchPass = useCallback(async () => {
    try {
      const res = await api.get("/campus-access/my-pass");
      if (res.data.success && res.data.enabled !== false) {
        if (res.data.photoBlocked) {
          setPassData({
            photoBlocked: true,
            avatarStatus: res.data.avatarStatus,
            message: res.data.message,
            avatar: res.data.avatar,
            rejectionReason: res.data.rejectionReason,
          });
          return;
        }
        setPassData(res.data.data);
        setCountdown(res.data.data.expiresIn || 30);
      } else if (res.data.enabled === false) {
        setPassData({ enabled: false });
      }
    } catch (err) {
      // If endpoint blocked or disabled
      setPassData({ enabled: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPass();
  }, [fetchPass]);

  // Live ticking countdown and clock
  useEffect(() => {
    timerRef.current = setInterval(() => {
      const d = new Date();
      setNowTimeStr(d.toLocaleTimeString("en-IN", { hour12: true }));

      setCountdown((prev) => {
        if (prev <= 1) {
          fetchPass();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [fetchPass]);

  if (loading) {
    return (
      <Card className="p-5 border border-line bg-surface animate-pulse">
        <div className="h-4 bg-line rounded w-1/3 mb-4" />
        <div className="w-48 h-48 bg-line rounded-2xl mx-auto mb-4" />
        <div className="h-3 bg-line rounded w-1/2 mx-auto" />
      </Card>
    );
  }

  if (!passData || passData.enabled === false) {
    return null; // Don't show pass if disabled by tenant admin
  }

  // ─── PHOTO ID VERIFICATION GATE ───
  if (passData.photoBlocked) {
    const isPending = passData.avatarStatus === "pending";
    const isRejected = passData.avatarStatus === "rejected";

    return (
      <Card className="p-5 sm:p-6 border-2 border-amber-500/30 bg-surface relative overflow-hidden shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 border border-amber-500/20">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink">Campus Turnstile Pass</h3>
              <p className="text-[11px] text-ink-faint">Photo ID verification required</p>
            </div>
          </div>
          <Badge variant={isPending ? "warning" : isRejected ? "danger" : "neutral"} className="text-xs font-bold uppercase">
            {isPending ? "Pending Review" : isRejected ? "Photo Rejected" : "Photo Required"}
          </Badge>
        </div>

        <div className="py-4 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-20 h-20 rounded-2xl bg-background border-2 border-dashed border-line flex items-center justify-center overflow-hidden relative shadow-sm">
            {passData.avatar ? (
              <img src={passData.avatar} alt="Profile" className="w-full h-full object-cover filter blur-[0.5px]" />
            ) : (
              <Camera className="w-8 h-8 text-ink-faint stroke-[1.5]" />
            )}
            {isPending && (
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <Clock className="w-6 h-6 text-white animate-spin" style={{ animationDuration: "6s" }} />
              </div>
            )}
          </div>

          <div className="max-w-sm space-y-1">
            <h4 className="text-sm font-bold text-ink">
              {isPending
                ? "Uploaded Portrait Pending Verification"
                : isRejected
                ? "Portrait ID Rejected"
                : "Official Campus Photo ID Mandatory"}
            </h4>
            <p className="text-xs text-ink-soft">
              {passData.message}
            </p>
          </div>

          <div className="pt-2">
            <Link to="/profile">
              <Button variant="primary" size="sm" rightIcon={ArrowRight} className="text-xs shadow-sm">
                {isRejected || !passData.avatar ? "Upload Compliant Photo in Profile" : "View Photo in Profile"}
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  const { token, todayStatus } = passData;

  return (
    <Card className="p-5 sm:p-6 border border-line bg-surface relative overflow-hidden shadow-sm">
      {/* Background Decorative Mesh Glow */}
      <div className="absolute top-0 right-0 w-44 h-44 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">Campus Turnstile Pass</h3>
            <p className="text-[11px] text-ink-faint">Dynamic rolling QR token for optical ingress</p>
          </div>
        </div>

        {todayStatus?.isOnCampus ? (
          <Badge variant="success" className="flex items-center gap-1.5 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Inside Campus
          </Badge>
        ) : todayStatus?.totalScansToday > 0 ? (
          <Badge variant="warning" className="text-xs font-semibold">
            Exited Campus
          </Badge>
        ) : (
          <Badge variant="neutral" className="text-xs font-semibold text-ink-soft">
            Awaiting Ingress
          </Badge>
        )}
      </div>

      {/* QR Code Presentation Box with Countdown Ring */}
      <div className="py-5 flex flex-col items-center justify-center text-center">
        <div className="relative p-4 bg-white rounded-3xl border-2 border-line shadow-inner flex items-center justify-center">
          {token ? (
            <QRCodeSVG
              value={token}
              size={180}
              level="M"
              includeMargin={false}
              className="rounded-lg"
            />
          ) : (
            <div className="w-[180px] h-[180px] flex items-center justify-center text-xs text-ink-faint">
              Token unavailable
            </div>
          )}

          {/* Subtly animated corner security pings */}
          <div className="absolute top-2 left-2 w-2 h-2 rounded-full bg-primary/40" />
          <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary/40" />
          <div className="absolute bottom-2 left-2 w-2 h-2 rounded-full bg-primary/40" />
          <div className="absolute bottom-2 right-2 w-2 h-2 rounded-full bg-primary/40" />
        </div>

        {/* Rolling Refresh Ticker & Countdown */}
        <div className="mt-4 flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-ink-soft bg-background px-3 py-1 rounded-full border border-line">
            <Clock className="w-3.5 h-3.5 text-primary animate-spin" style={{ animationDuration: "8s" }} />
            <span>Refreshes in {countdown}s</span>
          </div>

          <button
            type="button"
            onClick={fetchPass}
            className="p-1.5 rounded-full hover:bg-background border border-line text-ink-faint hover:text-ink transition"
            title="Refresh Token Now"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Live Watermark to kill static screenshots */}
        <p className="mt-2 text-[10px] font-mono text-ink-faint tracking-wider">
          LIVE ATTESTATION • {nowTimeStr}
        </p>
      </div>

      {/* Daily Ingress Trust Details */}
      <div className="pt-3 border-t border-line text-xs space-y-2">
        <div className="flex items-center justify-between text-ink-soft">
          <span className="flex items-center gap-1.5 text-ink-faint">
            <Building className="w-3.5 h-3.5 text-primary" />
            First Gate Ingress
          </span>
          <span className="font-semibold text-ink">
            {todayStatus?.firstInTime
              ? new Date(todayStatus.firstInTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : "--:--"}
          </span>
        </div>

        {todayStatus?.lastGateId && (
          <div className="flex items-center justify-between text-ink-soft">
            <span className="text-ink-faint">Last Verification Point</span>
            <span className="font-semibold text-ink truncate max-w-[200px]">
              {todayStatus.lastGateId}
            </span>
          </div>
        )}
      </div>
    </Card>
  );
}
