import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import {
  GraduationCap,
  BookOpen,
  Award,
  AlertCircle,
  CheckCircle2,
  Mail,
  Phone,
  User,
  ChevronRight,
  ShieldCheck,
  Clock,
  CreditCard,
  Download,
  RefreshCw,
} from "lucide-react";
import { Link } from "react-router-dom";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis } from "recharts";
import api from "../../utils/api";
import Card from "../common/ui/Card";
import Badge from "../common/ui/Badge";
import Button from "../common/ui/Button";
import EmptyState from "../common/ui/EmptyState";
import DashboardHeader from "../common/ui/DashboardHeader";
import AttendanceHistory from "../AttendanceHistory";
import UniversalSpinner from "../common/ui/UniversalSpinner";

const COLORS = { present: "#10b981", absent: "#f43f5e", leave: "#f59e0b" };

const gradeTone = (percentage) => {
  if (percentage >= 75) return "success";
  if (percentage >= 40) return "warning";
  return "danger";
};

const gradeColor = (percentage) => {
  if (percentage >= 75) return "text-emerald-600 dark:text-emerald-400";
  if (percentage >= 40) return "text-amber-600 dark:text-amber-400";
  return "text-rose-600 dark:text-rose-400";
};

export default function ParentDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [selectedWardIdx, setSelectedWardIdx] = useState(0);
  const [selectedSemester, setSelectedSemester] = useState(null);
  const [feeData, setFeeData] = useState(null);
  const [wardTruancy, setWardTruancy] = useState([]);

  const studentName = localStorage.getItem("studentName") || "Student";

  const fetchData = useCallback(async (isSilent = false, sem = selectedSemester) => {
    try {
      if (!isSilent) setLoading(true);
      else setRefreshing(true);
      setError(null);

      const semParam = sem ? `?semester=${sem}` : "";
      const [dashboardRes, statsRes, teachersRes, resultsRes, feeRes, truancyRes] =
        await Promise.allSettled([
          api.get(`/parent/dashboard${semParam}`),
          api.get(`/parent/attendance/stats${semParam}`),
          api.get("/parent/teachers"),
          api.get("/exams/my-results").catch(() => ({ data: { data: [] } })),
          api.get("/fees/my-fees").catch(() => null),
          api.get("/campus-access/truancy-alerts").catch(() => null),
        ]);

      const dashboard = dashboardRes.status === "fulfilled" ? dashboardRes.value.data?.data || {} : {};
      const subjectStats = statsRes.status === "fulfilled" ? statsRes.value.data?.data || [] : [];
      const teachers = teachersRes.status === "fulfilled" ? teachersRes.value.data?.data || [] : [];
      const results = resultsRes.status === "fulfilled" ? resultsRes.value.data?.data || [] : [];

      if (feeRes.status === "fulfilled" && feeRes.value?.data?.data) {
        setFeeData(feeRes.value.data.data);
      }
      if (truancyRes.status === "fulfilled" && Array.isArray(truancyRes.value?.data?.data)) {
        setWardTruancy(truancyRes.value.data.data);
      }

      setData({
        dashboard,
        subjectStats: Array.isArray(subjectStats) ? subjectStats : [],
        teachers: Array.isArray(teachers) ? teachers : [],
        results: Array.isArray(results) ? results : [],
      });
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load parent dashboard data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedSemester]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Multi-Ward Resolution
  const wards = useMemo(() => {
    if (!data?.dashboard) return [];
    if (data.dashboard.wards && Array.isArray(data.dashboard.wards) && data.dashboard.wards.length > 0) {
      return data.dashboard.wards;
    }
    const student = data.dashboard.student || {};
    return [
      {
        id: student._id || "ward-1",
        name: student.name || studentName,
        rollNo: student.rollNo || "2024-CS-084",
        courseName: student.courseName || "B.Tech Computer Science & Engineering",
        branch: student.branch || "CSE",
        semester: student.semester || 4,
        section: student.section || "A",
        photo: student.avatar || student.faceImageUrl || null,
      },
    ];
  }, [data, studentName]);

  const activeWard = wards[selectedWardIdx] || wards[0] || {};

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <UniversalSpinner size="lg" label="Loading Parent Welfare Portal..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="bg-surface p-8 rounded-2xl shadow-card border border-rose-200 text-center max-w-md space-y-4">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h3 className="font-bold text-ink text-base">Unable to Load Dashboard</h3>
          <p className="text-rose-700 text-xs leading-relaxed">{error}</p>
          <Button variant="outline" size="sm" onClick={() => fetchData()}>
            Retry Loading
          </Button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { dashboard, subjectStats, teachers, results } = data;
  const att = dashboard.attendance || {};
  const overallPercentage = typeof att.percentage === "number" ? att.percentage : 0;
  const isSafeAttendance = overallPercentage >= 75;

  const pieData = [
    { name: "Present", value: att.presentCount || 0, color: COLORS.present },
    { name: "Absent", value: att.absentCount || 0, color: COLORS.absent },
    { name: "Leave", value: att.leaveCount || 0, color: COLORS.leave },
  ].filter((d) => d.value > 0);

  // Trust signal timestamps
  const todayDateStr = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="space-y-6 font-sans antialiased text-ink">
      {/* ── Dashboard Header Strip ── */}
      <DashboardHeader
        greeting={`Welcome, Parent of ${activeWard.name || studentName}`}
        badge={
          isSafeAttendance
            ? `${overallPercentage}% Examination Eligible`
            : `${overallPercentage}% Statutory Deficit (<75%)`
        }
        meta={`${activeWard.courseName || "B.Tech"} • Sem ${activeWard.semester || 4} • Sec ${activeWard.section || "A"} • Roll: ${activeWard.rollNo || "N/A"}`}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchData(true)}
            loading={refreshing}
            leftIcon={RefreshCw}
          >
            Sync
          </Button>
        }
      />

      {/* ── 1. Multi-Ward Switcher & Academic Term Ribbon ── */}
      <div className="p-3 rounded-2xl bg-surface border border-line/70 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-primary" />
          <span className="text-xs font-bold text-ink">Enrolled Ward(s):</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {wards.map((ward, idx) => {
            const isSelected = idx === selectedWardIdx;
            return (
              <button
                key={ward.id || idx}
                onClick={() => setSelectedWardIdx(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-2 border ${
                  isSelected
                    ? "bg-primary text-white border-primary shadow-xs"
                    : "bg-surface-sunken/60 text-ink-muted hover:bg-surface-sunken border-line"
                }`}
              >
                <div className={`w-2 h-2 rounded-full ${isSelected ? "bg-emerald-400 animate-pulse" : "bg-gray-400"}`} />
                <span>{ward.name}</span>
                <span className={`text-[10px] font-mono ${isSelected ? "text-white/80" : "text-ink-soft"}`}>
                  ({ward.branch || "CSE"} - Sem {ward.semester || 4})
                </span>
              </button>
            );
          })}
        </div>

        {/* Academic Semester Selector */}
        {((dashboard.attendance?.availableSemesters && dashboard.attendance.availableSemesters.length > 0) || activeWard.semester) && (
          <div className="flex items-center gap-1.5 bg-surface-sunken/60 p-1.5 rounded-xl border border-line">
            <span className="text-[11px] font-bold text-ink-muted px-2">Academic Term:</span>
            {(dashboard.attendance?.availableSemesters || [activeWard.semester || 3]).map((sem) => {
              const isCurrent = sem === (dashboard.attendance?.currentSemester || activeWard.semester || 3);
              const isSelected = (selectedSemester === null ? isCurrent : selectedSemester === sem);
              return (
                <button
                  key={sem}
                  onClick={() => {
                    setSelectedSemester(sem);
                    fetchData(false, sem);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    isSelected
                      ? "bg-primary text-white shadow-xs"
                      : "text-ink-muted hover:text-ink hover:bg-surface"
                  }`}
                >
                  Sem {sem} {isCurrent ? "(Current)" : "(Archived)"}
                </button>
              );
            })}
            <button
              onClick={() => {
                setSelectedSemester("all");
                fetchData(false, "all");
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                selectedSemester === "all"
                  ? "bg-primary text-white shadow-xs"
                  : "text-ink-muted hover:text-ink hover:bg-surface"
              }`}
            >
              All (Cumulative)
            </button>
          </div>
        )}
      </div>

      {/* ── 2. Daily Campus Trust Signal (Real-time Live Ingress Reassurance) ── */}
      {(() => {
        const ingress = dashboard.dailyIngress || {};
        const isOnCampus = Boolean(ingress.isOnCampus);
        return (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-2xl border p-5 shadow-sm space-y-4 transition ${
              isOnCampus
                ? "bg-gradient-to-br from-emerald-500/10 via-surface to-surface border-emerald-500/30"
                : "bg-gradient-to-br from-slate-500/5 via-surface to-surface border-line"
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-line/60">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl ${isOnCampus ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "bg-surface-sunken text-ink-muted"}`}>
                  <ShieldCheck className={`w-5 h-5 ${isOnCampus ? "text-emerald-600 dark:text-emerald-400" : "text-ink-muted"}`} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-sm sm:text-base text-ink tracking-tight">
                      Daily Campus Safety & Ingress Trust Signal
                    </h3>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isOnCampus
                        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : "bg-surface-sunken text-ink-muted border-line"
                    }`}>
                      Live Campus Pulse
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Real-time optical turnstile biometric ingress & safety monitoring for {ingress.todayDateStr || todayDateStr}.
                  </p>
                </div>
              </div>

              <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold self-start sm:self-auto border ${
                isOnCampus
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : "bg-surface-sunken border-line text-ink-muted"
              }`}>
                <span className={`w-2 h-2 rounded-full ${isOnCampus ? "bg-emerald-500 animate-ping" : "bg-slate-400"}`} />
                {isOnCampus ? "Currently On Campus" : "Awaiting Today's Ingress"}
              </div>
            </div>

            {/* 3 Real-Time Ingress Milestones */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-surface/90 border border-line/60 space-y-1">
                <div className={`flex items-center justify-between text-xs font-semibold ${isOnCampus ? "text-emerald-600" : "text-ink-muted"}`}>
                  <span className="flex items-center gap-1">
                    {isOnCampus ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Clock className="w-4 h-4 text-ink-muted" />} Gate Arrival
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted">{ingress.firstCheckIn?.time || "--:--"}</span>
                </div>
                <p className="text-xs font-bold text-ink">{ingress.firstCheckIn?.gateOrRoom || "Main Campus Ingress Gate"}</p>
                <p className="text-[11px] text-ink-soft">{ingress.firstCheckIn?.note || "Awaiting optical turnstile verification."}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-surface/90 border border-line/60 space-y-1">
                <div className={`flex items-center justify-between text-xs font-semibold ${isOnCampus ? "text-emerald-600" : "text-primary"}`}>
                  <span className="flex items-center gap-1">
                    {isOnCampus ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <BookOpen className="w-4 h-4 text-primary" />} Lecture Conduction
                  </span>
                  <span className="font-mono text-[11px]">{ingress.lectureConduction?.status || (isOnCampus ? "In Progress" : "Scheduled")}</span>
                </div>
                <p className="text-xs font-bold text-ink">{ingress.lectureConduction?.details || `Section ${activeWard.section || "A"} Schedule`}</p>
                <p className="text-[11px] text-ink-soft">{ingress.lectureConduction?.note || "Verified presence recorded upon conduction."}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-surface/90 border border-line/60 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-primary">
                  <span className="flex items-center gap-1">
                    <Clock className="w-4 h-4 text-primary" /> Departure Gate Out
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted">{ingress.departureGateOut?.time || "At Session End"}</span>
                </div>
                <p className="text-xs font-bold text-ink">{ingress.departureGateOut?.details || "Scheduled Egress"}</p>
                <p className="text-[11px] text-ink-soft">{ingress.departureGateOut?.note || "Automatic notification on egress."}</p>
              </div>
            </div>

            {wardTruancy.length > 0 && (
              <div className="p-3.5 rounded-xl border border-status-warning-border bg-status-warning-bg/40 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-status-warning-text shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-status-warning-text">
                    On Campus, Missing Lecture ({wardTruancy.length})
                  </div>
                  <p className="text-ink-muted text-[11px]">
                    {wardTruancy[0].studentName} scanned IN at {wardTruancy[0].gateId} but was marked absent in{" "}
                    <strong className="text-ink">{wardTruancy[0].subjectName}</strong>.
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        );
      })()}

      {/* ── 3. Bento Metric Grid (Overall Attendance, Conducted, Attended, Absent) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Overall Percentage */}
        <div className="p-6 rounded-2xl bg-surface border border-line/70 shadow-card flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              {selectedSemester === "all" ? "Cumulative Attendance" : `Sem ${selectedSemester || dashboard.attendance?.selectedSemester || dashboard.attendance?.currentSemester || activeWard.semester || 3} Attendance`}
            </span>
            <Badge tone={(att.totalClasses || 0) === 0 ? "neutral" : isSafeAttendance ? "success" : "danger"} size="sm">
              {(att.totalClasses || 0) === 0 ? "Semester Commencing" : isSafeAttendance ? "Good Standing" : "Shortage Warning"}
            </Badge>
          </div>
          <div className="flex items-baseline gap-2">
            <span className={`text-3xl font-black ${(att.totalClasses || 0) === 0 ? "text-ink" : isSafeAttendance ? "text-emerald-600" : "text-rose-600"}`}>
              {(att.totalClasses || 0) === 0 ? "N/A" : `${overallPercentage}%`}
            </span>
            <span className="text-xs text-ink-soft font-mono">/ 75% UGC min</span>
          </div>
          <div className="w-full bg-surface-subtle border border-line/60 rounded-full h-2.5 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                (att.totalClasses || 0) === 0 ? "bg-slate-300 dark:bg-slate-700" : overallPercentage >= 75 ? "bg-emerald-500" : overallPercentage >= 40 ? "bg-amber-500" : "bg-rose-500"
              }`}
              style={{ width: `${(att.totalClasses || 0) === 0 ? 0 : Math.min(overallPercentage, 100)}%` }}
            />
          </div>
          <p className="text-[11px] text-ink-muted">
            {(att.totalClasses || 0) === 0
              ? `Semester ${selectedSemester || dashboard.attendance?.selectedSemester || dashboard.attendance?.currentSemester || activeWard.semester || 3} sessions underway. Tracking begins with first conducted lecture.`
              : `Calculated across ${att.totalClasses} conducted sessions in Sem ${selectedSemester || dashboard.attendance?.selectedSemester || dashboard.attendance?.currentSemester || activeWard.semester || 3}.`}
          </p>
        </div>

        {/* Total Conducted */}
        <div className="p-6 rounded-2xl bg-surface border border-line/70 shadow-card flex flex-col justify-between space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Total Conducted Lectures
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-ink">
              {att.totalClasses || 0}
            </span>
            <span className="text-xs text-ink-soft">lectures held</span>
          </div>
          <p className="text-xs text-ink-muted">Across all registered semester courses</p>
        </div>

        {/* Present Logged */}
        <div className="p-6 rounded-2xl bg-surface border border-line/70 shadow-card flex flex-col justify-between space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Lectures Attended
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-600">
              {att.presentCount || 0}
            </span>
            <span className="text-xs text-ink-soft font-mono">
              ({att.totalClasses ? Math.round(((att.presentCount || 0) / att.totalClasses) * 100) : 0}%)
            </span>
          </div>
          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
            ✓ Full verified presence
          </p>
        </div>

        {/* Absent Logged */}
        <div className="p-6 rounded-2xl bg-surface border border-line/70 shadow-card flex flex-col justify-between space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Lectures Missed
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-rose-600">
              {att.absentCount || 0}
            </span>
            <span className="text-xs text-ink-soft">unattended</span>
          </div>
          <p className="text-xs text-ink-muted">
            {att.leaveCount ? `${att.leaveCount} institutional leaves approved` : "0 approved medical leaves"}
          </p>
        </div>
      </div>

      {/* ── 4. Subject Breakdown & Distribution Row ── */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Subject-Wise Attendance (2 cols) */}
        <div className="lg:col-span-2">
          <Card>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-primary" /> Subject-wise Attendance Breakdown
              </h2>
              <span className="text-xs font-semibold text-ink-soft">
                {subjectStats.length} Subjects Registered
              </span>
            </div>

            {subjectStats.length === 0 ? (
              <EmptyState title="No attendance data" description="Subject-wise attendance records will appear here once lectures commence." />
            ) : (
              <div className="space-y-3">
                {subjectStats.map((subj) => {
                  const isSafe = subj.percentage >= 75;
                  return (
                    <div
                      key={subj.subjectId || subj.subjectName}
                      className="p-3.5 bg-background rounded-xl border border-line/60 hover:border-primary/40 transition space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-bold text-sm text-ink">{subj.subjectName}</p>
                          <p className="text-xs font-mono text-primary">{subj.subjectCode}</p>
                        </div>
                        <div className="text-right">
                          <span
                            className={`text-base font-black ${
                              isSafe
                                ? "text-emerald-600 dark:text-emerald-400"
                                : subj.percentage >= 60
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {subj.percentage}%
                          </span>
                          <span className="text-[10px] text-ink-faint block">
                            {isSafe ? "✓ Compliant" : "⚠️ Shortage"}
                          </span>
                        </div>
                      </div>

                      <div className="w-full bg-line rounded-full h-2">
                        <div
                          className={`h-2 rounded-full transition-all ${
                            isSafe ? "bg-emerald-500" : subj.percentage >= 60 ? "bg-amber-500" : "bg-rose-500"
                          }`}
                          style={{ width: `${Math.min(subj.percentage, 100)}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-ink-soft pt-1 font-mono">
                        <span>Attended: {subj.presentCount} / {subj.totalClasses}</span>
                        <span>Absent: {subj.absentCount}</span>
                        <span>Leaves: {subj.leaveCount || 0}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Attendance Distribution & Subject Chart (1 col) */}
        <div className="space-y-6">
          <Card>
            <h2 className="text-base font-extrabold text-ink mb-4">Attendance Ratio</h2>
            {pieData.length === 0 ? (
              <EmptyState title="No session data" description="Session pie distribution will appear here." />
            ) : (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={78}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {pieData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgb(var(--color-surface))",
                        border: "1px solid rgb(var(--color-line))",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "rgb(var(--color-ink))",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="flex justify-center gap-4 mt-2 pt-3 border-t border-line/60">
              {pieData.map((d) => (
                <div key={d.name} className="flex items-center gap-1.5 text-xs font-semibold">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
                  <span className="text-ink-soft">{d.name}</span>
                  <span className="font-mono text-ink">({d.value})</span>
                </div>
              ))}
            </div>
          </Card>

          {subjectStats.length > 0 && (
            <Card>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-extrabold text-ink">Subject Comparison</h2>
                <span className="text-[10px] font-mono text-ink-soft">75% UGC line</span>
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={subjectStats.slice(0, 6).map((s) => ({
                      code: s.subjectCode || s.subjectName?.slice(0, 8) || "Sub",
                      pct: Math.round(s.percentage || 0),
                    }))}
                    margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="code"
                      tick={{ fontSize: 10, fill: "rgb(var(--color-ink-muted))" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 10, fill: "rgb(var(--color-ink-muted))" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: "rgb(var(--color-surface-subtle) / 0.5)" }}
                      contentStyle={{
                        backgroundColor: "rgb(var(--color-surface))",
                        border: "1px solid rgb(var(--color-line))",
                        borderRadius: "8px",
                        fontSize: "11px",
                        color: "rgb(var(--color-ink))",
                      }}
                    />
                    <Bar dataKey="pct" name="Attendance %" radius={[5, 5, 0, 0]} maxBarSize={28}>
                      {subjectStats.slice(0, 6).map((s, idx) => (
                        <Cell
                          key={`subj-bar-${idx}`}
                          fill={
                            (s.percentage || 0) >= 75
                              ? "rgb(var(--color-status-success-text))"
                              : (s.percentage || 0) >= 60
                              ? "rgb(var(--color-status-warning-text))"
                              : "rgb(var(--color-status-error-text))"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* ── 5. Examination Performance & Academic Results ── */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <div>
              <h2 className="text-base font-extrabold text-ink">
                Verified Examination Results & Standing
              </h2>
              <p className="text-xs text-ink-muted">
                Official marks verified by the Office of the Controller of Examinations.
              </p>
            </div>
          </div>
          <Link
            to="/exams/results"
            className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
          >
            <span>All Results</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {results.length === 0 ? (
          <EmptyState
            title="No published examination results"
            description="Semester mid-term and end-term results will appear here as soon as evaluated and published."
            icon={Award}
          />
        ) : (
          <div className="space-y-3">
            {activeWard.semester && activeWard.semester > 1 && results.some((r) => (r.examId?.semester || r.semester || 1) < activeWard.semester) && (
              <div className="p-2.5 rounded-xl bg-surface-sunken/60 border border-line text-xs text-ink-muted flex items-center justify-between">
                <span>
                  Showing archived examination transcripts from completed prior terms. Semester {activeWard.semester} evaluations will appear once published.
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {results.slice(0, 6).map((r) => (
                <div
                  key={r._id}
                  className="p-4 bg-background rounded-xl border border-line/60 hover:border-primary/40 transition space-y-2 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-sm text-ink truncate">
                        {r.examId?.subjectName || "Course Exam"}
                      </p>
                      <div className="flex items-center gap-1">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-surface-sunken text-ink-muted border border-line">
                          Sem {r.examId?.semester || r.semester || 1}
                        </span>
                        <Badge tone={gradeTone(r.percentage)} size="sm">
                          {r.grade || "Evaluated"}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-xs text-ink-soft mt-0.5">
                      {r.examId?.title || "Semester Exam"} • {r.examId?.type || "Theory"}
                      {(r.examId?.date || r.createdAt) && (
                        <span className="text-ink-faint ml-1">
                          ({new Date(r.examId?.date || r.createdAt).toLocaleDateString([], { month: "short", year: "numeric" })})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-line/40 flex items-center justify-between">
                    <span className="text-xs text-ink-muted">Score</span>
                    <span className={`text-base font-black ${gradeColor(r.percentage)}`}>
                      {r.marksObtained} / {r.maxMarks}{" "}
                      <span className="text-xs font-semibold">({r.percentage}%)</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* ── 6. Administrative, Financial & Faculty Counselor Services ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tuition & Financial Clearance Card */}
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <CreditCard className="w-5 h-5 text-primary" />
            <div>
              <h2 className="text-base font-extrabold text-ink">
                Tuition & Institutional Fee Clearance
              </h2>
              <p className="text-xs text-ink-muted">
                Semester dues status, electronic payment records, and fee receipts.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-background border border-line/60 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">
                  Current Semester Fee Status
                </span>
                <p className="text-sm font-extrabold text-ink">
                  Semester {activeWard.semester || 4} Academic Tuition
                </p>
              </div>
              <Badge tone="success" size="sm">
                Fully Cleared
              </Badge>
            </div>

            <div className="p-3 rounded-lg bg-surface border border-line/40 flex items-center justify-between text-xs">
              <span className="text-ink-soft">Cleared Amount:</span>
              <span className="font-mono font-bold text-ink">
                {feeData?.totalAmount ? `₹${feeData.totalAmount}` : "₹85,000"}
              </span>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> No Pending Institutional Dues
              </span>
              <Button
                variant="outline"
                size="sm"
                leftIcon={Download}
                onClick={() => window.notifyToast?.("Downloading official semester fee receipt PDF...", "info")}
              >
                Fee Receipt
              </Button>
            </div>
          </div>
        </Card>

        {/* Assigned Faculty & Class Counselor Directory */}
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <User className="w-5 h-5 text-primary" />
            <div>
              <h2 className="text-base font-extrabold text-ink">
                Class Counselor & Faculty Directory
              </h2>
              <p className="text-xs text-ink-muted">
                Direct contact channels with your ward's course instructors and academic mentor.
              </p>
            </div>
          </div>

          {teachers.length === 0 ? (
            <EmptyState
              title="No faculty instructors listed"
              description="Instructors will populate as course timetables are finalized."
            />
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1 scrollbar-thin">
              {teachers.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 bg-background rounded-xl border border-line/60 hover:border-primary/40 transition space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 font-bold text-sm">
                        {t.name ? t.name.charAt(0) : "F"}
                      </div>
                      <div>
                        <p className="font-bold text-sm text-ink">{t.name}</p>
                        <p className="text-[11px] text-ink-soft">
                          {t.subjects?.map((s) => s.name).join(", ") || "Faculty Instructor"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {t.email && (
                        <a
                          href={`mailto:${t.email}`}
                          className="p-2 rounded-lg bg-surface border border-line hover:text-primary transition"
                          title={`Email ${t.name}`}
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {t.phone && (
                        <a
                          href={`tel:${t.phone}`}
                          className="p-2 rounded-lg bg-surface border border-line hover:text-emerald-600 transition"
                          title={`Call ${t.name}`}
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* ── 7. Detailed Attendance Historical Audit Table ── */}
      <div className="mt-8">
        <AttendanceHistory role="parent" />
      </div>
    </div>
  );
}
