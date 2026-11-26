import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  UserCheck,
  ShieldAlert,
  Search,
  RefreshCw,
  Bell,
  CheckCircle,
  User,
  Clock,
  Check,
  X,
  Eye,
  Lock,
  Send,
  Mail,
  FileText,
} from "lucide-react";
import api from "../../utils/api";
import { useAuthStore } from "../../stores/authStore";
import { useToast } from "../../contexts/ToastContext";
import { usePermissions } from "../../contexts/PermissionsContext";
import DashboardHeader from "../common/ui/DashboardHeader";
import Card from "../common/ui/Card";
import Button from "../common/ui/Button";
import Badge from "../common/ui/Badge";
import Modal from "../common/ui/Modal";
import EmptyState from "../common/ui/EmptyState";
import Pagination from "../common/ui/Pagination";

const SectionMentorCohort = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast();
  const { can, role } = usePermissions();

  const currentUserId = useAuthStore((state) => state.userId) || (typeof localStorage !== "undefined" ? localStorage.getItem("userId") : null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const isMentorOfStudent = (mentor) => {
    if (!mentor) return false;
    const mentorId = mentor._id || mentor.id || mentor.teacherId?._id || mentor.teacherId;
    return Boolean(currentUserId && mentorId && String(mentorId) === String(currentUserId));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const canDispatchAlerts =
    role === "admin" ||
    role === "super_admin" ||
    can("alerts:create") ||
    can("alerts:manage") ||
    can("campus_access:manage");
  const canConfigurePolicy =
    role === "admin" ||
    role === "super_admin" ||
    can("campus_access:manage");

  const [isAssignedMentor, setIsAssignedMentor] = useState(true);
  const [, setMentorMessage] = useState("");

  const tabParam = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState(tabParam === "photos" ? "photos" : "truancy");

  // Sync tab with URL
  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  // ───────────────────────────────────────────────
  // TAB 1: TRUANCY & ABSENCE ANOMALY RADAR
  // ───────────────────────────────────────────────
  const [anomalies, setAnomalies] = useState([]);
  const [anomaliesLoading, setAnomaliesLoading] = useState(false);
  const [anomalyStatusFilter, setAnomalyStatusFilter] = useState("all"); // 'all' | 'unexcused' | 'excused'
  const [thresholdDays, setThresholdDays] = useState(3);
  const [autoMentorReminder, setAutoMentorReminder] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [alertingMentorId, setAlertingMentorId] = useState(null);
  const [bulkAlerting, setBulkAlerting] = useState(false);

  // POV Mentor Action States
  const [selectedStudentForGuardian, setSelectedStudentForGuardian] = useState(null);
  const [guardianNoticeMessage, setGuardianNoticeMessage] = useState("");
  const [notifyingGuardian, setNotifyingGuardian] = useState(false);

  const [selectedStudentForIntervention, setSelectedStudentForIntervention] = useState(null);
  const [interventionRemark, setInterventionRemark] = useState("");
  const [interventionStatus, setInterventionStatus] = useState("contacted_student");
  const [submittingIntervention, setSubmittingIntervention] = useState(false);

  // ───────────────────────────────────────────────
  // TAB 2: PHOTO ID VERIFICATION QUEUE
  // ───────────────────────────────────────────────
  const [photoQueue, setPhotoQueue] = useState([]);
  const [photoQueueLoading, setPhotoQueueLoading] = useState(false);
  const [photoStatusFilter, setPhotoStatusFilter] = useState("pending");
  const [photoSearch, setPhotoSearch] = useState("");
  const [photoPage, setPhotoPage] = useState(1);
  const [photoTotalPages, setPhotoTotalPages] = useState(1);
  const [photoTotalCount, setPhotoTotalCount] = useState(0);
  const [selectedStudentForReject, setSelectedStudentForReject] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [zoomedPhoto, setZoomedPhoto] = useState(null);

  // ───────────────────────────────────────────────
  // FETCH SETTINGS
  // ───────────────────────────────────────────────
  const fetchSettings = useCallback(async () => {
    try {
      const res = await api.get("/campus-access/settings", { skipUpgradeModal: true });
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        if (typeof d.consecutiveAbsenceThreshold === "number") setThresholdDays(d.consecutiveAbsenceThreshold);
        if (typeof d.autoMentorReminder === "boolean") setAutoMentorReminder(d.autoMentorReminder);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  // ───────────────────────────────────────────────
  // FETCH ABSENCE ANOMALIES
  // ───────────────────────────────────────────────
  const fetchAnomalies = useCallback(async () => {
    setAnomaliesLoading(true);
    try {
      const params = {};
      if (anomalyStatusFilter !== "all") params.status = anomalyStatusFilter;

      const res = await api.get("/campus-access/absence-anomalies", { params, skipUpgradeModal: true });
      if (res.data?.success) {
        setAnomalies(res.data.data || []);
        if (res.data.thresholdDays) setThresholdDays(res.data.thresholdDays);
        if (typeof res.data.isAssignedMentor === "boolean") {
          setIsAssignedMentor(res.data.isAssignedMentor);
          if (res.data.message) setMentorMessage(res.data.message);
        }
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to load truancy anomalies.");
    } finally {
      setAnomaliesLoading(false);
    }
  }, [anomalyStatusFilter, toastError]);

  useEffect(() => {
    if (activeTab === "truancy") {
      fetchAnomalies();
    }
  }, [activeTab, fetchAnomalies]);

  // ───────────────────────────────────────────────
  // FETCH PHOTO APPROVAL QUEUE
  // ───────────────────────────────────────────────
  const fetchPhotoQueue = useCallback(async () => {
    setPhotoQueueLoading(true);
    try {
      const params = {
        status: photoStatusFilter,
        page: photoPage,
        limit: 12,
      };
      if (photoSearch.trim()) params.search = photoSearch.trim();

      const res = await api.get("/campus-access/photo-approvals", { params, skipUpgradeModal: true });
      if (res.data?.success) {
        setPhotoQueue(res.data.data || []);
        setPhotoTotalPages(res.data.totalPages || 1);
        setPhotoTotalCount(res.data.total || 0);
        if (typeof res.data.isAssignedMentor === "boolean") {
          setIsAssignedMentor(res.data.isAssignedMentor);
          if (res.data.message) setMentorMessage(res.data.message);
        }
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to load photo approvals.");
    } finally {
      setPhotoQueueLoading(false);
    }
  }, [photoStatusFilter, photoPage, photoSearch, toastError]);

  useEffect(() => {
    if (activeTab === "photos") {
      fetchPhotoQueue();
    }
  }, [activeTab, fetchPhotoQueue]);

  // ───────────────────────────────────────────────
  // ACTIONS: TRUANCY & MENTOR ALERTS
  // ───────────────────────────────────────────────
  const handleAlertSingleMentor = async (student) => {
    if (!student?._id) return;
    if (!canDispatchAlerts) {
      toastError("Missing required permission: 'alerts:create' or 'alerts:manage' is required to dispatch alerts.");
      return;
    }
    setAlertingMentorId(student._id);
    try {
      const res = await api.post("/campus-access/absence-anomalies/alert-mentor", {
        studentId: student._id,
      });
      if (res.data?.success) {
        toastSuccess(`Notification dispatched for ${student.name}.`);
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to send alert.");
    } finally {
      setAlertingMentorId(null);
    }
  };

  const handleNotifyAllGuardians = async () => {
    if (!myUnexcusedMentees.length) {
      toastInfo("No unexcused mentees found to notify.");
      return;
    }
    setBulkAlerting(true);
    try {
      const studentIds = myUnexcusedMentees.map((m) => m.student._id);
      const res = await api.post("/campus-access/absence-anomalies/notify-guardians-bulk", {
        studentIds,
      });
      if (res.data?.success) {
        toastSuccess(`Guardian notices dispatched for ${res.data.sentCount || studentIds.length} student(s)!`);
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to dispatch guardian notices.");
    } finally {
      setBulkAlerting(false);
    }
  };

  const handleAlertAllMentors = async () => {
    if (!otherUnexcusedMentees.length) {
      toastInfo("No unexcused students under other mentors found.");
      return;
    }
    if (!canDispatchAlerts) {
      toastError("Missing required permission: 'alerts:create' or 'alerts:manage' is required to dispatch alerts.");
      return;
    }
    setBulkAlerting(true);
    try {
      const studentIds = otherUnexcusedMentees.map((u) => u.student._id);
      const res = await api.post("/campus-access/absence-anomalies/alert-mentor", {
        studentIds,
      });
      if (res.data?.success) {
        toastSuccess(`Alerts dispatched to section mentors for ${res.data.alertsSent || studentIds.length} student(s)!`);
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to dispatch batch alerts.");
    } finally {
      setBulkAlerting(false);
    }
  };

  const handleOpenNotifyGuardian = (student) => {
    setSelectedStudentForGuardian(student);
    const guardianName = student.parentName || "Parent / Guardian";
    setGuardianNoticeMessage(
      `Dear ${guardianName}, your ward ${student.name} (${student.rollNo || student.section}) has missed 3+ consecutive days of campus entry without approved leave. Please contact the institution or verify their attendance.`
    );
  };

  const handleSendGuardianNotice = async (e) => {
    e?.preventDefault();
    if (!selectedStudentForGuardian?._id) return;
    setNotifyingGuardian(true);
    try {
      const res = await api.post("/campus-access/absence-anomalies/notify-guardian", {
        studentId: selectedStudentForGuardian._id,
        customMessage: guardianNoticeMessage,
      });
      if (res.data?.success) {
        toastSuccess(res.data.message || `Guardian notice dispatched for ${selectedStudentForGuardian.name}`);
        setSelectedStudentForGuardian(null);
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to dispatch guardian notice.");
    } finally {
      setNotifyingGuardian(false);
    }
  };

  const handleOpenLogIntervention = (student) => {
    setSelectedStudentForIntervention(student);
    setInterventionRemark("");
    setInterventionStatus("contacted_student");
  };

  const handleSaveIntervention = async (e) => {
    e?.preventDefault();
    if (!selectedStudentForIntervention?._id || !interventionRemark.trim()) return;
    setSubmittingIntervention(true);
    try {
      const res = await api.post("/campus-access/absence-anomalies/log-intervention", {
        studentId: selectedStudentForIntervention._id,
        remark: interventionRemark.trim(),
        status: interventionStatus,
      });
      if (res.data?.success) {
        toastSuccess(res.data.message || "Intervention remark logged.");
        setSelectedStudentForIntervention(null);
        setInterventionRemark("");
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to log intervention remark.");
    } finally {
      setSubmittingIntervention(false);
    }
  };

  const handleUpdateSettings = async (updates) => {
    if (!canConfigurePolicy) {
      toastError("Missing required permission: 'campus_access:manage' is required to modify policy settings.");
      return;
    }
    setSavingSettings(true);
    try {
      const res = await api.put("/campus-access/settings", updates);
      if (res.data?.success) {
        toastSuccess("Mentorship truancy preferences updated.");
        if (typeof updates.autoMentorReminder === "boolean") setAutoMentorReminder(updates.autoMentorReminder);
        if (typeof updates.consecutiveAbsenceThreshold === "number") setThresholdDays(updates.consecutiveAbsenceThreshold);
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to update settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  // ───────────────────────────────────────────────
  // ACTIONS: PHOTO APPROVALS
  // ───────────────────────────────────────────────
  const handleApprovePhoto = async (studentId, studentName) => {
    try {
      const res = await api.put(`/campus-access/photo-approvals/${studentId}`, {
        action: "approve",
      });
      if (res.data?.success) {
        toastSuccess(`Photo approved for ${studentName}. Gate pass activated.`);
        fetchPhotoQueue();
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to approve photo.");
    }
  };

  const handleRejectPhotoSubmit = async (e) => {
    e.preventDefault();
    if (!selectedStudentForReject?._id) return;
    setSubmittingReview(true);
    try {
      const res = await api.put(`/campus-access/photo-approvals/${selectedStudentForReject._id}`, {
        action: "reject",
        rejectionReason: rejectionReason.trim() || "Institutional passport portrait guideline violation",
      });
      if (res.data?.success) {
        toastSuccess(`Photo rejected for ${selectedStudentForReject.name}. Student notified.`);
        setSelectedStudentForReject(null);
        setRejectionReason("");
        fetchPhotoQueue();
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to reject photo.");
    } finally {
      setSubmittingReview(false);
    }
  };

  // ───────────────────────────────────────────────
  // COMPUTED STATS
  // ───────────────────────────────────────────────
  const anomalyStats = useMemo(() => {
    const total = anomalies.length;
    const unexcused = anomalies.filter((a) => !a.hasApprovedLeave).length;
    const excused = anomalies.filter((a) => a.hasApprovedLeave).length;
    return { total, unexcused, excused };
  }, [anomalies]);

  const unexcusedAnomalies = useMemo(() => {
    return anomalies.filter((a) => !a.hasApprovedLeave);
  }, [anomalies]);

  const { myUnexcusedMentees, otherUnexcusedMentees } = useMemo(() => {
    const myMentees = [];
    const otherMentees = [];
    for (const a of unexcusedAnomalies) {
      if (isMentorOfStudent(a.assignedMentor)) {
        myMentees.push(a);
      } else {
        otherMentees.push(a);
      }
    }
    return { myUnexcusedMentees: myMentees, otherUnexcusedMentees: otherMentees };
  }, [unexcusedAnomalies, isMentorOfStudent]);

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Header */}
      <DashboardHeader
        title="Section Mentorship & Truancy Console"
        description="Monitor student cohort fidelity, investigate 3-day campus absence risks against approved leave requests, and verify institutional photo IDs."
      />

      {/* Navigation Tabs */}
      <div className="flex border-b border-line gap-2 overflow-x-auto">
        <button
          onClick={() => handleTabChange("truancy")}
          className={`flex items-center gap-2 py-3 px-4 font-semibold text-xs border-b-2 transition-colors whitespace-nowrap ${
            activeTab === "truancy"
              ? "border-primary text-primary"
              : "border-transparent text-ink-faint hover:text-ink"
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          Cohort Truancy & Absence Radar
          {anomalyStats.unexcused > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500/10 text-rose-600 font-bold">
              {anomalyStats.unexcused} Risk
            </span>
          )}
        </button>

        <button
          onClick={() => handleTabChange("photos")}
          className={`flex items-center gap-2 py-3 px-4 font-semibold text-xs border-b-2 transition-colors whitespace-nowrap ${
            activeTab === "photos"
              ? "border-primary text-primary"
              : "border-transparent text-ink-faint hover:text-ink"
          }`}
        >
          <UserCheck className="w-4 h-4" />
          Photo ID Verification Queue
          {photoTotalCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/10 text-amber-600 font-bold">
              {photoTotalCount}
            </span>
          )}
        </button>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* TAB 1: TRUANCY & ABSENCE RADAR                                */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeTab === "truancy" && (
        !isAssignedMentor ? (
          <Card className="p-8 text-center border border-line bg-surface rounded-2xl max-w-xl mx-auto space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <UserCheck className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-ink">Currently you are assigned under no section</h3>
            <p className="text-xs text-ink-muted leading-relaxed">
              There is nothing to perform. You will be able to monitor truancy anomalies and verify photo gate passes once campus administration assigns you as a section mentor.
            </p>
          </Card>
        ) : (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-4 border border-line bg-surface space-y-1">
              <span className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                Cohort Students Absent
              </span>
              <p className="text-2xl font-bold text-ink">{anomalyStats.total}</p>
              <p className="text-[11px] text-ink-faint">
                Zero gate entries in past {thresholdDays} campus days
              </p>
            </Card>

            <Card className="p-4 border-2 border-rose-500/30 bg-rose-500/5 space-y-1">
              <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider block flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                Unexcused Truancy Risks
              </span>
              <p className="text-2xl font-bold text-rose-600">{anomalyStats.unexcused}</p>
              <p className="text-[11px] text-rose-600/80">No approved leave request on record</p>
            </Card>

            <Card className="p-4 border border-line bg-surface space-y-1">
              <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider block flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" />
                Excused Absences
              </span>
              <p className="text-2xl font-bold text-emerald-600">{anomalyStats.excused}</p>
              <p className="text-[11px] text-ink-faint">Covered by approved leave application</p>
            </Card>
          </div>

          {/* Mentorship Policy Banner */}
          <Card className="p-4 border border-primary/20 bg-primary/5 rounded-2xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10 text-primary shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-ink uppercase tracking-wider">
                  Automated Truancy Escalation Policy
                </h4>
                <p className="text-xs text-ink-soft mt-0.5 max-w-xl">
                  When a student misses campus entry for <strong>{thresholdDays} consecutive days</strong> without an approved leave,
                  the system automatically alerts their section mentor.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-soft font-semibold">Absence Threshold:</span>
                <select
                  value={thresholdDays}
                  onChange={(e) => handleUpdateSettings({ consecutiveAbsenceThreshold: Number(e.target.value) })}
                  disabled={savingSettings || !canConfigurePolicy}
                  title={!canConfigurePolicy ? "Only administrators or users with campus_access:manage can configure policy thresholds" : undefined}
                  className="px-2.5 py-1 text-xs bg-surface border border-line rounded-lg font-bold text-ink disabled:opacity-60"
                >
                  <option value={2}>2 Days</option>
                  <option value={3}>3 Days (Recommended)</option>
                  <option value={4}>4 Days</option>
                  <option value={5}>5 Days</option>
                </select>
              </div>

              <label className={`flex items-center gap-2 ${!canConfigurePolicy ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}>
                <input
                  type="checkbox"
                  checked={autoMentorReminder}
                  onChange={(e) => handleUpdateSettings({ autoMentorReminder: e.target.checked })}
                  disabled={savingSettings || !canConfigurePolicy}
                  className="w-4 h-4 rounded text-primary focus:ring-primary/20"
                />
                <span className="text-xs font-bold text-ink">Auto-Dispatch Alert to Mentor</span>
              </label>
            </div>
          </Card>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-ink-faint uppercase tracking-wider">Filter:</span>
              <div className="flex rounded-xl border border-line p-0.5 bg-surface text-xs font-semibold">
                <button
                  onClick={() => setAnomalyStatusFilter("all")}
                  className={`px-3 py-1 rounded-lg transition-colors ${
                    anomalyStatusFilter === "all" ? "bg-primary text-white" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  All ({anomalyStats.total})
                </button>
                <button
                  onClick={() => setAnomalyStatusFilter("unexcused")}
                  className={`px-3 py-1 rounded-lg transition-colors ${
                    anomalyStatusFilter === "unexcused" ? "bg-rose-600 text-white" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  Unexcused ({anomalyStats.unexcused})
                </button>
                <button
                  onClick={() => setAnomalyStatusFilter("excused")}
                  className={`px-3 py-1 rounded-lg transition-colors ${
                    anomalyStatusFilter === "excused" ? "bg-emerald-600 text-white" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  Excused ({anomalyStats.excused})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {myUnexcusedMentees.length > 0 && (
                <Button
                  size="sm"
                  onClick={handleNotifyAllGuardians}
                  disabled={bulkAlerting}
                  leftIcon={Send}
                  className="bg-rose-600 hover:bg-rose-700 text-white shadow-sm disabled:opacity-50"
                  title="Notify parents/guardians of all your unexcused mentees"
                >
                  {bulkAlerting ? "Dispatching..." : `Notify Guardians (${myUnexcusedMentees.length})`}
                </Button>
              )}

              {otherUnexcusedMentees.length > 0 && canDispatchAlerts && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleAlertAllMentors}
                  disabled={bulkAlerting}
                  leftIcon={Bell}
                  className="border-amber-500/30 text-amber-600 hover:bg-amber-500/10 shadow-sm disabled:opacity-50"
                  title="Alert section mentors for unexcused students in other cohorts"
                >
                  {bulkAlerting ? "Dispatching..." : `Alert Section Mentors (${otherUnexcusedMentees.length})`}
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={fetchAnomalies}
                disabled={anomaliesLoading}
                leftIcon={RefreshCw}
                className={anomaliesLoading ? "animate-spin" : ""}
              >
                Scan Now
              </Button>
            </div>
          </div>

          {/* Table */}
          <Card className="border border-line overflow-hidden bg-surface shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-muted text-ink-faint font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Academic Cohort</th>
                    <th className="py-3 px-4">Consecutive Absence</th>
                    <th className="py-3 px-4">Leave Status & Verification</th>
                    <th className="py-3 px-4">Assigned Section Mentor</th>
                    <th className="py-3 px-4 text-right">Escalation & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {anomaliesLoading ? (
                    <tr>
                      <td colSpan="6" className="py-12 text-center text-ink-faint">
                        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto mb-2" />
                        Evaluating campus absence records against approved leave requests...
                      </td>
                    </tr>
                  ) : anomalies.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="py-12">
                        <EmptyState
                          title="No truancy risks in your assigned cohort"
                          description={`All students have either recorded campus presence within the past ${thresholdDays} days or carry active approved leave.`}
                        />
                      </td>
                    </tr>
                  ) : (
                    anomalies.map((item) => {
                      const { student, hasApprovedLeave, leaveDetails, assignedMentor, consecutiveDaysAbsent } = item;
                      return (
                        <tr key={student._id} className="hover:bg-surface-hover transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div
                                onClick={() => student.avatar && setZoomedPhoto(student.avatar)}
                                className="w-9 h-9 rounded-xl bg-background border border-line flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden cursor-pointer"
                              >
                                {student.avatar ? (
                                  <img src={student.avatar} alt="Student" className="w-full h-full object-cover" />
                                ) : (
                                  student.name?.charAt(0) || "S"
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-ink truncate">{student.name}</p>
                                <p className="text-[11px] font-mono text-ink-faint">{student.rollNo}</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4 text-ink-soft">
                            <span className="font-semibold text-ink">{student.course}</span>
                            <div className="text-[10px] text-ink-faint">
                              {student.branch || "Core"} • Section {student.section || "A"} (Sem {student.semester || 1})
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
                              <Clock className="w-3.5 h-3.5" />
                              {consecutiveDaysAbsent}+ Days Absent
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            {hasApprovedLeave ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                  <Check className="w-3 h-3" />
                                  Excused: Approved Leave
                                </span>
                                <p className="text-[10px] text-ink-faint">
                                  {leaveDetails?.leaveType || "Leave"} • {leaveDetails?.reason || "Accepted"}
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 dark:text-rose-400 bg-rose-500/15 px-2 py-0.5 rounded-full border border-rose-500/30">
                                  <X className="w-3 h-3" />
                                  Unexcused Truancy
                                </span>
                                <p className="text-[10px] text-rose-600">No approved leave on record</p>
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            {assignedMentor ? (
                              <div>
                                <p className="font-semibold text-ink flex items-center gap-1">
                                  <User className="w-3 h-3 text-primary" />
                                  {assignedMentor.name}
                                </p>
                                <p className="text-[10px] text-ink-faint truncate max-w-[150px]">
                                  {assignedMentor.email || "Section Mentor"}
                                </p>
                              </div>
                            ) : (
                              <span className="inline-block text-[10px] font-bold text-amber-600 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                                Unassigned
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {isMentorOfStudent(assignedMentor) ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenNotifyGuardian(student)}
                                  leftIcon={Send}
                                  className="border-rose-500/30 text-rose-600 hover:bg-rose-500/10 text-xs py-1 px-2.5 cursor-pointer"
                                  title="Dispatch absence escalation to parent/guardian"
                                >
                                  Notify Guardian
                                </Button>

                                <a
                                  href={`mailto:${student.email}?subject=Attendance%20Inquiry%20-%20Consecutive%20Absence&body=Dear%20${encodeURIComponent(student.name)},%0A%0AOur%20records%20indicate%20you%20have%20missed%203%20or%20more%20consecutive%20days%20of%20campus%20entry%20without%20an%20approved%20leave.%20Please%20contact%20your%20section%20mentor.`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-line bg-surface hover:bg-surface-muted text-ink transition-colors cursor-pointer"
                                  title="Direct email notice to student"
                                >
                                  <Mail className="w-3.5 h-3.5 text-primary" />
                                  <span>Contact</span>
                                </a>

                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleOpenLogIntervention(student)}
                                  leftIcon={FileText}
                                  className="text-xs text-ink-muted hover:text-ink py-1 px-2 cursor-pointer"
                                  title="Record mentor intervention remark"
                                >
                                  Remark
                                </Button>
                              </div>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleAlertSingleMentor(student)}
                                disabled={alertingMentorId === student._id || !assignedMentor || !canDispatchAlerts}
                                leftIcon={canDispatchAlerts ? Bell : Lock}
                                title={!canDispatchAlerts ? "Missing required permission: 'alerts:create' or 'alerts:manage' is required to dispatch alerts" : undefined}
                                className={!hasApprovedLeave ? "border-rose-500/30 text-rose-600 hover:bg-rose-500/10 disabled:opacity-50" : "disabled:opacity-50"}
                              >
                                {alertingMentorId === student._id ? "Alerting..." : "Alert Mentor"}
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        )
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* TAB 2: PHOTO ID QUEUE                                         */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeTab === "photos" && (
        !isAssignedMentor ? (
          <Card className="p-8 text-center border border-line bg-surface rounded-2xl max-w-xl mx-auto space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <UserCheck className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-ink">Currently you are assigned under no section</h3>
            <p className="text-xs text-ink-muted leading-relaxed">
              There is nothing to perform. You will be able to monitor truancy anomalies and verify photo gate passes once campus administration assigns you as a section mentor.
            </p>
          </Card>
        ) : (
        <div className="space-y-5 animate-in fade-in duration-200">
          <Card className="p-4 border border-line bg-surface rounded-2xl flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-ink uppercase tracking-wider">
                Section Cohort Photo ID Verification Desk
              </h4>
              <p className="text-xs text-ink-soft mt-0.5 max-w-3xl">
                Review and approve student portrait uploads for your mentored section. Once approved, the student's
                turnstile pass activates immediately and displays this verified portrait to security personnel at campus gates.
              </p>
            </div>
          </Card>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-xl border border-line p-0.5 bg-surface text-xs font-semibold">
                <button
                  onClick={() => {
                    setPhotoStatusFilter("pending");
                    setPhotoPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    photoStatusFilter === "pending" ? "bg-amber-600 text-white" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  Pending Review
                </button>
                <button
                  onClick={() => {
                    setPhotoStatusFilter("verified");
                    setPhotoPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    photoStatusFilter === "verified" ? "bg-emerald-600 text-white" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  Verified
                </button>
                <button
                  onClick={() => {
                    setPhotoStatusFilter("rejected");
                    setPhotoPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    photoStatusFilter === "rejected" ? "bg-rose-600 text-white" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  Rejected
                </button>
                <button
                  onClick={() => {
                    setPhotoStatusFilter("all");
                    setPhotoPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    photoStatusFilter === "all" ? "bg-primary text-white" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  All ({photoTotalCount})
                </button>
              </div>

              <div className="relative min-w-[220px]">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                <input
                  type="text"
                  placeholder="Search student or roll number..."
                  value={photoSearch}
                  onChange={(e) => setPhotoSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-background border border-line rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchPhotoQueue}
              disabled={photoQueueLoading}
              leftIcon={RefreshCw}
              className={photoQueueLoading ? "animate-spin" : ""}
            >
              Refresh Queue
            </Button>
          </div>

          {/* Cards Grid */}
          {photoQueueLoading ? (
            <div className="py-16 text-center text-ink-faint">
              <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto mb-2" />
              Loading student photo approvals...
            </div>
          ) : photoQueue.length === 0 ? (
            <Card className="p-12 text-center border border-line bg-surface">
              <EmptyState
                title="Photo verification queue is clear"
                description={`No student photo records found under '${photoStatusFilter}' filter.`}
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {photoQueue.map((student) => {
                const isPending = student.avatarStatus === "pending";
                const isVerified = student.avatarStatus === "verified";
                const isRejected = student.avatarStatus === "rejected";

                return (
                  <Card
                    key={student._id}
                    className="border border-line bg-surface overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
                  >
                    <div>
                      <div className="relative aspect-[4/3] bg-background border-b border-line overflow-hidden group">
                        {student.avatar ? (
                          <img
                            src={student.avatar}
                            alt={student.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-ink-faint">
                            <User className="w-12 h-12 stroke-[1.2]" />
                            <span className="text-[11px] mt-1">No Photo Uploaded</span>
                          </div>
                        )}

                        <div className="absolute top-2 right-2">
                          {isPending && (
                            <Badge variant="warning" className="shadow-sm font-bold text-[10px]">
                              Pending Review
                            </Badge>
                          )}
                          {isVerified && (
                            <Badge variant="success" className="shadow-sm font-bold text-[10px]">
                              Verified ✓
                            </Badge>
                          )}
                          {isRejected && (
                            <Badge variant="danger" className="shadow-sm font-bold text-[10px]">
                              Rejected ✗
                            </Badge>
                          )}
                        </div>

                        {student.avatar && (
                          <button
                            onClick={() => setZoomedPhoto(student.avatar)}
                            className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/80"
                            title="Zoom High-Res Portrait"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="p-4 space-y-2">
                        <div>
                          <h4 className="text-sm font-bold text-ink truncate">{student.name}</h4>
                          <p className="text-xs font-mono font-semibold text-primary">{student.rollNo}</p>
                          <p className="text-[11px] text-ink-soft truncate mt-0.5">
                            {student.course} • Section {student.section || "A"} (Sem {student.semester || 1})
                          </p>
                        </div>

                        {isRejected && student.avatarRejectionReason && (
                          <div className="p-2 bg-rose-500/10 rounded-lg border border-rose-500/20 text-[10px] text-rose-700 dark:text-rose-400">
                            <strong>Reason:</strong> {student.avatarRejectionReason}
                          </div>
                        )}

                        {isVerified && student.avatarVerifiedBy && (
                          <div className="text-[10px] text-ink-faint">
                            Verified by: <span className="font-semibold text-ink">{student.avatarVerifiedBy.name || "Mentor"}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-surface-muted border-t border-line flex items-center gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleApprovePhoto(student._id, student.name)}
                        disabled={isVerified}
                        leftIcon={Check}
                        className="flex-1 justify-center bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                      >
                        {isVerified ? "Approved" : "Approve"}
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedStudentForReject(student);
                          setRejectionReason("");
                        }}
                        disabled={isRejected}
                        leftIcon={X}
                        className="flex-1 justify-center border-rose-500/30 text-rose-600 hover:bg-rose-500/10 text-xs"
                      >
                        Reject
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {photoTotalPages > 1 && (
            <div className="p-4 border-t border-line flex justify-between items-center">
              <span className="text-xs text-ink-faint">
                Showing page {photoPage} of {photoTotalPages} ({photoTotalCount} students)
              </span>
              <Pagination
                currentPage={photoPage}
                totalPages={photoTotalPages}
                onPageChange={setPhotoPage}
              />
            </div>
          )}
        </div>
        )
      )}

      {/* Reject Modal */}
      {selectedStudentForReject && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedStudentForReject(null)}
          title="Reject Student Photo ID"
        >
          <form onSubmit={handleRejectPhotoSubmit} className="space-y-4">
            <p className="text-xs text-ink-soft">
              Specify reason why the portrait for <strong>{selectedStudentForReject.name}</strong> ({selectedStudentForReject.rollNo}) is rejected.
              The student will receive an in-app alert with direct navigation to re-upload.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink">Rejection Reason</label>
              <textarea
                rows={3}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Photo is blurry / Sunglasses or cap worn / Not a front-facing formal portrait."
                className="w-full px-3 py-2 text-xs bg-background border border-line rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-rose-500/20"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setSelectedStudentForReject(null)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                type="submit"
                disabled={submittingReview}
                className="bg-rose-600 hover:bg-rose-700 text-white"
              >
                {submittingReview ? "Submitting..." : "Confirm Rejection"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Zoom Modal */}
      {zoomedPhoto && (
        <Modal
          isOpen={true}
          onClose={() => setZoomedPhoto(null)}
          title="Institutional Passport Photo Inspection"
        >
          <div className="flex flex-col items-center justify-center p-2 space-y-4">
            <div className="max-w-md max-h-[70vh] rounded-2xl overflow-hidden border-2 border-line shadow-2xl bg-black">
              <img
                src={zoomedPhoto}
                alt="Enlarged Portrait"
                className="w-full h-full object-contain"
              />
            </div>
            <p className="text-xs text-ink-faint text-center">
              Verify portrait clarity and compliance with institutional photo ID guidelines.
            </p>
          </div>
        </Modal>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL: NOTIFY GUARDIAN                                        */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        isOpen={Boolean(selectedStudentForGuardian)}
        onClose={() => setSelectedStudentForGuardian(null)}
        title="Dispatch Absence Notice to Guardian"
        size="md"
      >
        {selectedStudentForGuardian && (
          <form onSubmit={handleSendGuardianNotice} className="space-y-4">
            <div className="p-3 bg-surface-muted rounded-xl border border-line text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-ink-soft">Student:</span>
                <span className="font-semibold text-ink">{selectedStudentForGuardian.name} ({selectedStudentForGuardian.rollNo || selectedStudentForGuardian.section})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-soft">Parent / Guardian:</span>
                <span className="font-semibold text-ink">{selectedStudentForGuardian.parentName || "Parent on Record"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-soft">Guardian Contact:</span>
                <span className="font-semibold text-ink">{selectedStudentForGuardian.parentPhone || selectedStudentForGuardian.parentEmail || "Email/SMS on File"}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink">Notice Message</label>
              <textarea
                rows={4}
                value={guardianNoticeMessage}
                onChange={(e) => setGuardianNoticeMessage(e.target.value)}
                className="w-full text-xs p-3 rounded-xl border border-line bg-surface text-ink outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedStudentForGuardian(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={notifyingGuardian || !guardianNoticeMessage.trim()}
                leftIcon={Send}
                className="bg-rose-600 hover:bg-rose-700 text-white"
              >
                {notifyingGuardian ? "Dispatching..." : "Send Guardian Notice"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL: LOG MENTOR INTERVENTION REMARK                         */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        isOpen={Boolean(selectedStudentForIntervention)}
        onClose={() => setSelectedStudentForIntervention(null)}
        title="Record Mentor Intervention"
        size="md"
      >
        {selectedStudentForIntervention && (
          <form onSubmit={handleSaveIntervention} className="space-y-4">
            <div className="p-3 bg-surface-muted rounded-xl border border-line text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-ink-soft">Student:</span>
                <span className="font-semibold text-ink">{selectedStudentForIntervention.name} ({selectedStudentForIntervention.rollNo || selectedStudentForIntervention.section})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-soft">Section & Semester:</span>
                <span className="font-semibold text-ink">Section {selectedStudentForIntervention.section} • Sem {selectedStudentForIntervention.semester || 1}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink">Intervention Stage / Status</label>
              <select
                value={interventionStatus}
                onChange={(e) => setInterventionStatus(e.target.value)}
                className="w-full text-xs px-3 py-2 rounded-xl border border-line bg-surface text-ink outline-none focus:ring-2 focus:ring-primary/20 font-semibold"
              >
                <option value="contacted_student">Spoke Directly with Student</option>
                <option value="guardian_briefed">Consulted with Parent / Guardian</option>
                <option value="medical_leave_pending">Medical Issue Verified (Certificate Pending)</option>
                <option value="resolved">Truancy Anomaly Resolved</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink">Mentor Remark / Case Notes *</label>
              <textarea
                rows={3}
                value={interventionRemark}
                onChange={(e) => setInterventionRemark(e.target.value)}
                placeholder="e.g. Student reported severe fever. Advised to submit medical certificate once recovered."
                className="w-full text-xs p-3 rounded-xl border border-line bg-surface text-ink outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedStudentForIntervention(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={submittingIntervention || !interventionRemark.trim()}
                leftIcon={Check}
              >
                {submittingIntervention ? "Saving..." : "Save Intervention"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default SectionMentorCohort;
