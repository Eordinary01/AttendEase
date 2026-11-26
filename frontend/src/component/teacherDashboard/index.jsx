// src/component/teacherDashboard/index.jsx (Revamped Teacher Workspace — Bento Grid)
import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Calendar,
  Ticket,
  RefreshCw,
  FileText,
  Download,
  Search,
  ChevronRight,
  Layers,
  Camera,
  ClipboardCheck,
  BookOpen,
  CalendarDays,
  Shield,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Play,
  ArrowRight,
} from "lucide-react";

import api from "../../utils/api";
import { logError } from "../../utils/logger";
import { useTheme } from "../../contexts/ThemeContexts";
import { usePermissions } from "../../contexts/PermissionsContext";
import DashboardHeader from "../common/ui/DashboardHeader";
import StatTile from "../common/ui/StatTile";
import Button from "../common/ui/Button";
import Badge from "../common/ui/Badge";
import EmptyState from "../common/ui/EmptyState";
import Modal from "../common/ui/Modal";
import { getDateBadgeParts } from "../../utils/dateUtils";
import { useUndoToast } from "../common/UndoToast";

function hexToRgbStr(hex = "#6366f1") {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `${r} ${g} ${b}`;
}

export default function TeacherDashboard({ userId, userName, userEmail }) {
  const { colors } = useTheme();
  const primary = colors?.primary || "#1d4ed8";
  const secondary = colors?.secondary || "#4f46e5";

  const cssVars = {
    "--theme-primary": primary,
    "--theme-secondary": secondary,
    "--theme-primary-rgb": hexToRgbStr(primary),
  };

  const navigate = useNavigate();
  const { can } = usePermissions();
  const { showUndoToast } = useUndoToast();
  const currentUserId = userId || localStorage.getItem("userId");

  // ── States ─────────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Data states
  const [tickets, setTickets] = useState([]);
  const [myAssignments, setMyAssignments] = useState([]);
  const [teacherTimetable, setTeacherTimetable] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [myRoles, setMyRoles] = useState([]);
  const [pendingLeavesCount, setPendingLeavesCount] = useState(0);
  const [defaulters, setDefaulters] = useState([]);

  // Modals
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState(null);

  // Ticket filtering
  const [ticketSearch, setTicketSearch] = useState("");
  const [filterSection, setFilterSection] = useState("");

  // ── Fetch All Data ─────────────────────────────────────────────────────────
  const fetchData = useCallback(async (isSilent = false) => {
    if (!currentUserId && !localStorage.getItem("token")) return;
    try {
      if (!isSilent) setLoading(true);
      else setRefreshing(true);

      const uid = currentUserId || localStorage.getItem("userId");
      const canViewReports = typeof can === "function" ? can("reports:view") : false;

      const [ticketsRes, assignmentsRes, calRes, ttRes, rolesRes, leavesRes, reportsRes] =
        await Promise.allSettled([
          api.get(`/tickets/teacher/pending`),
          uid ? api.get(`/subjects/teacher/${uid}/assignments`) : Promise.resolve({ data: {} }),
          api.get("/calendar").catch(() => ({ data: { data: [] } })),
          api.get("/timetable/teacher").catch(() => ({ data: { data: [] } })),
          api.get("/roles/my-roles").catch(() => ({ data: {} })),
          api.get("/leaves/teacher/pending").catch(() => ({ data: {} })),
          canViewReports
            ? api.get("/reports/attendance", { skipToast: true }).catch(() => ({ data: {} }))
            : Promise.resolve({ data: {} }),
        ]);

      if (ticketsRes.status === "fulfilled") {
        setTickets(Array.isArray(ticketsRes.value.data?.tickets) ? ticketsRes.value.data.tickets : []);
      }
      if (assignmentsRes.status === "fulfilled") {
        setMyAssignments(
          Array.isArray(assignmentsRes.value.data?.subjects) ? assignmentsRes.value.data.subjects : []
        );
      }
      if (calRes.status === "fulfilled") {
        const cList = calRes.value.data?.data || calRes.value.data || [];
        setHolidays(Array.isArray(cList) ? cList : []);
      }
      if (ttRes.status === "fulfilled") {
        const tList = ttRes.value.data?.data || ttRes.value.data?.timetable || ttRes.value.data || [];
        setTeacherTimetable(Array.isArray(tList) ? tList : []);
      }
      if (rolesRes.status === "fulfilled") {
        const rList = rolesRes.value.data?.data?.assignments || rolesRes.value.data?.data?.roles || [];
        setMyRoles(Array.isArray(rList) ? rList : []);
      }
      if (leavesRes.status === "fulfilled") {
        const lList = leavesRes.value.data?.data || [];
        setPendingLeavesCount(Array.isArray(lList) ? lList.length : 0);
      }
      if (reportsRes.status === "fulfilled" && reportsRes.value.data?.data) {
        const d = reportsRes.value.data.data;
        const records = Array.isArray(d.records) ? d.records : [];
        const atRisk = records.filter((r) => Number(r.attendancePercentage || r.percentage || 100) < 75);
        setDefaulters(atRisk.slice(0, 5));
      }
    } catch (err) {
      logError("Teacher Bento Workspace fetch", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currentUserId, can]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ── Derived Data ───────────────────────────────────────────────────────────
  const currentDayName = useMemo(() => {
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return days[new Date().getDay()];
  }, []);

  const timeOfDay = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "morning";
    if (hour < 17) return "afternoon";
    return "evening";
  }, []);

  const todaySchedule = useMemo(() => {
    return teacherTimetable.filter((item) => {
      const d = item.day || item.dayOfWeek || "";
      return d.toLowerCase() === currentDayName.toLowerCase();
    });
  }, [teacherTimetable, currentDayName]);

  const currentSlotInfo = useMemo(() => {
    if (todaySchedule.length === 0) return null;
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    // 1. Check for a slot happening right now
    for (let slot of todaySchedule) {
      let startMin = 0;
      let endMin = 0;
      if (slot.startTime && slot.endTime) {
        const [sh, sm] = slot.startTime.split(':').map(Number);
        const [eh, em] = slot.endTime.split(':').map(Number);
        startMin = (sh || 9) * 60 + (sm || 0);
        endMin = (eh || 10) * 60 + (em || 0);
      } else if (slot.time && slot.time.includes('-')) {
        const [st, et] = slot.time.split('-').map((s) => s.trim());
        const [sh, sm] = (st || '09:00').split(':').map(Number);
        const [eh, em] = (et || '10:00').split(':').map(Number);
        startMin = (sh || 9) * 60 + (sm || 0);
        endMin = (eh || 10) * 60 + (em || 0);
      } else {
        startMin = 9 * 60;
        endMin = 10 * 60;
      }

      if (currentMinutes >= startMin && currentMinutes <= endMin) {
        return {
          slot,
          status: 'active',
          remainingMinutes: Math.max(1, endMin - currentMinutes),
          timeStr: slot.time || `${slot.startTime || '09:00'} - ${slot.endTime || '10:00'}`,
        };
      }
    }

    // 2. Check for the next upcoming slot later today (must start in future)
    const upcomingSlots = todaySchedule
      .map((slot) => {
        let startMin = 0;
        let endMin = 0;
        if (slot.startTime && slot.endTime) {
          const [sh, sm] = slot.startTime.split(':').map(Number);
          const [eh, em] = slot.endTime.split(':').map(Number);
          startMin = (sh || 9) * 60 + (sm || 0);
          endMin = (eh || 10) * 60 + (em || 0);
        } else if (slot.time && slot.time.includes('-')) {
          const [st, et] = slot.time.split('-').map((s) => s.trim());
          const [sh, sm] = (st || '09:00').split(':').map(Number);
          const [eh, em] = (et || '10:00').split(':').map(Number);
          startMin = (sh || 9) * 60 + (sm || 0);
          endMin = (eh || 10) * 60 + (em || 0);
        } else {
          startMin = 9 * 60;
          endMin = 10 * 60;
        }
        return { slot, startMin, endMin };
      })
      .filter((s) => s.startMin > currentMinutes)
      .sort((a, b) => a.startMin - b.startMin);

    if (upcomingSlots.length > 0) {
      const next = upcomingSlots[0];
      const diff = next.startMin - currentMinutes;
      if (diff <= 60) {
        return {
          slot: next.slot,
          status: 'upcoming',
          startsInMinutes: diff,
          timeStr: next.slot.time || `${next.slot.startTime || '09:00'} - ${next.slot.endTime || '10:00'}`,
        };
      }
    }

    // If all classes today have finished or are in the past, return null (no stale standby)
    return null;
  }, [todaySchedule]);

  const teacherSections = useMemo(() => {
    return [...new Set(myAssignments.map((a) => a.section).filter(Boolean))].sort();
  }, [myAssignments]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((ticket) => {
      const q = ticketSearch.toLowerCase().trim();
      const matchesSearch =
        !q ||
        ticket.reasonDescription?.toLowerCase().includes(q) ||
        ticket.student?.rollNo?.toLowerCase().includes(q) ||
        ticket.student?.name?.toLowerCase().includes(q) ||
        ticket.subject?.subjectName?.toLowerCase().includes(q) ||
        ticket.subject?.subjectCode?.toLowerCase().includes(q);

      const matchesSection = !filterSection || ticket.student?.section === filterSection;

      return matchesSearch && matchesSection;
    });
  }, [tickets, ticketSearch, filterSection]);

  // ── Actions ────────────────────────────────────────────────────────────────
  const handleVerify = (ticketId, verificationStatus, verificationRemarks = "") => {
    const previousTickets = [...tickets];
    const target = tickets.find((t) => (t._id || t.id) === ticketId);
    const scholarName = target?.student?.name || "Scholar";
    const actionLabel = verificationStatus === "approved" ? "Approved" : "Rejected";

    // 1. Optimistic removal (0ms UI latency)
    setTickets((prev) => prev.filter((t) => (t._id || t.id) !== ticketId));

    // 2. Linear-grade Undo Toast with countdown bar
    showUndoToast({
      message: `${actionLabel} leave for ${scholarName}`,
      duration: 5000,
      onUndo: () => {
        setTickets(previousTickets);
      },
      onCommit: async () => {
        try {
          await api.put(`/tickets/${ticketId}/verify`, {
            verificationStatus,
            verificationRemarks,
          });
          fetchData(true);
        } catch (err) {
          setTickets(previousTickets);
          window.notifyToast?.(err.response?.data?.message || "Failed to commit verification decision.", "error");
        }
      },
    });
  };

  const handleFileClick = async (ticketId, file) => {
    try {
      const fileId = file.id || file._id;
      const res = await api.get(`/tickets/${ticketId}/files/${fileId}`, {
        responseType: "blob",
      });
      const fileType = res.headers["content-type"] || "";
      const url = URL.createObjectURL(res.data);
      if (fileType.startsWith("image/")) {
        setFileContent({ type: "image", content: url });
      } else if (fileType === "application/pdf") {
        setFileContent({ type: "pdf", content: url });
      } else {
        setFileContent({
          type: "download",
          content: url,
          fileName: file.originalName || file.filename || "document",
        });
      }
      setSelectedFile({ ticketId, file });
    } catch {
      setFileContent({ type: "error", content: "Error loading proof preview." });
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div
            className="w-10 h-10 border-3 border-t-transparent rounded-full animate-spin mx-auto"
            style={{ borderColor: `${primary}30`, borderTopColor: primary }}
          />
          <p className="text-xs font-semibold text-ink-soft tracking-wider uppercase">
            Loading Faculty Workspace...
          </p>
        </div>
      </div>
    );
  }

  const teacherName = userName || localStorage.getItem("userName") || "Professor";
  const subjectCodes = myAssignments.map((a) => a.subjectCode || a.code).filter(Boolean).slice(0, 3).join(", ");
  const metaText = subjectCodes ? `Assigned Courses: ${subjectCodes} • ${myAssignments.length} Teaching Batches` : "Faculty Department of Engineering & Technology";

  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const currentMonthName = now.toLocaleString("default", { month: "long" });
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const sortedHolidays = [...holidays].sort((a, b) => {
    const da = new Date(a.date || a.startDate || 0);
    const db = new Date(b.date || b.startDate || 0);
    return da - db;
  });

  const currentMonthEvents = sortedHolidays.filter((e) => {
    const d = new Date(e.date || e.startDate);
    return d.getMonth() === currentMonthIdx && d.getFullYear() === currentYear;
  });

  const upcomingEvents = sortedHolidays.filter((e) => {
    const d = new Date(e.date || e.startDate);
    return d >= todayStart;
  });

  const displayedCalendarEvents =
    currentMonthEvents.length > 0
      ? currentMonthEvents
      : (upcomingEvents.length > 0 ? upcomingEvents.slice(0, 5) : sortedHolidays.slice(0, 5));

  return (
    <div style={cssVars} className="space-y-6 font-sans antialiased text-ink">
      {/* Shared Dashboard Header Strip */}
      <DashboardHeader
        greeting={`Good ${timeOfDay}, ${teacherName}`}
        badge={`${myAssignments.length} Batches Assigned`}
        meta={metaText}
        highlightAction={
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate("/face-attendance")}
            leftIcon={Camera}
          >
            Start Face Attendance
          </Button>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/attendance")}
              leftIcon={ClipboardCheck}
            >
              Mark Manual
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchData(true)}
              loading={refreshing}
              leftIcon={RefreshCw}
            >
              Sync
            </Button>
          </>
        }
      />

      {/* Main Content Space */}
      <div className="space-y-6">
        {/* ── Academic Mentorship & Cohort Roles Banner ── */}
        {myRoles.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-4 rounded-2xl bg-gradient-to-r from-purple-500/10 via-primary/5 to-transparent border border-purple-500/20 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-600/10 text-purple-600 flex items-center justify-center shrink-0 mt-0.5">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-bold text-ink">
                    Academic Duties & Mentorship
                  </h4>
                  {pendingLeavesCount > 0 && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white animate-pulse">
                      {pendingLeavesCount} Leave Review{pendingLeavesCount > 1 ? "s" : ""}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                  {myRoles.map((r, i) => (
                    <span
                      key={r._id || i}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-surface border border-line/60 text-ink shadow-2xs"
                    >
                      <span className="font-bold text-primary">{r.name}</span>
                      {r.section ? (
                        <span className="text-secondary font-bold">
                          • Section {r.section}
                        </span>
                      ) : r.branch ? (
                        <span className="text-primary font-bold">
                          • {r.branch}
                        </span>
                      ) : (
                        <span className="text-ink-soft text-[11px] italic">
                          • Campus-wide
                        </span>
                      )}
                      {(r.course || r.semester) && (
                        <span className="text-ink-soft text-[11px]">
                          ({[r.course, r.semester ? `Sem ${r.semester}` : null].filter(Boolean).join(" • ")})
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate("/teacher/leaves")}
                leftIcon={CalendarDays}
                className="text-xs"
              >
                Review Section Leaves
                {pendingLeavesCount > 0 && ` (${pendingLeavesCount})`}
              </Button>
            </div>
          </motion.div>
        )}

        {/* ── Happening Right Now: Current Period Quick-Launch Card ── */}
        {currentSlotInfo && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-5 rounded-2xl border shadow-card transition-all ${
              currentSlotInfo.status === 'active'
                ? 'bg-gradient-to-r from-emerald-500/10 via-primary/5 to-surface border-emerald-500/30 ring-1 ring-emerald-500/20'
                : currentSlotInfo.status === 'upcoming'
                ? 'bg-gradient-to-r from-amber-500/10 via-primary/5 to-surface border-amber-500/30'
                : 'bg-surface border-line/70'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                  currentSlotInfo.status === 'active'
                    ? 'bg-emerald-600 text-white animate-pulse'
                    : currentSlotInfo.status === 'upcoming'
                    ? 'bg-amber-500 text-white'
                    : 'bg-primary/10 text-primary border border-primary/20'
                }`}>
                  {currentSlotInfo.status === 'active' ? (
                    <Play className="w-6 h-6 fill-current" />
                  ) : (
                    <Clock className="w-6 h-6" />
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] font-mono font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                      currentSlotInfo.status === 'active'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}>
                      {currentSlotInfo.status === 'active'
                        ? `● Happening Right Now • Ends in ${currentSlotInfo.remainingMinutes}m`
                        : `Next Lecture Starts in ${currentSlotInfo.startsInMinutes}m`}
                    </span>
                    <span className="text-xs font-mono font-bold text-ink-muted">
                      {currentSlotInfo.timeStr}
                    </span>
                  </div>

                  <h3 className="text-lg font-black text-ink tracking-tight font-sans">
                    {currentSlotInfo.slot.subjectName || currentSlotInfo.slot.name || 'Current Lecture Period'}
                  </h3>

                  <div className="flex items-center gap-2 text-xs text-ink-muted flex-wrap">
                    <span className="font-mono font-bold text-primary">
                      {currentSlotInfo.slot.subjectCode || currentSlotInfo.slot.code || 'COURSE'}
                    </span>
                    <span>•</span>
                    <span className="font-bold text-ink">
                      Section {currentSlotInfo.slot.section || 'A'}
                    </span>
                    <span>•</span>
                    <span>Room {currentSlotInfo.slot.room || '101'}</span>
                    {currentSlotInfo.slot.semester && (
                      <>
                        <span>•</span>
                        <span>Sem {currentSlotInfo.slot.semester}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* 1-Click Launch Action Buttons */}
              <div className="flex items-center gap-2.5 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/attendance')}
                  leftIcon={ClipboardCheck}
                  className="bg-surface hover:bg-surface-subtle text-xs"
                >
                  Manual Roster
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigate('/face-attendance')}
                  leftIcon={Camera}
                  className="shadow-xs text-xs font-bold"
                >
                  Launch Biometric Attendance
                </Button>
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Row 1: Primary Bento (Today's Classes [2/3] + Attendance Status [1/3]) ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Today's Classes Interactive Timeline — 2/3 width */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-2 rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-ink">
                  Today's Classes — {currentDayName}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-status-info-bg text-status-info-text border border-status-info-border whitespace-nowrap">
                  {todaySchedule.length} Scheduled
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/face-attendance")}
                leftIcon={Camera}
                className="self-start sm:self-auto shrink-0 whitespace-nowrap"
              >
                Launch Roll Call
              </Button>
            </div>

            {todaySchedule.length === 0 ? (
              <EmptyState
                icon={<Calendar className="w-6 h-6 text-primary" />}
                title="No lectures scheduled today"
                description="No assigned periods found for your profile today."
                className="py-8"
              />
            ) : (
              <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1 scrollbar-thin">
                {todaySchedule.map((slot, idx) => {
                  const now = new Date();
                  const currentMinutes = now.getHours() * 60 + now.getMinutes();
                  let startMin = 0;
                  let endMin = 0;
                  if (slot.startTime && slot.endTime) {
                    const [sh, sm] = slot.startTime.split(':').map(Number);
                    const [eh, em] = slot.endTime.split(':').map(Number);
                    startMin = sh * 60 + (sm || 0);
                    endMin = eh * 60 + (em || 0);
                  } else if (slot.time && slot.time.includes('-')) {
                    const [st, et] = slot.time.split('-').map((s) => s.trim());
                    const [sh, sm] = (st || '09:00').split(':').map(Number);
                    const [eh, em] = (et || '10:00').split(':').map(Number);
                    startMin = (sh || 9) * 60 + (sm || 0);
                    endMin = (eh || 10) * 60 + (em || 0);
                  } else {
                    startMin = (9 + idx) * 60;
                    endMin = (10 + idx) * 60;
                  }

                  const isPast = currentMinutes > endMin;
                  const isNow = currentMinutes >= startMin && currentMinutes <= endMin;

                  return (
                    <div
                      key={slot._id || slot.id || idx}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-xl border transition-all gap-3 ${
                        isNow
                          ? 'bg-primary/[0.04] border-primary shadow-xs ring-1 ring-primary/30'
                          : isPast
                          ? 'bg-surface-subtle/50 border-line/60 opacity-80'
                          : 'bg-background border-line/60 hover:border-line'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                          isNow
                            ? 'bg-primary text-white shadow-xs'
                            : isPast
                            ? 'bg-status-success-bg text-status-success-text border border-status-success-border'
                            : 'bg-surface-subtle text-ink-muted border border-line'
                        }`}>
                          {isPast ? <CheckCircle2 className="w-4 h-4 text-status-success-text" /> : `P${idx + 1}`}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-ink-muted">
                              {slot.time || `${slot.startTime || "09:00"} - ${slot.endTime || "10:00"}`}
                            </span>
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20">
                              Sec {slot.section || "A"}
                            </span>
                            <span className="text-[11px] font-bold text-ink-muted">
                              • {String(slot.room || "101").toLowerCase().startsWith("room") ? slot.room : `Room ${slot.room || "101"}`}
                            </span>
                            {slot.isSubstitute && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                                Substitute{slot.coveringForName ? ` • For ${slot.coveringForName}` : ''}
                              </span>
                            )}
                            {slot.isCoveredBySubstitute && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-status-info-bg text-status-info-text border border-status-info-border">
                                Covered by {slot.substituteTeacherName}
                              </span>
                            )}
                            {isNow && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border animate-pulse">
                                In Progress
                              </span>
                            )}
                            {isPast && (
                              <span className="text-[10px] font-semibold text-status-success-text">
                                Conducted
                              </span>
                            )}
                          </div>
                          <h4 className="text-xs font-bold text-ink truncate mt-0.5">
                            {slot.subjectName || slot.name || "Subject Lecture"}
                          </h4>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            navigate(
                              slot.subjectId && slot.section
                                ? `/attendance?subjectId=${encodeURIComponent(slot.subjectId)}&section=${encodeURIComponent(slot.section)}`
                                : "/attendance"
                            )
                          }
                          leftIcon={ClipboardCheck}
                          className="text-xs py-1 px-2.5 h-auto"
                        >
                          Mark
                        </Button>
                        <Button
                          variant={isNow ? "primary" : "outline"}
                          size="sm"
                          onClick={() =>
                            navigate(
                              slot.subjectId && slot.section
                                ? `/face-attendance?subjectId=${encodeURIComponent(slot.subjectId)}&section=${encodeURIComponent(slot.section)}`
                                : "/face-attendance"
                            )
                          }
                          leftIcon={Camera}
                          className="text-xs py-1 px-2.5 h-auto"
                        >
                          Face Session
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>

          {/* Attendance Status Card — 1/3 width */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="lg:col-span-1 rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Attendance Progress
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20">
                  Today
                </span>
              </div>

              <StatTile
                value={`${todaySchedule.length > 0 ? "Active" : "Clear"}`}
                label="Daily Class Pulse"
                subtitle={`${todaySchedule.length} lecture slots scheduled`}
                progress={todaySchedule.length > 0 ? 100 : 0}
                progressColor="primary"
                sparklineData={todaySchedule.length > 0 ? [3, 4, 3, 5, 4, todaySchedule.length] : [1, 0, 2, 0, 1, 0]}
                sparklineColor="primary"
                variant="compact"
              />

              <div className="pt-2 border-t border-line/50 space-y-1.5 text-xs text-ink-soft">
                <div className="flex justify-between">
                  <span>Assigned Batches:</span>
                  <strong className="text-ink">{myAssignments.length}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Active Sections:</span>
                  <strong className="text-ink">{teacherSections.join(", ") || "All"}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Pending Leave Proofs:</span>
                  <strong className="text-status-warning-text font-bold">{tickets.length}</strong>
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/attendance")}
              className="w-full justify-center text-xs"
            >
              Open Manual Attendance Roster →
            </Button>
          </motion.div>
        </div>

        {/* ── Row 2: Subject Quick View (Full-Width Medium Card) ── */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-ink">My Teaching Subjects</h3>
            <span className="text-xs text-ink-soft">
              {myAssignments.length} course assignments
            </span>
          </div>

          {myAssignments.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-6 h-6 text-primary" />}
              title="No subjects assigned yet"
              description="Subjects will appear once assigned by the administrator."
              className="py-8"
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {myAssignments.map((sub, idx) => {
                const subCode = sub.subjectCode || sub.subject?.subjectCode || sub.code || "COURSE";
                const subName = sub.subjectName || sub.subject?.subjectName || sub.name || "Subject Name";
                const courseCode = sub.courseCode || sub.subject?.courseCode || sub.course || "";
                const branch = sub.branch || sub.subject?.branch || "";
                const sem = sub.semester || sub.subject?.semester || 1;
                const sec = sub.section || "A";
                const studentCount = sub.stats?.totalStudents;

                return (
                  <div
                    key={sub.assignmentId || sub._id || sub.id || idx}
                    className="p-4 rounded-xl bg-background border border-line/60 hover:border-primary/50 hover:shadow-sm transition-all flex flex-col justify-between space-y-3 group"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-mono font-bold text-primary truncate">
                          {subCode}
                        </span>
                        {courseCode && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                            {courseCode}{branch ? ` · ${branch}` : ""}
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-ink leading-snug line-clamp-2" title={subName}>
                        {subName}
                      </h4>
                    </div>

                    <div className="pt-2 border-t border-line/40 flex items-center justify-between text-[11px] text-ink-soft">
                      <span className="font-semibold text-ink">
                        Sec {sec} · Sem {sem}
                      </span>
                      {typeof studentCount === "number" && (
                        <span className="text-[10px] text-ink-faint">
                          {studentCount} {studentCount === 1 ? "student" : "students"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>

        {/* ── Row 3: 4-Card Balanced Grid (Absence Proofs + Defaulter Radar + Academic Calendar + Faculty Tools) ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
          {/* 1. Absence Proofs Queue Card */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="rounded-2xl bg-surface border border-line/70 p-6 space-y-4 flex flex-col justify-between shadow-card"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-ink flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-primary" /> Absence Proofs
                </h3>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    filteredTickets.length > 0
                      ? "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                      : "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                  }`}
                >
                  {filteredTickets.length > 0 ? `${filteredTickets.length} Pending` : "All Clear"}
                </span>
              </div>

              {/* Search & Filter Strip */}
              {tickets.length > 0 && (
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search student or roll no..."
                      value={ticketSearch}
                      onChange={(e) => setTicketSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-background border border-line/50 text-xs focus:ring-1 focus:ring-primary outline-none"
                    />
                  </div>
                  {teacherSections.length > 0 && (
                    <select
                      value={filterSection}
                      onChange={(e) => setFilterSection(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-background border border-line/50 text-xs text-ink outline-none"
                    >
                      <option value="">All Sec</option>
                      {teacherSections.map((s) => (
                        <option key={s} value={s}>
                          Sec {s}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {filteredTickets.length === 0 ? (
                <EmptyState
                  icon={<Ticket className="w-6 h-6 text-primary" />}
                  title="No absence proofs in review"
                  description="Student leave applications and medical documents will appear here."
                  className="py-8"
                />
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1 scrollbar-thin">
                  {filteredTickets.map((t, idx) => (
                    <div
                      key={t._id || t.id || idx}
                      className="p-3.5 rounded-xl bg-background border border-line/50 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-ink">
                            {t.student?.name || "Student"}
                          </span>
                          <span className="text-[10px] text-ink-soft">
                            ({t.student?.rollNo || "Roll N/A"} • Sec {t.student?.section || "A"})
                          </span>
                        </div>
                        <Badge tone="warning" size="sm">
                          Pending Review
                        </Badge>
                      </div>

                      <p className="text-[11px] text-ink-soft line-clamp-2">
                        <strong>Reason:</strong> {t.reasonDescription || "Medical / Leave reason"}
                      </p>

                      <div className="flex items-center justify-between pt-1 border-t border-line/40">
                        {t.proofDocuments && t.proofDocuments.length > 0 ? (
                          <button
                            onClick={() => handleFileClick(t._id || t.id, t.proofDocuments[0])}
                            className="text-primary font-bold hover:underline inline-flex items-center gap-1 text-[11px]"
                          >
                            <FileText className="w-3 h-3" />
                            View Attached Proof
                          </button>
                        ) : (
                          <span className="text-[10px] text-ink-faint">No file attached</span>
                        )}

                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleVerify(t._id || t.id, "rejected", "Proof not accepted")}
                            className="text-[10px] py-1 px-2.5 h-auto"
                          >
                            Reject
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleVerify(t._id || t.id, "approved", "Approved by faculty")}
                            className="text-[10px] py-1 px-2.5 h-auto"
                          >
                            Approve
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>

          {/* 2. Class Defaulter Radar (<75% Statutory Compliance) */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18 }}
            className="rounded-2xl bg-surface border border-line/70 p-6 space-y-4 flex flex-col justify-between shadow-card"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-ink flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-500" /> Defaulter Radar
                </h3>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    !can("reports:view")
                      ? "bg-surface text-ink-muted border border-line"
                      : defaulters.length > 0
                      ? "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                      : "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                  }`}
                >
                  {!can("reports:view") ? "Restricted" : defaulters.length > 0 ? `${defaulters.length} At-Risk` : "All Safe"}
                </span>
              </div>

              {!can("reports:view") ? (
                <div className="py-6 px-4 text-center rounded-xl bg-background/50 border border-line/40 space-y-2">
                  <Shield className="w-6 h-6 text-ink-muted mx-auto" />
                  <p className="text-xs font-semibold text-ink">Statutory Report Access Required</p>
                  <p className="text-[11px] text-ink-muted">Defaulter analytics requires the 'reports:view' delegated role.</p>
                </div>
              ) : defaulters.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="w-6 h-6 text-emerald-500" />}
                  title="No attendance shortages"
                  description="All scholars in your batches are currently compliant above 75%."
                  className="py-6"
                />
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1 scrollbar-thin">
                  {defaulters.map((dItem, dIdx) => {
                    const sName = dItem.studentName || dItem.name || "Scholar";
                    const roll = dItem.rollNo || dItem.studentRollNo || "—";
                    const sec = dItem.section || "A";
                    const pct = Number(dItem.attendancePercentage || dItem.percentage || 0).toFixed(1);

                    return (
                      <div
                        key={dItem.studentId || dIdx}
                        className="p-2.5 rounded-xl bg-background border border-rose-100 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-ink truncate">{sName}</p>
                          <p className="text-[10px] text-ink-muted">Roll {roll} • Sec {sec}</p>
                        </div>
                        <span className="font-mono font-black text-rose-600 text-xs shrink-0 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md">
                          {pct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              onClick={() => navigate(can("reports:view") ? "/reports" : "/attendance-history")}
              className="text-xs text-primary font-bold hover:underline text-left pt-2 border-t border-line/40 inline-flex items-center gap-1"
            >
              <span>{can("reports:view") ? "Full Statutory Defaulter Report" : "View Detailed Attendance History"}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </motion.div>

          {/* 3. Academic Calendar & Events Card */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="rounded-2xl bg-surface border border-line/70 p-6 space-y-4 flex flex-col justify-between shadow-card"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-ink flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-primary" /> Academic Calendar
                </h3>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-[10px] font-bold">
                  {currentMonthEvents.length > 0 ? `${currentMonthName} (${currentMonthEvents.length})` : `Upcoming (${upcomingEvents.length})`}
                </span>
              </div>

              {displayedCalendarEvents.length === 0 ? (
                <EmptyState
                  icon={<CalendarDays className="w-6 h-6 text-primary" />}
                  title="No upcoming events"
                  description="University calendar schedule will appear here."
                  className="py-8"
                />
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1 scrollbar-thin">
                  {displayedCalendarEvents.map((h, idx) => {
                    const { month: monthStr, day: dayNum, weekday: dayName } = getDateBadgeParts(h.date || h.startDate);

                    return (
                      <div
                        key={h._id || idx}
                        className="p-2.5 rounded-xl bg-background border border-line/50 flex items-center gap-3 hover:border-primary/40 transition"
                      >
                        <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex flex-col items-center justify-center text-primary shrink-0">
                          <span className="text-[9px] font-bold uppercase leading-none">{monthStr}</span>
                          <span className="text-xs font-black leading-tight">{dayNum}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-bold text-ink truncate">{h.title}</h4>
                          <div className="flex items-center gap-1.5 text-[10px] text-ink-soft mt-0.5">
                            <span>{dayName}</span>
                            <span>•</span>
                            <span className="capitalize font-semibold text-primary">{h.type || "Holiday"}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {holidays.length > 5 && (
              <button
                onClick={() => navigate("/calendar")}
                className="text-xs text-primary font-semibold hover:underline text-left pt-2 border-t border-line/40"
              >
                View full academic schedule →
              </button>
            )}
          </motion.div>

          {/* 4. Quick Links & Faculty Panels Card */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="rounded-2xl bg-surface border border-line/70 p-6 space-y-4 flex flex-col justify-between shadow-card"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-ink flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary" /> Faculty Quick Links
                </h3>
                <span className="text-[11px] font-semibold text-ink-faint">
                  Tools & Duty Panels
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    title: "Face Attendance",
                    desc: "AI Facial Verification session",
                    icon: Camera,
                    path: "/face-attendance",
                  },
                  {
                    title: "Manual Roll Call",
                    desc: "Interactive attendance grid",
                    icon: ClipboardCheck,
                    path: "/attendance",
                  },
                  {
                    title: "Faculty Timetable",
                    desc: "View weekly schedule",
                    icon: Calendar,
                    path: "/timetable",
                  },
                  {
                    title: "Academic Calendar",
                    desc: `${holidays.length} upcoming events`,
                    icon: CalendarDays,
                    path: "/calendar",
                  },
                ].map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={idx}
                      onClick={() => navigate(item.path)}
                      className="p-3.5 rounded-xl bg-background border border-line/50 hover:border-primary/40 transition cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-ink-faint" />
                      </div>
                      <h4 className="text-xs font-bold text-ink pt-1">{item.title}</h4>
                      <p className="text-[11px] text-ink-soft">{item.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Document Preview Modal */}
      <Modal
        isOpen={!!selectedFile}
        onClose={() => {
          setSelectedFile(null);
          setFileContent(null);
        }}
        title="Attached Absence Document"
        size="xl"
      >
        {fileContent?.type === "image" && (
          <div className="flex justify-center p-2 bg-background rounded-2xl border border-line">
            <img
              src={fileContent.content}
              alt="Proof"
              className="max-w-full max-h-[70vh] object-contain rounded-xl"
            />
          </div>
        )}
        {fileContent?.type === "pdf" && (
          <iframe
            src={fileContent.content}
            title="PDF Proof"
            className="w-full h-[70vh] rounded-2xl border border-line"
          />
        )}
        {fileContent?.type === "download" && (
          <div className="text-center py-10">
            <Download className="w-8 h-8 text-primary mx-auto mb-3" />
            <p className="text-xs font-semibold text-ink mb-4">
              Preview not supported directly in browser.
            </p>
            <a
              href={fileContent.content}
              download={fileContent.fileName}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white text-xs font-semibold rounded-xl hover:opacity-90 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Download Document
            </a>
          </div>
        )}
        {fileContent?.type === "error" && (
          <div className="p-6 text-center text-red-500 text-xs">
            <p>{fileContent.content}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
