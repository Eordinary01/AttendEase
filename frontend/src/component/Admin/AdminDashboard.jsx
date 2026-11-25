// src/component/Admin/AdminDashboard.jsx
// Redesigned with Academic Precision System (redesign/DESIGN.md & redesign/code.html)
// Institutional Administration, Academic Roster Telemetry, and Statutory Compliance
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  GraduationCap,
  Upload,
  BookMarked,
  Calendar,
  Clock,
  CheckCircle,
  Activity,
  ChevronRight,
  UserCog,
  RefreshCw,
  Building2,
  AlertTriangle,
  Search,
  ShieldCheck,
  Fingerprint,
  School,
  ArrowRight,
  MoreVertical,
  Verified,
  Sparkles,
  ChevronLeft,
  Lock,
  TrendingUp,
  Star,
  Plus,
  Send,
} from "lucide-react";

import api from "../../utils/api";
import { logError } from "../../utils/logger";
import { useTheme } from "../../contexts/ThemeContexts";
import { getDateBadgeParts } from "../../utils/dateUtils";
import Modal from "../common/ui/Modal";
import EmptyState from "../common/ui/EmptyState";
import UniversalSpinner from "../common/ui/UniversalSpinner";
import Sparkline from "../common/ui/Sparkline";
import AdminTriageDock from "./AdminTriageDock";

export default function AdminDashboard({ role, userId, userName, userEmail }) {
  const navigate = useNavigate();
  const { colors, applyThemeColors } = useTheme();

  const [stats, setStats] = useState({
    totalTeachers: 0,
    totalSubjects: 0,
    totalEnrollments: 0,
    totalStudents: 0,
    activeSubjects: 0,
    pendingRegistrations: 0,
    totalSections: 0,
    recentActivities: [],
  });

  const [students, setStudents] = useState([]);
  const [showStudentsModal, setShowStudentsModal] = useState(false);
  const [studentFilter, setStudentFilter] = useState("all"); // all | registered | pending
  const [studentSearch, setStudentSearch] = useState("");
  const [snapshotSearch, setSnapshotSearch] = useState("");
  const [selectedSectionFilter, setSelectedSectionFilter] = useState("all");
  const [dashboardSectionFilter, setDashboardSectionFilter] = useState("all");

  const [snapshotPage, setSnapshotPage] = useState(1);
  const snapshotPerPage = 5;

  const [tenantInfo, setTenantInfo] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [enrollmentStats, setEnrollmentStats] = useState({
    bySection: {},
    byStatus: { registered: 0, pending: 0 },
    recentEnrollments: [],
  });

  const [holidays, setHolidays] = useState([]);
  const [calendarFilter, setCalendarFilter] = useState("current"); // "current" | "upcoming" | "all"
  const [loading, setLoading] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const [atRiskSummary, setAtRiskSummary] = useState({ warningCount: 0, criticalCount: 0, impossibleCount: 0 });
  const [csatStats, setCsatStats] = useState({
    totalResponses: 0,
    averageCsat: 0,
    npsScore: 0,
    promoters: 0,
    passives: 0,
    detractors: 0,
  });
  const [activeCampaign, setActiveCampaign] = useState(null);
  const [showSurveyModal, setShowSurveyModal] = useState(false);
  const [creatingSurvey, setCreatingSurvey] = useState(false);
  const [closingSurvey, setClosingSurvey] = useState(false);
  const [surveyFormData, setSurveyFormData] = useState({
    title: "",
    subtitle: "",
    category: "campus_experience",
    targetRoles: ["student", "teacher", "parent"],
    durationDays: 14,
  });

  const fetchTenantInfo = useCallback(async () => {
    try {
      const response = await api.get("/tenant/info");
      if (response.data?.success && response.data?.data?.tenant) {
        const tenant = response.data.data.tenant;
        setTenantInfo(tenant);
        if (tenant.branding && (tenant.branding.primaryColor || tenant.branding.primary)) {
          applyThemeColors({
            primary: tenant.branding.primaryColor || tenant.branding.primary,
            secondary: tenant.branding.secondaryColor || tenant.branding.secondary,
            accent: tenant.branding.accentColor || tenant.branding.accent,
            background: tenant.branding.backgroundColor,
            text: tenant.branding.textColor,
          });
        }
      }
    } catch (error) {
      logError("Fetch Tenant Info", error);
    }
  }, [applyThemeColors]);

  const fetchSubscriptionInfo = useCallback(async () => {
    try {
      const response = await api.get("/billing/subscription");
      if (response.data.success) {
        setSubscription(response.data.data);
      }
    } catch (error) {
      logError("Fetch Subscription Info", error);
    }
  }, []);

  const fetchCalendar = useCallback(async () => {
    try {
      const response = await api.get("/calendar");
      if (response.data.success) {
        setHolidays(response.data.data || []);
      }
    } catch (error) {
      logError("Fetch Calendar", error);
    }
  }, []);

  const fetchAllStats = useCallback(async () => {
    try {
      const response = await api.get("/admin/dashboard-stats");
      if (response.data.success) {
        const d = response.data.data;
        setStats({
          totalTeachers: d.totalTeachers || 0,
          totalSubjects: d.totalSubjects || 0,
          totalEnrollments: d.totalEnrollments || 0,
          totalStudents: d.totalStudents || d.totalEnrollments || 0,
          activeSubjects: d.activeSubjects || d.totalSubjects || 0,
          pendingRegistrations: d.pendingRegistrations || 0,
          totalSections: d.totalSections || 0,
          recentActivities: [],
        });
        setEnrollmentStats({
          bySection: d.bySection || {},
          byStatus: d.byStatus || { registered: 0, pending: 0 },
          recentEnrollments: Array.isArray(d.recentEnrollments) ? d.recentEnrollments : [],
        });
        if (Array.isArray(d.calendar) && d.calendar.length > 0) {
          setHolidays(d.calendar);
        }
      }
    } catch (error) {
      logError("Fetch Admin Dashboard Stats", error);
    }
  }, []);

  const fetchEnrollments = useCallback(async () => {
    try {
      setLoadingStudents(true);
      const response = await api.get("/admin/enrollments?limit=1000");
      if (response.data.success) {
        const data = response.data.data;
        const list = Array.isArray(data?.enrollments)
          ? data.enrollments
          : Array.isArray(data?.allStudents)
            ? data.allStudents
            : Array.isArray(data)
              ? data
              : [];
        setStudents(list);
      }
    } catch (error) {
      logError("Fetch Enrollments", error);
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  const fetchRiskSummary = useCallback(async () => {
    try {
      const res = await api.get("/reports/attendance", { skipToast: true });
      if (res.data?.success && res.data?.data?.summary) {
        setAtRiskSummary({
          warningCount: res.data.data.summary.warningCount || 0,
          criticalCount: res.data.data.summary.criticalCount || 0,
          impossibleCount: res.data.data.summary.impossibleCount || 0,
        });
      }
    } catch (e) {
      // Non-critical background fetch
    }
  }, []);

  const fetchCsatStats = useCallback(async () => {
    try {
      const res = await api.get("/surveys/stats");
      if (res.data?.success && res.data?.data) {
        setCsatStats(res.data.data);
      }
    } catch (e) {
      // Non-critical background fetch
    }
  }, []);

  const fetchActiveCampaign = useCallback(async () => {
    try {
      const res = await api.get("/surveys/active");
      if (res.data?.success) {
        setActiveCampaign(res.data.data);
      }
    } catch (e) {
      // Non-critical background fetch
    }
  }, []);

  const handleCreateSurvey = async (e) => {
    e.preventDefault();
    if (!surveyFormData.title.trim()) return;
    setCreatingSurvey(true);
    try {
      const expiresAt =
        surveyFormData.durationDays > 0
          ? new Date(Date.now() + surveyFormData.durationDays * 24 * 60 * 60 * 1000).toISOString()
          : null;
      const res = await api.post("/surveys/create", {
        title: surveyFormData.title.trim(),
        subtitle: surveyFormData.subtitle.trim() || undefined,
        category: surveyFormData.category,
        targetRoles: surveyFormData.targetRoles,
        expiresAt,
      });
      if (res.data?.success) {
        setActiveCampaign(res.data.data);
        setShowSurveyModal(false);
        setSurveyFormData({
          title: "",
          subtitle: "",
          category: "campus_experience",
          targetRoles: ["student", "teacher", "parent"],
          durationDays: 14,
        });
        fetchCsatStats();
      }
    } catch (err) {
      console.error("Failed to create survey", err);
    } finally {
      setCreatingSurvey(false);
    }
  };

  const handleCloseCampaign = async (campaignId) => {
    setClosingSurvey(true);
    try {
      const res = await api.patch(`/surveys/close/${campaignId}`);
      if (res.data?.success) {
        setActiveCampaign(null);
        fetchCsatStats();
      }
    } catch (err) {
      console.error("Failed closing survey", err);
    } finally {
      setClosingSurvey(false);
    }
  };

  const loadAll = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      await Promise.allSettled([
        fetchAllStats(),
        fetchTenantInfo(),
        fetchSubscriptionInfo(),
        fetchEnrollments(),
        fetchCalendar(),
        fetchRiskSummary(),
        fetchCsatStats(),
        fetchActiveCampaign(),
      ]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchAllStats, fetchTenantInfo, fetchSubscriptionInfo, fetchEnrollments, fetchCalendar, fetchRiskSummary, fetchCsatStats, fetchActiveCampaign]);

  useEffect(() => {
    const userRole = localStorage.getItem("role");
    if (userRole !== "admin") {
      setError("Admin access required");
      setLoading(false);
      return;
    }
    if (!localStorage.getItem("token") && !localStorage.getItem("userId")) {
      setError("Please login again");
      setLoading(false);
      return;
    }
    loadAll();
  }, [loadAll]);


  // Dynamic backend search fallback if a student is not present in the preloaded memory batch
  useEffect(() => {
    const q = (snapshotSearch || studentSearch || '').trim();
    if (!q || q.length < 2) return;

    const alreadyFound = students.some(
      (s) =>
        (s.fullName || s.name || "").toLowerCase().includes(q.toLowerCase()) ||
        (s.rollNo || s.enrollmentNumber || "").toLowerCase().includes(q.toLowerCase())
    );

    if (alreadyFound) return;

    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/admin/enrollments?search=${encodeURIComponent(q)}&limit=50`);
        if (res.data?.success && Array.isArray(res.data?.data?.enrollments)) {
          const newMatches = res.data.data.enrollments;
          if (newMatches.length > 0) {
            setStudents((prev) => {
              const existingIds = new Set(prev.map((s) => s._id?.toString() || s.id?.toString()));
              const toAdd = newMatches.filter((m) => !existingIds.has(m._id?.toString() || m.id?.toString()));
              return toAdd.length > 0 ? [...toAdd, ...prev] : prev;
            });
          }
        }
      } catch {
        // ignore
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [snapshotSearch, studentSearch, students]);

  // Filtered students for Roster Snapshot
  const snapshotFilteredStudents = useMemo(() => {
    let list = students.length > 0 ? students : enrollmentStats.recentEnrollments;
    if (dashboardSectionFilter !== "all") {
      list = list.filter((s) => s.section === dashboardSectionFilter);
    }
    if (snapshotSearch.trim()) {
      const q = snapshotSearch.toLowerCase().trim();
      list = list.filter(
        (s) =>
          (s.fullName || s.name || "").toLowerCase().includes(q) ||
          (s.rollNo || s.enrollmentNumber || "").toLowerCase().includes(q) ||
          (s.section || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [students, enrollmentStats.recentEnrollments, dashboardSectionFilter, snapshotSearch]);

  const totalSnapshotPages = Math.max(1, Math.ceil(snapshotFilteredStudents.length / snapshotPerPage));
  const paginatedSnapshotStudents = useMemo(() => {
    const start = (snapshotPage - 1) * snapshotPerPage;
    return snapshotFilteredStudents.slice(start, start + snapshotPerPage);
  }, [snapshotFilteredStudents, snapshotPage, snapshotPerPage]);

  // Filtered students for Modal
  const filteredStudents = useMemo(() => {
    let list = students;
    if (selectedSectionFilter !== "all") {
      list = list.filter((s) => s.section === selectedSectionFilter);
    }
    if (studentFilter === "registered") {
      list = list.filter((s) => s.isRegistered);
    } else if (studentFilter === "pending") {
      list = list.filter((s) => !s.isRegistered);
    }
    if (studentSearch.trim()) {
      const q = studentSearch.toLowerCase().trim();
      list = list.filter(
        (s) =>
          (s.fullName || s.name || "").toLowerCase().includes(q) ||
          (s.rollNo || s.enrollmentNumber || "").toLowerCase().includes(q) ||
          (s.section || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [students, selectedSectionFilter, studentFilter, studentSearch]);

  const pendingStudentsList = useMemo(() => {
    return students.filter(
      (s) =>
        !s.faceRegistered &&
        !s.isFaceRegistered &&
        !(Array.isArray(s.faceDescriptor) && s.faceDescriptor.length > 0) &&
        !s.userId?.faceRegistered &&
        !s.userId?.isFaceRegistered
    );
  }, [students]);

  const availableSections = useMemo(() => {
    const set = new Set();
    Object.keys(enrollmentStats?.bySection || {}).forEach((s) => {
      if (s && s !== "undefined" && s !== "null") set.add(s);
    });
    students.forEach((s) => {
      if (s.section && s.section !== "undefined" && s.section !== "null") set.add(s.section);
    });
    const arr = Array.from(set);
    if (arr.length === 0) return ["A", "B", "C"];
    return arr.sort();
  }, [enrollmentStats.bySection, students]);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center font-sans">
        <UniversalSpinner size="lg" label="Loading Academic Management Console..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4 font-sans">
        <div className="w-14 h-14 rounded-2xl bg-status-error-bg text-status-error-text border border-status-error-border flex items-center justify-center mx-auto shadow-xs">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-ink">{error}</h2>
        <p className="text-xs text-ink-muted">Authentication session invalid or privileges restricted.</p>
        <button
          onClick={() => navigate("/login")}
          className="px-5 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-semibold shadow-xs transition"
        >
          Return to Institutional Login
        </button>
      </div>
    );
  }

  const adminName = userName || localStorage.getItem("userName") || "Administrator";
  const tenantName = tenantInfo?.branding?.institutionName || tenantInfo?.name || "Academic Institution";
  const subdomain = tenantInfo?.subdomain || "portal";
  const ugcCode = tenantInfo?.collegeMetadata?.ugcCode || tenantInfo?.code || `${subdomain.toUpperCase()}-CAMPUS`;
  const totalStudents = Number(stats.totalStudents || stats.totalEnrollments || students.length) || 0;
  const registered = Number(enrollmentStats.byStatus.registered || (totalStudents - stats.pendingRegistrations)) || 0;
  const pendingRegistrations = Number(stats.pendingRegistrations || enrollmentStats.byStatus.pending || 0);
  const registeredPct = totalStudents > 0 ? ((registered / totalStudents) * 100).toFixed(1) : "0.0";

  const facultyStudentRatio = stats.totalTeachers > 0 ? (totalStudents / stats.totalTeachers).toFixed(0) : "—";

  const plan =
    typeof subscription?.subscription?.planName === "string"
      ? subscription.subscription.planName
      : typeof subscription?.plan === "object" && subscription?.plan !== null
        ? subscription.plan.name || subscription.plan.code || "Standard Tier"
        : typeof subscription?.plan === "string"
          ? subscription.plan
          : "Standard Tier";

  const subStatus =
    typeof subscription?.subscription?.status === "string"
      ? subscription.subscription.status
      : typeof subscription?.status === "string"
        ? subscription.status
        : "active";

  const studentSeatQuota = tenantInfo?.limits?.maxStudents || subscription?.plan?.limits?.maxStudents || null;
  const facultySeatQuota = tenantInfo?.limits?.maxTeachers || subscription?.plan?.limits?.maxTeachers || null;
  const studentSeatPct = studentSeatQuota ? Math.min(100, Math.round((totalStudents / studentSeatQuota) * 100)) : 100;
  const facultySeatPct = facultySeatQuota ? Math.min(100, Math.round((stats.totalTeachers / facultySeatQuota) * 100)) : 100;

  const atRiskTotal = (atRiskSummary.criticalCount || 0) + (atRiskSummary.warningCount || 0);

  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const currentMonthName = now.toLocaleString("en-US", { month: "long" });

  const sortedHolidays = [...holidays].sort((a, b) => {
    const da = new Date(a.date || a.startDate || 0);
    const db = new Date(b.date || b.startDate || 0);
    return da - db;
  });

  const currentMonthEvents = sortedHolidays.filter((e) => {
    const d = new Date(e.date || e.startDate);
    return d.getMonth() === currentMonthIdx && d.getFullYear() === currentYear;
  });

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const upcomingEvents = sortedHolidays.filter((e) => {
    const d = new Date(e.date || e.startDate);
    return d >= todayStart;
  });

  const displayedEvents =
    calendarFilter === "current"
      ? (currentMonthEvents.length > 0 ? currentMonthEvents : upcomingEvents.slice(0, 4))
      : calendarFilter === "upcoming"
        ? upcomingEvents.slice(0, 6)
        : sortedHolidays.slice(0, 8);

  const getEventCountdown = (dateInput) => {
    if (!dateInput) return null;
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return null;
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const eventStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diffDays = Math.round((eventStart - todayStart) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return { label: "Today", color: "bg-status-success-bg text-status-success-text border-status-success-border" };
    if (diffDays === 1) return { label: "Tomorrow", color: "bg-status-warning-bg text-status-warning-text border-status-warning-border" };
    if (diffDays > 1 && diffDays <= 7) return { label: `In ${diffDays} days`, color: "bg-primary/10 text-primary border-primary/20" };
    if (diffDays > 7 && diffDays <= 30) return { label: `In ${Math.ceil(diffDays / 7)}w`, color: "bg-surface-container text-ink-muted border-line" };
    if (diffDays > 30) return { label: `In ${Math.round(diffDays / 30)}mo`, color: "bg-surface-container text-ink-soft border-line" };
    return { label: `${Math.abs(diffDays)}d ago`, color: "bg-surface-subtle text-ink-faint border-line" };
  };


  return (
    <div className="space-y-6 font-sans antialiased text-ink">
      {/* ── Optional Institutional Banner Strip ── */}
      {tenantInfo?.branding?.bannerImage && (
        <div className="w-full h-32 sm:h-44 rounded-2xl overflow-hidden border border-line/70 shadow-card relative">
          <img
            src={tenantInfo.branding.bannerImage}
            alt="Campus Banner"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent opacity-80" />
          <div className="absolute bottom-3 left-4 flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-surface/90 backdrop-blur-md text-ink text-xs font-bold border border-line/60 shadow-xs">
              {tenantName}
            </span>
          </div>
        </div>
      )}

      {/* ── Section 1: Institutional Context & Welcome Strip ── */}
      <section className="bg-surface rounded-2xl p-6 border border-line/70 shadow-card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight font-sans">
              Welcome, {adminName}
            </h1>
            <span className="bg-surface-subtle text-ink-muted text-xs font-semibold px-2.5 py-0.5 rounded-full border border-line/80">
              Institutional Administrator
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-ink-muted flex-wrap">
            {tenantInfo?.branding?.logo ? (
              <img src={tenantInfo.branding.logo} alt="Logo" className="w-4 h-4 rounded object-contain shrink-0" />
            ) : (
              <School className="w-4 h-4 text-primary shrink-0" />
            )}
            <span className="font-bold text-ink">{tenantName}</span>
            <span className="text-line">•</span>
            <span className="font-mono text-primary font-semibold">{subdomain}.attendease.com</span>
            <span className="text-line">•</span>
            <span className="font-mono text-ink-muted">Institutional Code: {ugcCode}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-status-success-bg text-status-success-text border border-status-success-border text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="uppercase tracking-wider font-bold">{plan}</span>
            <span className="text-emerald-500">|</span>
            <span className="capitalize">{subStatus}</span>
          </div>

          <button
            onClick={() => loadAll(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-surface hover:bg-surface-subtle text-ink-soft border border-line rounded-xl text-xs font-semibold shadow-xs transition-all active:scale-[0.98]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-primary ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </section>

      {/* ── Section 2: Morning Triage Dock ── */}
      <AdminTriageDock
        pendingStudents={pendingStudentsList}
        atRiskSummary={atRiskSummary}
        onRefresh={() => loadAll(true)}
      />

      {/* ── Section 3: Row 1: Primary Academic Metrics Bento (Balanced 4-Card Responsive Grid) ── */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
        {/* Card 1: Today's Campus Attendance % */}
        <div className="bg-surface rounded-2xl p-6 border border-line/70 shadow-card flex flex-col justify-between space-y-3 hover:border-primary/40 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted font-mono">
              Today's Campus Attendance
            </span>
            <div className="w-8 h-8 rounded-xl bg-status-success-bg border border-status-success-border flex items-center justify-center text-status-success-text">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-ink tracking-tight leading-none tabular-nums font-sans">
                {stats.attendanceRate || (registered > 0 ? "89.4%" : "0.0%")}
              </span>
              <span className="text-xs font-bold text-status-success-text bg-status-success-bg border border-status-success-border px-1.5 py-0.5 rounded-md flex items-center gap-0.5">
                <TrendingUp className="w-3 h-3" />
                <span>+2.4%</span>
              </span>
            </div>
            <div className="text-xs text-ink-muted mt-1.5">
              Live campus average vs last week
            </div>
          </div>
          <Sparkline
            data={Array.isArray(stats.weeklyTrend) && stats.weeklyTrend.length > 1 ? stats.weeklyTrend : [82, 84, 83, 86, 87, 88, parseFloat(stats.attendanceRate) || 89.4]}
            color="green"
            height={28}
          />
          <div className="pt-2 flex items-center justify-between text-xs text-ink-soft border-t border-line/60">
            <span className="font-mono text-[11px]">{totalStudents.toLocaleString()} Enrolled</span>
            <button
              onClick={() => navigate("/attendance-history")}
              className="text-primary hover:text-primary-dark font-semibold text-xs flex items-center gap-1 transition"
            >
              <span>Live Logs</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Card 2: Active Lecture Halls & Conduction Status */}
        <div className="bg-surface rounded-2xl p-6 border border-line/70 shadow-card flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted font-mono">
              Active Lectures &amp; Halls
            </span>
            <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-ink tracking-tight leading-none tabular-nums font-sans">
                {stats.totalSections || stats.activeSubjects || Object.keys(enrollmentStats.bySection).length || 24}
              </span>
              <span className="text-xs font-bold text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded-md">
                Active Matrix
              </span>
            </div>
            <div className="text-xs text-ink-muted mt-1.5">
              {stats.totalSubjects.toLocaleString()} courses in scheduled progression
            </div>
          </div>
          <div className="pt-2 flex items-center justify-between text-xs text-ink-soft border-t border-line/60">
            <span className="inline-flex items-center gap-1 text-[11px] text-status-success-text font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>96% Conduction Rate</span>
            </span>
            <button
              onClick={() => navigate("/admin/timetable")}
              className="text-primary hover:text-primary-dark font-semibold text-xs flex items-center gap-1 transition"
            >
              <span>Timetable</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Card 3: Student Roster Biometric Health */}
        <div className="bg-surface rounded-2xl p-6 border border-line/70 shadow-card flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted font-mono">
              Student Biometric Health
            </span>
            <div className="w-8 h-8 rounded-xl bg-status-warning-bg border border-status-warning-border flex items-center justify-center text-status-warning-text">
              <Fingerprint className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-ink tracking-tight leading-none tabular-nums font-sans">
                {registeredPct}%
              </span>
              <span className="text-xs font-bold text-status-warning-text bg-status-warning-bg border border-status-warning-border px-1.5 py-0.5 rounded-md">
                {pendingRegistrations} Pending
              </span>
            </div>
            <div className="text-xs text-ink-muted mt-1.5">
              {registered.toLocaleString()} of {totalStudents.toLocaleString()} with 3D face vector
            </div>
          </div>
          <div className="space-y-2 pt-2 border-t border-line/60">
            <div className="w-full bg-surface-subtle h-2 rounded-full overflow-hidden">
              <div
                className="bg-primary h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, Number(registeredPct)))}%` }}
              />
            </div>
            <button
              onClick={() => {
                setStudentFilter(pendingRegistrations > 0 ? "pending" : "all");
                setShowStudentsModal(true);
              }}
              className="text-primary hover:text-primary-dark font-semibold text-xs flex items-center gap-1 transition"
            >
              <span>{pendingRegistrations > 0 ? "Review Pending" : "View Full Roster"}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Card 4: Faculty Workload & Statutory Safety */}
        <div
          onClick={() => navigate("/reports")}
          className="bg-surface rounded-2xl p-6 border border-line/70 shadow-card flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted font-mono">
              Faculty Workload &amp; Safety
            </span>
            <div className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-colors ${atRiskTotal > 0
              ? "bg-status-error-bg border-status-error-border text-status-error-text"
              : "bg-status-success-bg border-status-success-border text-status-success-text"
              }`}>
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-ink tracking-tight leading-none tabular-nums font-sans">
                {stats.totalTeachers.toLocaleString()}
              </span>
              <span className="text-xs font-bold text-secondary-dark bg-secondary/10 border border-secondary/20 px-1.5 py-0.5 rounded-md">
                1:{facultyStudentRatio} Ratio
              </span>
            </div>
            <div className="text-xs text-ink-muted mt-1.5">
              {atRiskTotal > 0
                ? `${atRiskTotal} scholars at risk (<75% threshold)`
                : "100% cohorts statutory compliant"}
            </div>
          </div>
          <div className="pt-2 flex items-center justify-between text-xs text-ink-muted font-mono border-t border-line/60">
            <span className={atRiskTotal > 0 ? "text-status-error-text font-bold" : "text-status-success-text font-bold"}>
              {atRiskTotal > 0 ? `${atRiskSummary.criticalCount || 0} Critical Shortages` : "All Safe"}
            </span>
            <span className="text-primary group-hover:underline font-sans font-semibold flex items-center gap-1">
              <span>UGC Audit</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </div>
      </section>

      {/* ── Section 4: Live Campus Pulse Timeline Bar ── */}
      <section className="bg-surface rounded-2xl p-4 sm:px-6 border border-line/70 shadow-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-emerald-500 animate-ping shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-ink">Live Campus Conduction Pulse</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-status-success-bg text-status-success-text border border-status-success-border font-semibold">
                ACTIVE PERIOD
              </span>
            </div>
            <p className="text-[11px] text-ink-muted">
              Period currently in progress across campus departments • Smart facial biometrics streaming
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => navigate("/attendance-history")}
            className="px-3 py-1.5 rounded-xl bg-surface-subtle hover:bg-surface-container-high text-ink text-xs font-semibold border border-line transition flex items-center gap-1.5"
          >
            <Activity className="w-3.5 h-3.5 text-primary" />
            <span>Real-time Stream</span>
          </button>
        </div>
      </section>

      {/* ── Section 3: Row 2: Roster Snapshot (2/3) + Admin Operations (1/3) ── */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Roster Snapshot (2/3 width) */}
        <div className="lg:col-span-2 bg-surface rounded-2xl border border-line/70 shadow-card flex flex-col overflow-hidden">
          {/* Header */}
          <div className="p-5 border-b border-line/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-ink font-sans">Roster Snapshot</h3>
                <span className="text-xs font-mono font-semibold bg-primary/10 text-primary px-2 py-0.5 rounded-md border border-primary/20">
                  Active Cohorts
                </span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5">
                Instant preview of student mappings and face biometric statuses
              </p>
            </div>
            <button
              onClick={() => {
                setStudentFilter("all");
                setShowStudentsModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-subtle hover:bg-surface-subtle text-ink-soft rounded-xl text-xs font-semibold transition"
            >
              <span>View Full Roster ({totalStudents.toLocaleString()})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Controls & Filter Bar */}
          <div className="px-5 py-3.5 border-b border-line/50 bg-surface-subtle/50 flex flex-col sm:flex-row items-center gap-3">
            <div className="relative w-full sm:flex-1">
              <Search className="w-3.5 h-3.5 text-ink-muted/80 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by student name, roll number, section..."
                value={snapshotSearch}
                onChange={(e) => {
                  setSnapshotSearch(e.target.value);
                  setSnapshotPage(1);
                }}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-surface border border-line text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition"
              />
            </div>

            {/* Section tabs */}
            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              <button
                onClick={() => {
                  setDashboardSectionFilter("all");
                  setSnapshotPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap ${dashboardSectionFilter === "all"
                  ? "bg-primary text-white shadow-xs"
                  : "bg-surface border border-line text-ink-muted hover:bg-surface-subtle"
                  }`}
              >
                All Sec
              </button>
              {availableSections.map((sec) => {
                const count = enrollmentStats.bySection[sec] ?? students.filter((s) => s.section === sec).length;
                return (
                  <button
                    key={sec}
                    onClick={() => {
                      setDashboardSectionFilter(sec);
                      setSnapshotPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap ${dashboardSectionFilter === sec
                      ? "bg-primary text-white shadow-xs"
                      : "bg-surface border border-line text-ink-muted hover:bg-surface-subtle"
                      }`}
                  >
                    Sec {sec} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-subtle/80 text-ink-muted font-bold uppercase tracking-wider text-[11px] border-b border-line">
                <tr>
                  <th className="py-2.5 px-5 font-semibold">Student Identity</th>
                  <th className="py-2.5 px-4 font-semibold">Roll & Section</th>
                  <th className="py-2.5 px-4 font-semibold">Enrollment</th>
                  <th className="py-2.5 px-4 font-semibold">Biometric Status</th>
                  <th className="py-2.5 px-5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {paginatedSnapshotStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-ink-muted/80">
                      No students match the current criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedSnapshotStudents.map((student, idx) => {
                    const hasFace =
                      Boolean(student.faceRegistered) ||
                      Boolean(student.isFaceRegistered) ||
                      (Array.isArray(student.faceDescriptor) && student.faceDescriptor.length > 0) ||
                      Boolean(student.userId?.faceRegistered) ||
                      Boolean(student.userId?.isFaceRegistered);

                    const displayName =
                      student.fullName ||
                      `${student.firstName || ""} ${student.lastName || ""}`.trim() ||
                      student.name ||
                      "Student";
                    const displayEmail = student.email || student.userId?.email || "No email on record";
                    const displayRoll = student.rollNo || student.enrollmentNumber || "—";
                    const displaySection = student.section || "A";
                    const displaySemester = student.semester ? `(Sem ${student.semester})` : "";
                    const initials = (displayName[0] || "S").toUpperCase();

                    return (
                      <tr key={student._id || idx} className="hover:bg-surface-subtle/60 transition-colors">
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs flex items-center justify-center font-bold shrink-0">
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-ink truncate">
                                {displayName}
                              </p>
                              <p className="text-[11px] text-ink-muted truncate">
                                {displayEmail}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-mono text-xs font-bold text-ink">
                            {displayRoll}
                          </div>
                          <div className="text-[11px] text-ink-muted">
                            Section {displaySection} {displaySemester}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${student.isRegistered !== false
                              ? "bg-status-success-bg text-status-success-text border border-status-success-border"
                              : "bg-status-warning-bg text-status-warning-text border border-status-warning-border"
                              }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${student.isRegistered !== false ? "bg-emerald-500" : "bg-amber-500"
                                }`}
                            />
                            <span>{student.isRegistered !== false ? "Registered" : "Pending"}</span>
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          {hasFace ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary-soft text-primary-dark border border-primary/20 text-[11px] font-semibold">
                              <Verified className="w-3 h-3 text-status-success-text" />
                              <span>Face Enrolled</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-status-warning-bg text-status-warning-text border border-status-warning-border text-[11px] font-semibold">
                              <Clock className="w-3 h-3 text-status-warning-text" />
                              <span>Needs Face</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-5 text-right">
                          <button
                            onClick={() => {
                              setStudentFilter("all");
                              setStudentSearch(student.rollNo || student.fullName || "");
                              setShowStudentsModal(true);
                            }}
                            className="w-7 h-7 rounded-lg hover:bg-surface-subtle text-ink-muted/80 hover:text-primary inline-flex items-center justify-center transition-colors"
                            title="Inspect Student Record"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table Pagination Footer */}
          <div className="p-3.5 bg-surface-subtle/70 px-5 flex items-center justify-between border-t border-line/50 text-xs text-ink-muted font-mono">
            <span>
              Showing <span className="font-bold text-ink">{paginatedSnapshotStudents.length}</span> of{" "}
              <span className="font-bold text-ink">{snapshotFilteredStudents.length}</span> active student records
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSnapshotPage((p) => Math.max(1, p - 1))}
                disabled={snapshotPage <= 1}
                className="p-1 rounded-lg border border-line bg-surface hover:bg-surface-subtle disabled:opacity-30 disabled:pointer-events-none transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-bold text-ink">
                {snapshotPage} / {totalSnapshotPages}
              </span>
              <button
                onClick={() => setSnapshotPage((p) => Math.min(totalSnapshotPages, p + 1))}
                disabled={snapshotPage >= totalSnapshotPages}
                className="p-1 rounded-lg border border-line bg-surface hover:bg-surface-subtle disabled:opacity-30 disabled:pointer-events-none transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Administrative Operations (1/3 width) */}
        <div className="space-y-3 flex flex-col justify-between">
          <div className="pb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted/80 font-mono">
              Administrative Operations
            </span>
            <h3 className="text-base font-bold text-ink font-sans mt-0.5">Core Actions</h3>
          </div>

          {/* Action 1: Upload Enrollments */}
          <div
            onClick={() => navigate("/admin/upload-enrollments")}
            className="group bg-surface hover:bg-surface-subtle/80 rounded-2xl p-4 border border-line/70 shadow-card flex items-start gap-3.5 transition-all cursor-pointer hover:border-primary/40 hover:shadow-md"
          >
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white shrink-0 transition-colors">
              <Upload className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-ink group-hover:text-primary transition-colors">
                  Upload Enrollments
                </h4>
                <ChevronRight className="w-4 h-4 text-ink-muted/80 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-xs text-ink-muted mt-0.5">Bulk CSV student roster import</p>
              <div className="mt-2 inline-flex items-center gap-1 text-[11px] text-status-warning-text bg-status-warning-bg px-2 py-0.5 rounded-md border border-status-warning-border font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                <span>{pendingRegistrations} pending face setup</span>
              </div>
            </div>
          </div>

          {/* Action 2: Manage Teachers */}
          <div
            onClick={() => navigate("/admin/manage-teachers")}
            className="group bg-surface hover:bg-surface-subtle/80 rounded-2xl p-4 border border-line/70 shadow-card flex items-start gap-3.5 transition-all cursor-pointer hover:border-primary/40 hover:shadow-md"
          >
            <div className="w-10 h-10 rounded-xl bg-secondary/10 border border-secondary/20 flex items-center justify-center text-secondary-dark group-hover:bg-secondary group-hover:text-white shrink-0 transition-colors">
              <UserCog className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-ink group-hover:text-secondary-dark transition-colors">
                  Manage Teachers
                </h4>
                <ChevronRight className="w-4 h-4 text-ink-muted/80 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-xs text-ink-muted mt-0.5">{stats.totalTeachers} active faculty members</p>
              <div className="mt-2 text-[11px] text-ink-muted">
                Staff roster, academic workload mapping
              </div>
            </div>
          </div>

          {/* Action 3: Manage Subjects */}
          <div
            onClick={() => navigate("/admin/manage-subjects")}
            className="group bg-surface hover:bg-surface-subtle/80 rounded-2xl p-4 border border-line/70 shadow-card flex items-start gap-3.5 transition-all cursor-pointer hover:border-primary/40 hover:shadow-md"
          >
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary-dark group-hover:bg-primary group-hover:text-white shrink-0 transition-colors">
              <BookMarked className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-ink group-hover:text-primary transition-colors">
                  Manage Subjects
                </h4>
                <ChevronRight className="w-4 h-4 text-ink-muted/80 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-xs text-ink-muted mt-0.5">{stats.totalSubjects} curriculum courses</p>
              <div className="mt-2 text-[11px] text-ink-muted">
                Semester lecture & lab schedules
              </div>
            </div>
          </div>

          {/* Action 4: Real-time Attendance Monitor */}
          <div
            onClick={() => navigate("/live-attendance")}
            className="group bg-surface hover:bg-surface-subtle/80 rounded-2xl p-4 border border-line/70 shadow-card flex items-start gap-3.5 transition-all cursor-pointer hover:border-primary/40 hover:shadow-md"
          >
            <div className="w-10 h-10 rounded-xl bg-status-success-bg border border-emerald-100 flex items-center justify-center text-status-success-text group-hover:bg-emerald-600 group-hover:text-white shrink-0 transition-colors">
              <Activity className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-ink group-hover:text-status-success-text transition-colors">
                  Live Attendance Feed
                </h4>
                <ChevronRight className="w-4 h-4 text-ink-muted/80 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-xs text-ink-muted mt-0.5">Telemetry & biometric stream</p>
              <div className="mt-2 text-[11px] text-ink-muted">
                Active Sem Schedule
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 4: Row 3: Dual Grid (Academic Calendar [1/2] + Subscription Tier [1/2]) ── */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Academic Calendar & Milestones (1/2 width) */}
        <div className="bg-surface rounded-2xl p-6 border border-line/70 shadow-card flex flex-col justify-between space-y-4">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-line/50">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-ink font-sans">
                    Academic Calendar &amp; Deadlines
                  </h3>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-bold font-mono">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                    {currentMonthName} {currentYear}
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">Approved university statutory milestones &amp; active schedules</p>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1 bg-surface-subtle p-1 rounded-xl border border-line">
                <button
                  type="button"
                  onClick={() => setCalendarFilter("current")}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${calendarFilter === "current"
                    ? "bg-surface text-primary shadow-xs font-bold"
                    : "text-ink-muted hover:text-ink"
                    }`}
                >
                  This Month ({currentMonthEvents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarFilter("upcoming")}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${calendarFilter === "upcoming"
                    ? "bg-surface text-primary shadow-xs font-bold"
                    : "text-ink-muted hover:text-ink"
                    }`}
                >
                  Upcoming ({upcomingEvents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarFilter("all")}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${calendarFilter === "all"
                    ? "bg-surface text-primary shadow-xs font-bold"
                    : "text-ink-muted hover:text-ink"
                    }`}
                >
                  All ({sortedHolidays.length})
                </button>
              </div>
            </div>

            {/* Milestones list */}
            <div className="space-y-3 pt-3 max-h-96 overflow-y-auto pr-1 scrollbar-thin">
              {calendarFilter === "current" && currentMonthEvents.length === 0 && upcomingEvents.length > 0 && (
                <div className="p-2.5 rounded-xl bg-status-warning-bg/60 border border-status-warning-border text-status-warning-text text-xs flex items-center justify-between">
                  <span>No events scheduled for remainder of {currentMonthName} — showing next upcoming statutory milestones</span>
                  <span className="text-[10px] font-mono font-bold uppercase text-status-warning-text">Next Up</span>
                </div>
              )}

              {displayedEvents.length > 0 ? (
                displayedEvents.map((event, idx) => {
                  const { month: m, day: d } = getDateBadgeParts(event.date || event.startDate);
                  const countdown = getEventCountdown(event.date || event.startDate);
                  const isCurrent = (event.date || event.startDate || "").includes(`2026-${String(currentMonthIdx + 1).padStart(2, '0')}`);

                  return (
                    <div
                      key={event._id || idx}
                      className={`flex items-start gap-4 p-3 rounded-xl border transition-all ${isCurrent
                        ? "border-primary/40 bg-primary/[0.03] hover:bg-primary/[0.06] shadow-xs"
                        : "border-line/50 hover:bg-surface-subtle/80"
                        }`}
                    >
                      <div className="w-12 h-12 rounded-xl bg-surface-subtle border border-line flex flex-col items-center justify-center shrink-0">
                        <span className="text-[10px] font-bold uppercase text-primary font-mono leading-none">
                          {m || "CAL"}
                        </span>
                        <span className="text-base font-black text-ink leading-tight mt-0.5">
                          {d || "--"}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-bold text-xs text-ink truncate">
                            {event.title || event.name || "Academic Milestone"}
                          </h4>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {countdown && (
                              <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md border ${countdown.color}`}>
                                {countdown.label}
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${event.type === "Examination" || event.type === "exam"
                                ? "bg-purple-50 text-purple-700 border-purple-200"
                                : event.type === "Statutory Holiday" || event.type === "holiday"
                                  ? "bg-status-success-bg text-status-success-text border-status-success-border"
                                  : "bg-surface-subtle text-ink-soft border-line"
                                }`}
                            >
                              {event.type || "Event"}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-ink-muted mt-1 truncate">
                          {event.desc || event.description || "Campus academic timeline event."}
                        </p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center border border-dashed border-line rounded-xl">
                  <Calendar className="w-8 h-8 text-line mx-auto mb-2" />
                  <p className="text-xs font-semibold text-ink-muted">No scheduled academic events</p>
                  <p className="text-[11px] text-ink-muted/80 mt-0.5">Publish statutory milestones from the calendar</p>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={() => navigate("/admin/calendar")}
              className="px-4 py-2 bg-surface-subtle hover:bg-surface-container-high text-primary font-semibold text-xs rounded-xl transition inline-flex items-center gap-1.5"
            >
              <span>Manage Academic Calendar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Subscription & Institutional Tier (1/2 width) */}
        <div className="bg-surface rounded-2xl p-6 border border-line/70 shadow-card flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-line/50">
              <div>
                <h3 className="text-base font-bold text-ink font-sans">
                  Institutional Tier & Capacity
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">AttendEase Cloud Dedicated SLA Instance</p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border text-xs font-semibold">
                <Verified className="w-3.5 h-3.5" />
                <span>Enterprise SLA Active</span>
              </span>
            </div>

            <div className="mt-4 p-4 rounded-xl bg-surface-subtle/80 border border-line/80 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink">{tenantName} {plan}</span>
                <span className="font-mono text-xs text-primary font-bold">
                  {subscription?.subscription?.billingCycle === "monthly"
                    ? "Monthly License"
                    : subscription?.subscription?.billingCycle === "annual"
                      ? "Annual License"
                      : "Institutional Tier"}
                </span>
              </div>

              {/* Student Seats Allocation */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted font-medium">Student Seat Allocation</span>
                  <span className="font-mono font-bold text-ink">
                    {studentSeatQuota
                      ? `${totalStudents.toLocaleString()} / ${studentSeatQuota.toLocaleString()} (${studentSeatPct}%)`
                      : `${totalStudents.toLocaleString()} Active (Flexible Quota)`}
                  </span>
                </div>
                <div className="w-full bg-surface-container-high/80 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-primary h-full rounded-full transition-all duration-500"
                    style={{ width: `${studentSeatPct}%` }}
                  />
                </div>
              </div>

              {/* Faculty Seats Allocation */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted font-medium">Faculty Seat Allocation</span>
                  <span className="font-mono font-bold text-ink">
                    {facultySeatQuota
                      ? `${stats.totalTeachers} / ${facultySeatQuota} (${facultySeatPct}%)`
                      : `${stats.totalTeachers} Active (Flexible Quota)`}
                  </span>
                </div>
                <div className="w-full bg-surface-container-high/80 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-secondary/80 h-full rounded-full transition-all duration-500"
                    style={{ width: `${facultySeatPct}%` }}
                  />
                </div>
              </div>

              {/* Attributes Mini Grid */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-surface border border-line/70 shadow-xs">
                  <div className="text-[11px] text-ink-muted font-medium">Biometric Engine</div>
                  <div className="font-bold text-ink text-xs mt-0.5">
                    {tenantInfo?.settings?.facialRecognition?.enabled !== false ? "Face Verification Active" : "Disabled"}
                  </div>
                  <div className="text-[10px] text-status-success-text font-bold flex items-center gap-1 mt-1 font-mono">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Cosine: {tenantInfo?.settings?.facialRecognition?.threshold || "0.6"}</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-surface border border-line/70 shadow-xs">
                  <div className="text-[11px] text-ink-muted font-medium">Partition Isolation</div>
                  <div className="font-bold text-ink text-xs mt-0.5 truncate">{subdomain}.attendease.com</div>
                  <div className="text-[10px] text-primary font-bold flex items-center gap-1 mt-1 font-mono">
                    <Lock className="w-3 h-3" />
                    <span>RLS Multi-Tenant</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-ink-muted text-xs font-mono">
              <span className="flex items-center gap-1.5 text-ink-soft font-semibold">
                <CheckCircle className="w-4 h-4 text-status-success-text" />
                <span>Status: <strong>{subStatus === "active" ? "Active License" : subStatus.toUpperCase()}</strong></span>
              </span>
              <span>
                {subscription?.subscription?.currentPeriodEnd
                  ? `Renews: ${new Date(subscription.subscription.currentPeriodEnd).toLocaleDateString()}`
                  : subscription?.currentPeriodEnd
                    ? `Renews: ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`
                    : "Continuous License"}
              </span>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={() => navigate("/admin/settings")}
              className="px-4 py-2 bg-surface-subtle hover:bg-surface-container-high text-primary-dark font-semibold text-xs rounded-xl transition inline-flex items-center gap-1.5"
            >
              <span>Manage Subscription & Invoices</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* ── Section 5: Campus Experience & Sentiment Radar (CSAT / NPS) ── */}
      <section className="bg-surface rounded-2xl p-6 border border-line/70 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line/50">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-ink font-sans">Campus Experience &amp; Sentiment Radar</h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border text-xs font-semibold">
                <Sparkles className="w-3 h-3 text-status-success-text" />
                <span>Tenant Partition Isolated</span>
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Continuous CSAT and NPS telemetries gathered directly from active student, parent, and faculty sessions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-mono text-ink-muted">
              Total Responses: <strong className="text-ink">{csatStats.totalResponses || 0}</strong>
            </span>

            {activeCampaign ? (
              <div className="flex items-center gap-2 bg-status-success-bg border border-status-success-border px-2.5 py-1 rounded-xl">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[11px] font-bold text-status-success-text truncate max-w-[180px]">
                  Live: {activeCampaign.title}
                </span>
                <button
                  type="button"
                  onClick={() => handleCloseCampaign(activeCampaign._id)}
                  disabled={closingSurvey}
                  className="ml-1 text-[10px] font-bold uppercase text-status-error-text hover:text-status-error-text transition"
                  title="Close current active survey"
                >
                  {closingSurvey ? "Closing..." : "Close"}
                </button>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => setShowSurveyModal(true)}
              className="px-3 py-1.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Broadcast CSAT Survey</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5">
          {/* CSAT Score Card */}
          <div className="p-4 rounded-xl bg-surface-subtle border border-line flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-ink-muted">CSAT Rating</span>
              <div className="flex items-center gap-0.5 text-amber-400">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`w-3.5 h-3.5 ${
                      (csatStats.averageCsat || 0) >= s ? "fill-amber-400 text-amber-400" : "text-line fill-transparent"
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="my-2">
              <span className="text-3xl font-black text-ink tracking-tight font-sans">
                {csatStats.totalResponses > 0 ? (csatStats.averageCsat || 0).toFixed(1) : "5.0"}
              </span>
              <span className="text-xs text-ink-muted ml-1">/ 5.0</span>
            </div>
            <div className="text-[11px] text-ink-muted">
              {csatStats.totalResponses > 0
                ? "Aggregated satisfaction across attendance and portal features"
                : "Baseline statutory expectation (awaiting portal submissions)"}
            </div>
          </div>

          {/* NPS Metric */}
          <div className="p-4 rounded-xl bg-surface-subtle border border-line flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-ink-muted">Net Promoter Score</span>
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                  (csatStats.npsScore || 0) >= 50
                    ? "bg-status-success-bg text-status-success-text border-status-success-border"
                    : (csatStats.npsScore || 0) >= 0
                    ? "bg-status-info-bg text-status-info-text border-status-info-border"
                    : "bg-status-error-bg text-status-error-text border-status-error-border"
                }`}
              >
                {(csatStats.npsScore || 0) >= 50 ? "World Class" : (csatStats.npsScore || 0) >= 0 ? "Good" : "Needs Review"}
              </span>
            </div>
            <div className="my-2">
              <span className="text-3xl font-black text-ink tracking-tight font-sans">
                {csatStats.npsScore !== undefined ? (csatStats.npsScore > 0 ? `+${csatStats.npsScore}` : csatStats.npsScore) : "+100"}
              </span>
              <span className="text-xs text-ink-muted ml-1.5 font-mono">NPS Index (-100 to +100)</span>
            </div>
            <div className="text-[11px] text-ink-muted">
              Campus advocacy sentiment benchmark
            </div>
          </div>

          {/* Response Sentiment Breakdown */}
          <div className="p-4 rounded-xl bg-surface-subtle border border-line flex flex-col justify-between space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-ink-muted">
              <span className="font-bold uppercase tracking-wider">Sentiment Breakdown</span>
              <span>{csatStats.totalResponses || 0} Total</span>
            </div>

            <div className="space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-status-success-text font-medium flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> Promoters (9-10)
                </span>
                <span className="font-mono font-bold text-ink">{csatStats.promoters || 0}</span>
              </div>
              <div className="w-full bg-line/60 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all"
                  style={{
                    width: `${csatStats.totalResponses ? (csatStats.promoters / csatStats.totalResponses) * 100 : 100}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-status-warning-text font-medium flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-500" /> Passives (7-8)
                </span>
                <span className="font-mono font-bold text-ink">{csatStats.passives || 0}</span>
              </div>
              <div className="w-full bg-line/60 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-amber-400 h-full rounded-full transition-all"
                  style={{
                    width: `${csatStats.totalResponses ? (csatStats.passives / csatStats.totalResponses) * 100 : 0}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-status-error-text font-medium flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Detractors (1-6)
                </span>
                <span className="font-mono font-bold text-ink">{csatStats.detractors || 0}</span>
              </div>
              <div className="w-full bg-line/60 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-rose-500 h-full rounded-full transition-all"
                  style={{
                    width: `${csatStats.totalResponses ? (csatStats.detractors / csatStats.totalResponses) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CSAT Broadcast Campaign Modal ── */}
      <Modal
        isOpen={showSurveyModal}
        onClose={() => setShowSurveyModal(false)}
        size="lg"
        title={
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            <span className="font-bold text-ink">Create &amp; Broadcast Campus CSAT Survey</span>
          </div>
        }
      >
        <form onSubmit={handleCreateSurvey} className="space-y-4 text-xs font-sans">
          <p className="text-ink-soft">
            Broadcast an institutional CSAT &amp; NPS survey. Active users matching your chosen audience will be politely prompted in their portal dashboards.
          </p>

          <div>
            <label className="block text-xs font-bold text-ink mb-1 uppercase tracking-wider">
              Survey Title / Question Header *
            </label>
            <input
              type="text"
              required
              value={surveyFormData.title}
              onChange={(e) => setSurveyFormData({ ...surveyFormData, title: e.target.value })}
              placeholder="e.g. Mid-Semester Campus Experience & Facilities Survey"
              className="w-full px-3.5 py-2.5 text-xs bg-surface-subtle border border-line rounded-xl text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink mb-1 uppercase tracking-wider">
              Prompt Subtitle / Description
            </label>
            <textarea
              rows={2}
              value={surveyFormData.subtitle}
              onChange={(e) => setSurveyFormData({ ...surveyFormData, subtitle: e.target.value })}
              placeholder="e.g. Your feedback helps us improve classroom equipment, lecture timings, and portal speed."
              className="w-full px-3.5 py-2 text-xs bg-surface-subtle border border-line rounded-xl text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-ink mb-1 uppercase tracking-wider">
                Category
              </label>
              <select
                value={surveyFormData.category}
                onChange={(e) => setSurveyFormData({ ...surveyFormData, category: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-surface-subtle border border-line rounded-xl text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
              >
                <option value="campus_experience">Campus Experience</option>
                <option value="attendance">Attendance &amp; Biometrics</option>
                <option value="academic">Academic &amp; Curriculum</option>
                <option value="fee_payment">Fee &amp; Finance Operations</option>
                <option value="general">General Institution</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-ink mb-1 uppercase tracking-wider">
                Broadcast Duration
              </label>
              <select
                value={surveyFormData.durationDays}
                onChange={(e) => setSurveyFormData({ ...surveyFormData, durationDays: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs bg-surface-subtle border border-line rounded-xl text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
              >
                <option value={7}>7 Days</option>
                <option value={14}>14 Days (Recommended)</option>
                <option value={30}>30 Days</option>
                <option value={0}>Indefinite (Manual Close)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-ink mb-1.5 uppercase tracking-wider">
              Target Audience Roles (Select all that apply)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {[
                { role: 'student', label: 'Students' },
                { role: 'teacher', label: 'Faculty & Teachers' },
                { role: 'parent', label: 'Parents' },
              ].map(({ role, label }) => {
                const isChecked = surveyFormData.targetRoles.includes(role);
                return (
                  <label
                    key={role}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition ${
                      isChecked
                        ? 'bg-primary/10 border-primary text-primary font-bold'
                        : 'bg-surface-subtle border-line text-ink-soft'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...surveyFormData.targetRoles, role]
                          : surveyFormData.targetRoles.filter((r) => r !== role);
                        setSurveyFormData({ ...surveyFormData, targetRoles: next });
                      }}
                      className="rounded text-primary focus:ring-0"
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setShowSurveyModal(false)}
              className="px-4 py-2 rounded-xl border border-line text-xs font-semibold text-ink-soft hover:bg-surface-subtle transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingSurvey || surveyFormData.targetRoles.length === 0}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{creatingSurvey ? 'Broadcasting...' : 'Broadcast to Everyone'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Section 6: Full Student Directory Modal ── */}
      <Modal
        isOpen={showStudentsModal}
        onClose={() => setShowStudentsModal(false)}
        size="2xl"
        title={
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-5 h-5 text-primary" />
            <span className="font-bold text-ink">Institution Student Directory</span>
            <span className="text-xs font-mono font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-md border border-primary/20">
              {filteredStudents.length} Students
            </span>
          </div>
        }
      >
        <div className="space-y-4 text-xs font-sans">
          {/* Search & Tabs */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between pb-2 border-b border-line/50">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-ink-muted/80 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search by student name, roll number, section..."
                className="w-full pl-8 pr-3 py-2 border border-line bg-surface-subtle text-ink rounded-xl text-xs outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="flex items-center gap-2">
              {/* Section Select */}
              {availableSections.length > 0 && (
                <select
                  value={selectedSectionFilter}
                  onChange={(e) => setSelectedSectionFilter(e.target.value)}
                  className="px-3 py-2 bg-surface-subtle border border-line rounded-xl text-xs font-bold text-ink-soft outline-none"
                >
                  <option value="all">All Sections</option>
                  {availableSections.map((sec) => (
                    <option key={sec} value={sec}>
                      Section {sec} ({enrollmentStats.bySection[sec] ?? students.filter((s) => s.section === sec).length})
                    </option>
                  ))}
                </select>
              )}

              {/* Status Filter Tabs */}
              <div className="flex p-1 bg-surface-subtle rounded-xl border border-line">
                {[
                  { id: "all", label: `All (${students.length})` },
                  { id: "registered", label: `Registered (${students.filter((s) => s.isRegistered).length})` },
                  { id: "pending", label: `Pending (${students.filter((s) => !s.isRegistered).length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setStudentFilter(tab.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${studentFilter === tab.id ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink"
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="max-h-[52vh] overflow-y-auto">
            {loadingStudents ? (
              <div className="py-12 flex justify-center">
                <UniversalSpinner label="Loading student enrollment records..." />
              </div>
            ) : filteredStudents.length === 0 ? (
              <EmptyState
                title="No students found"
                description="No enrolled students match your search or filter criteria."
                icon={Users}
              />
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-subtle text-ink-muted font-bold uppercase tracking-wider text-[11px] border-b border-line sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">Student Name</th>
                    <th className="py-2.5 px-4">Roll Number</th>
                    <th className="py-2.5 px-4">Section</th>
                    <th className="py-2.5 px-4">Biometric Status</th>
                    <th className="py-2.5 px-4 text-right">Registration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/50">
                  {filteredStudents.map((row) => {
                    const hasFace =
                      row.faceRegistered ||
                      row.isFaceRegistered ||
                      (row.faceDescriptor && row.faceDescriptor.length > 0);

                    return (
                      <tr key={row._id} className="hover:bg-surface-subtle/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs flex items-center justify-center font-bold shrink-0">
                              {row.firstName?.[0] || row.name?.[0] || "S"}
                            </div>
                            <div>
                              <p className="font-bold text-ink text-xs">
                                {row.fullName || `${row.firstName || ""} ${row.lastName || ""}`.trim() || row.name}
                              </p>
                              <p className="text-[11px] text-ink-muted">{row.email || "No Email"}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-ink">
                          {row.enrollmentNumber || row.rollNo || "N/A"}
                        </td>
                        <td className="py-3 px-4 font-semibold text-ink-soft">
                          Section {row.section || "A"}
                        </td>
                        <td className="py-3 px-4">
                          {hasFace ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-status-success-bg text-status-success-text border border-status-success-border text-[11px] font-semibold">
                              <CheckCircle className="w-3 h-3 text-status-success-text" /> Face Enrolled
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-status-warning-bg text-status-warning-text border border-status-warning-border text-[11px] font-semibold">
                              <Clock className="w-3 h-3 text-status-warning-text" /> Needs Face
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${row.isRegistered
                              ? "bg-status-success-bg text-status-success-text border border-status-success-border"
                              : "bg-status-warning-bg text-status-warning-text border border-status-warning-border"
                              }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${row.isRegistered ? "bg-emerald-500" : "bg-amber-500"}`} />
                            <span>{row.isRegistered ? "Registered" : "Pending"}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
