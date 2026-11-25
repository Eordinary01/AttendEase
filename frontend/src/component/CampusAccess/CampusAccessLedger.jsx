import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  UserCheck,
  ShieldAlert,
  Search,
  Filter,
  RefreshCw,
  Bell,
  CheckCircle,
  XCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Building,
  User,
  Calendar,
  ExternalLink,
  Info,
  Clock,
  Check,
  X,
  Eye,
} from "lucide-react";
import api from "../../utils/api";
import { useToast } from "../../contexts/ToastContext";
import DashboardHeader from "../common/ui/DashboardHeader";
import Card from "../common/ui/Card";
import Button from "../common/ui/Button";
import Badge from "../common/ui/Badge";
import Modal from "../common/ui/Modal";
import EmptyState from "../common/ui/EmptyState";
import Pagination from "../common/ui/Pagination";

const CampusAccessLedger = () => {
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast();

  const [activeTab, setActiveTab] = useState("ledger"); // 'ledger' | 'truancy' | 'photos'

  // ───────────────────────────────────────────────
  // TAB 1: LIVE GATE LEDGER STATE
  // ───────────────────────────────────────────────
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsPage, setLogsPage] = useState(1);
  const [logsTotalPages, setLogsTotalPages] = useState(1);
  const [logsTotalCount, setLogsTotalCount] = useState(0);
  const [directionFilter, setDirectionFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [gateFilter, setGateFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [allowedGates, setAllowedGates] = useState([]);

  // ───────────────────────────────────────────────
  // TAB 2: TRUANCY & ABSENCE ANOMALY STATE
  // ───────────────────────────────────────────────
  const [anomalies, setAnomalies] = useState([]);
  const [anomaliesLoading, setAnomaliesLoading] = useState(false);
  const [anomalyStatusFilter, setAnomalyStatusFilter] = useState("all"); // 'all' | 'unexcused' | 'excused'
  const [thresholdDays, setThresholdDays] = useState(3);
  const [autoMentorReminder, setAutoMentorReminder] = useState(false);
  const [trackFacultyGateAccess, setTrackFacultyGateAccess] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [alertingMentorId, setAlertingMentorId] = useState(null);
  const [bulkAlerting, setBulkAlerting] = useState(false);

  // ───────────────────────────────────────────────
  // TAB 3: PHOTO ID VERIFICATION QUEUE STATE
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
        if (Array.isArray(d.allowedGates)) setAllowedGates(d.allowedGates);
        if (typeof d.consecutiveAbsenceThreshold === "number") setThresholdDays(d.consecutiveAbsenceThreshold);
        if (typeof d.autoMentorReminder === "boolean") setAutoMentorReminder(d.autoMentorReminder);
        if (typeof d.trackFacultyGateAccess === "boolean") setTrackFacultyGateAccess(d.trackFacultyGateAccess);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  // ───────────────────────────────────────────────
  // FETCH AUDIT LOGS (TAB 1)
  // ───────────────────────────────────────────────
  const fetchLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const params = {
        page: logsPage,
        limit: 20,
      };
      if (directionFilter) params.direction = directionFilter;
      if (statusFilter) params.status = statusFilter;
      if (gateFilter) params.gateId = gateFilter;
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const res = await api.get("/campus-access/logs", { params, skipUpgradeModal: true });
      if (res.data?.success) {
        setLogs(res.data.data || []);
        setLogsTotalPages(res.data.totalPages || 1);
        setLogsTotalCount(res.data.total || 0);
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to load campus access logs.");
    } finally {
      setLogsLoading(false);
    }
  }, [logsPage, directionFilter, statusFilter, gateFilter, searchQuery, toastError]);

  useEffect(() => {
    if (activeTab === "ledger") {
      fetchLogs();
    }
  }, [activeTab, fetchLogs]);

  // ───────────────────────────────────────────────
  // FETCH ABSENCE ANOMALIES (TAB 2)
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
  // FETCH PHOTO APPROVAL QUEUE (TAB 3)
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
    setAlertingMentorId(student._id);
    try {
      const res = await api.post("/campus-access/absence-anomalies/alert-mentor", {
        studentId: student._id,
      });
      if (res.data?.success) {
        toastSuccess(`Mentor notification sent for ${student.name}.`);
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to send mentor alert.");
    } finally {
      setAlertingMentorId(null);
    }
  };

  const handleAlertAllUnexcused = async () => {
    const unexcused = anomalies.filter((a) => !a.hasApprovedLeave && a.assignedMentor);
    if (!unexcused.length) {
      toastInfo("No unexcused students with assigned mentors found.");
      return;
    }
    setBulkAlerting(true);
    try {
      const studentIds = unexcused.map((u) => u.student._id);
      const res = await api.post("/campus-access/absence-anomalies/alert-mentor", {
        studentIds,
      });
      if (res.data?.success) {
        toastSuccess(`Alerts dispatched to mentors for ${res.data.alertsSent || studentIds.length} students!`);
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to dispatch batch mentor alerts.");
    } finally {
      setBulkAlerting(false);
    }
  };

  const handleUpdateSettings = async (updates) => {
    setSavingSettings(true);
    try {
      const res = await api.put("/campus-access/settings", updates);
      if (res.data?.success) {
        toastSuccess("Campus access & truancy settings updated.");
        if (typeof updates.autoMentorReminder === "boolean") setAutoMentorReminder(updates.autoMentorReminder);
        if (typeof updates.trackFacultyGateAccess === "boolean") setTrackFacultyGateAccess(updates.trackFacultyGateAccess);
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
  // COMPUTED STATS FOR TAB 2
  // ───────────────────────────────────────────────
  const anomalyStats = useMemo(() => {
    const total = anomalies.length;
    const unexcused = anomalies.filter((a) => !a.hasApprovedLeave).length;
    const excused = anomalies.filter((a) => a.hasApprovedLeave).length;
    const mentors = new Set(
      anomalies.map((a) => a.assignedMentor?._id?.toString()).filter(Boolean)
    ).size;
    return { total, unexcused, excused, mentors };
  }, [anomalies]);

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Page Header */}
      <DashboardHeader
        title="Campus Turnstile & Access Ledger"
        description="Monitor live campus turnstile ingress/egress, investigate 3-day truancy anomalies with mentor escalations, and manage student photo ID verification."
      />

      {/* Navigation Tabs */}
      <div className="flex border-b border-line gap-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab("ledger")}
          className={`flex items-center gap-2 py-3 px-4 font-semibold text-xs border-b-2 transition-colors whitespace-nowrap ${
            activeTab === "ledger"
              ? "border-primary text-primary"
              : "border-transparent text-ink-faint hover:text-ink"
          }`}
        >
          <Activity className="w-4 h-4" />
          Live Gate Ledger
          {logsTotalCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-primary/10 text-primary font-bold">
              {logsTotalCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("truancy")}
          className={`flex items-center gap-2 py-3 px-4 font-semibold text-xs border-b-2 transition-colors whitespace-nowrap ${
            activeTab === "truancy"
              ? "border-primary text-primary"
              : "border-transparent text-ink-faint hover:text-ink"
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          Truancy & Absence Anomaly Engine
          {anomalyStats.unexcused > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500/10 text-rose-600 font-bold">
              {anomalyStats.unexcused} Risk
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("photos")}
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
      {/* TAB 1: LIVE GATE LEDGER CONTENT                               */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeTab === "ledger" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Filter Bar */}
          <Card className="p-4 border border-line bg-surface space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
                {/* Search */}
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    type="text"
                    placeholder="Search name, roll number, employee ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-background border border-line rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                {/* Direction Filter */}
                <select
                  value={directionFilter}
                  onChange={(e) => {
                    setDirectionFilter(e.target.value);
                    setLogsPage(1);
                  }}
                  className="px-3 py-1.5 text-xs bg-background border border-line rounded-xl text-ink font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">All Directions</option>
                  <option value="IN">Ingress (IN)</option>
                  <option value="OUT">Egress (OUT)</option>
                </select>

                {/* Gate Filter */}
                {allowedGates.length > 0 && (
                  <select
                    value={gateFilter}
                    onChange={(e) => {
                      setGateFilter(e.target.value);
                      setLogsPage(1);
                    }}
                    className="px-3 py-1.5 text-xs bg-background border border-line rounded-xl text-ink font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">All Gate Lanes</option>
                    {allowedGates.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                )}

                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setLogsPage(1);
                  }}
                  className="px-3 py-1.5 text-xs bg-background border border-line rounded-xl text-ink font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">All Scan Statuses</option>
                  <option value="granted">Granted</option>
                  <option value="anti_passback_override">Passback Override</option>
                  <option value="denied">Access Denied</option>
                </select>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={fetchLogs}
                disabled={logsLoading}
                leftIcon={RefreshCw}
                className={logsLoading ? "animate-spin" : ""}
              >
                Refresh
              </Button>
            </div>
          </Card>

          {/* Table */}
          <Card className="border border-line overflow-hidden bg-surface shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-muted text-ink-faint font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Person / Identity</th>
                    <th className="py-3 px-4">Academic Cohort</th>
                    <th className="py-3 px-4">Gate Lane</th>
                    <th className="py-3 px-4">Direction</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Outcome</th>
                    <th className="py-3 px-4">Verified By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {logsLoading ? (
                    <tr>
                      <td colSpan="8" className="py-12 text-center text-ink-faint">
                        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto mb-2" />
                        Loading campus access logs...
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="py-12">
                        <EmptyState
                          title="No access logs recorded"
                          description="No turnstile scans match your current filter parameters."
                        />
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => {
                      const user = log.studentId;
                      const isIn = log.direction === "IN";
                      return (
                        <tr key={log._id} className="hover:bg-surface-hover transition-colors">
                          <td className="py-3 px-4 font-mono text-[11px] text-ink-soft whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                            })}
                            <div className="text-[10px] text-ink-faint">
                              {new Date(log.timestamp).toLocaleDateString([], {
                                month: "short",
                                day: "numeric",
                              })}
                            </div>
                          </td>

                          {/* Identity */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div
                                onClick={() => user?.avatar && setZoomedPhoto(user.avatar)}
                                className={`w-9 h-9 rounded-xl bg-background border flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden cursor-pointer ${
                                  user?.avatarStatus === "verified"
                                    ? "border-emerald-500/50"
                                    : "border-line"
                                }`}
                              >
                                {user?.avatar ? (
                                  <img
                                    src={user.avatar}
                                    alt="User"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  user?.name?.charAt(0) || "U"
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-ink truncate">
                                  {user?.name || "Unknown Identity"}
                                </p>
                                <p className="text-[11px] font-mono text-ink-faint truncate">
                                  {user?.rollNo || user?.employeeId || "—"}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Cohort */}
                          <td className="py-3 px-4 text-ink-soft">
                            {user?.course ? (
                              <div>
                                <span className="font-semibold text-ink">{user.course}</span>
                                <div className="text-[10px] text-ink-faint">
                                  {user.branch || "Core"} • Sec {user.section || "A"} (Sem {user.semester || 1})
                                </div>
                              </div>
                            ) : (
                              <span className="text-ink-faint italic">{user?.role || "Staff"}</span>
                            )}
                          </td>

                          {/* Gate */}
                          <td className="py-3 px-4 text-ink font-medium whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <Building className="w-3.5 h-3.5 text-ink-faint shrink-0" />
                              <span className="truncate max-w-[160px]">{log.gateId}</span>
                            </div>
                          </td>

                          {/* Direction */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            {isIn ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                                <ArrowDownLeft className="w-3.5 h-3.5" />
                                IN
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                                <ArrowUpRight className="w-3.5 h-3.5" />
                                OUT
                              </span>
                            )}
                          </td>

                          {/* Method */}
                          <td className="py-3 px-4 text-ink-faint font-mono text-[11px] uppercase whitespace-nowrap">
                            {log.scanMethod?.replace("_", " ") || "dynamic qr"}
                          </td>

                          {/* Outcome */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            {log.status === "granted" ? (
                              <Badge variant="success" size="sm">
                                Granted
                              </Badge>
                            ) : log.status === "anti_passback_override" ? (
                              <Badge variant="warning" size="sm">
                                Passback Override
                              </Badge>
                            ) : (
                              <Badge variant="danger" size="sm">
                                Denied
                              </Badge>
                            )}
                            {log.notes && (
                              <p className="text-[10px] text-ink-faint mt-0.5 truncate max-w-[140px]">
                                {log.notes}
                              </p>
                            )}
                          </td>

                          {/* Verified By */}
                          <td className="py-3 px-4 text-ink-soft whitespace-nowrap text-[11px]">
                            {log.verifiedBy?.name || "Automated Terminal"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {logsTotalPages > 1 && (
              <div className="p-4 border-t border-line flex justify-between items-center">
                <span className="text-xs text-ink-faint">
                  Showing page {logsPage} of {logsTotalPages} ({logsTotalCount} total scans)
                </span>
                <Pagination
                  currentPage={logsPage}
                  totalPages={logsTotalPages}
                  onPageChange={setLogsPage}
                />
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* TAB 2: TRUANCY & ABSENCE ANOMALY ENGINE                       */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeTab === "truancy" && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* Top Stat Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4 border border-line bg-surface space-y-1">
              <span className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                Total Flagged Students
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
              <p className="text-[11px] text-rose-600/80">No approved leave request on file</p>
            </Card>

            <Card className="p-4 border border-line bg-surface space-y-1">
              <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider block flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" />
                Excused Absences
              </span>
              <p className="text-2xl font-bold text-emerald-600">{anomalyStats.excused}</p>
              <p className="text-[11px] text-ink-faint">Covered by approved leave request</p>
            </Card>

            <Card className="p-4 border border-line bg-surface space-y-1">
              <span className="text-[11px] font-bold text-primary uppercase tracking-wider block flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                Section Mentors Resolved
              </span>
              <p className="text-2xl font-bold text-primary">{anomalyStats.mentors}</p>
              <p className="text-[11px] text-ink-faint">Directly linked to affected sections</p>
            </Card>
          </div>

          {/* Truancy Policy & Auto-Alert Setting Banner */}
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
                  the system automatically resolves the section mentor and dispatches an escalation alert.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {/* Threshold Selector */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-soft font-semibold">Absence Threshold:</span>
                <select
                  value={thresholdDays}
                  onChange={(e) => handleUpdateSettings({ consecutiveAbsenceThreshold: Number(e.target.value) })}
                  disabled={savingSettings}
                  className="px-2.5 py-1 text-xs bg-surface border border-line rounded-lg font-bold text-ink"
                >
                  <option value={2}>2 Days</option>
                  <option value={3}>3 Days (Recommended)</option>
                  <option value={4}>4 Days</option>
                  <option value={5}>5 Days</option>
                </select>
              </div>

              {/* Auto Reminder Toggle */}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoMentorReminder}
                  onChange={(e) => handleUpdateSettings({ autoMentorReminder: e.target.checked })}
                  disabled={savingSettings}
                  className="w-4 h-4 rounded text-primary focus:ring-primary/20"
                >
                </input>
                <span className="text-xs font-bold text-ink">Auto-Dispatch Alert to Mentor</span>
              </label>

              {/* Optional Faculty Turnstile Toggle */}
              <label className="flex items-center gap-2 cursor-pointer border-l border-line pl-3">
                <input
                  type="checkbox"
                  checked={trackFacultyGateAccess}
                  onChange={(e) => handleUpdateSettings({ trackFacultyGateAccess: e.target.checked })}
                  disabled={savingSettings}
                  className="w-4 h-4 rounded text-primary focus:ring-primary/20"
                >
                </input>
                <span className="text-xs font-semibold text-ink">Track Faculty Ingress</span>
              </label>
            </div>
          </Card>

          {/* Anomaly Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-ink-faint uppercase tracking-wider">Status Filter:</span>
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

            <div className="flex items-center gap-2">
              {anomalyStats.unexcused > 0 && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleAlertAllUnexcused}
                  disabled={bulkAlerting}
                  leftIcon={Bell}
                  className="bg-rose-600 hover:bg-rose-700 text-white shadow-sm"
                >
                  {bulkAlerting ? "Dispatching Alerts..." : `Alert All Unexcused Mentors (${anomalyStats.unexcused})`}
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

          {/* Anomaly Table */}
          <Card className="border border-line overflow-hidden bg-surface shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-muted text-ink-faint font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Academic Cohort</th>
                    <th className="py-3 px-4">Consecutive Absence</th>
                    <th className="py-3 px-4">Leave Status & Validation</th>
                    <th className="py-3 px-4">Assigned Section Mentor</th>
                    <th className="py-3 px-4 text-right">Escalation Trigger</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {anomaliesLoading ? (
                    <tr>
                      <td colSpan="6" className="py-12 text-center text-ink-faint">
                        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto mb-2" />
                        Cross-checking gate logs with approved leave requests...
                      </td>
                    </tr>
                  ) : anomalies.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="py-12">
                        <EmptyState
                          title="No truancy anomalies detected"
                          description={`All enrolled students have either verified campus entry within the last ${thresholdDays} days or carry active approved leave.`}
                        />
                      </td>
                    </tr>
                  ) : (
                    anomalies.map((item) => {
                      const { student, hasApprovedLeave, leaveDetails, assignedMentor, consecutiveDaysAbsent } = item;
                      return (
                        <tr key={student._id} className="hover:bg-surface-hover transition-colors">
                          {/* Student */}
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

                          {/* Cohort */}
                          <td className="py-3 px-4 text-ink-soft">
                            <span className="font-semibold text-ink">{student.course}</span>
                            <div className="text-[10px] text-ink-faint">
                              {student.branch || "Core"} • Section {student.section || "A"} (Sem {student.semester || 1})
                            </div>
                          </td>

                          {/* Absence */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
                              <Clock className="w-3.5 h-3.5" />
                              {consecutiveDaysAbsent}+ Days Ingress Missed
                            </span>
                          </td>

                          {/* Leave Status */}
                          <td className="py-3 px-4">
                            {hasApprovedLeave ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                  <Check className="w-3 h-3" />
                                  Excused: Approved Leave
                                </span>
                                <p className="text-[10px] text-ink-faint">
                                  {leaveDetails?.leaveType || "Leave"} • {leaveDetails?.reason || "Accepted by faculty"}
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

                          {/* Mentor */}
                          <td className="py-3 px-4">
                            {assignedMentor ? (
                              <div>
                                <p className="font-semibold text-ink flex items-center gap-1">
                                  <User className="w-3 h-3 text-primary" />
                                  {assignedMentor.name}
                                </p>
                                <p className="text-[10px] text-ink-faint truncate max-w-[150px]">
                                  {assignedMentor.email || assignedMentor.department || "Section Mentor"}
                                </p>
                              </div>
                            ) : (
                              <span className="inline-block text-[10px] font-bold text-amber-600 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                                No Mentor Assigned
                              </span>
                            )}
                          </td>

                          {/* Action Button */}
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleAlertSingleMentor(student)}
                              disabled={alertingMentorId === student._id || !assignedMentor}
                              leftIcon={Bell}
                              className={!hasApprovedLeave ? "border-rose-500/30 text-rose-600 hover:bg-rose-500/10" : ""}
                            >
                              {alertingMentorId === student._id ? "Alerting..." : "Alert Mentor"}
                            </Button>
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
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* TAB 3: PHOTO ID VERIFICATION QUEUE CONTENT                    */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeTab === "photos" && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* Information Notice */}
          <Card className="p-4 border border-line bg-surface rounded-2xl flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-ink uppercase tracking-wider">
                Mandatory Institutional Portrait Verification
              </h4>
              <p className="text-xs text-ink-soft mt-0.5 max-w-3xl">
                Raw face biometric data is strictly never stored on disk. Student avatars act as the official photo ID billboard
                displayed at turnstiles. Passes are blocked with <code className="text-rose-600 font-mono font-bold">PHOTO_NOT_VERIFIED</code> until
                approved by the assigned Section Mentor or Campus Administrator.
              </p>
            </div>
          </Card>

          {/* Controls & Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* Status Switcher */}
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
                  Pending Verification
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

              {/* Search */}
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

          {/* Photo Cards Grid */}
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
                      {/* Photo Thumbnail with Zoom Trigger */}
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

                        {/* Status Overlay Badge */}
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

                        {/* Zoom Action */}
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

                      {/* Student Details */}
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
                            Verified by: <span className="font-semibold text-ink">{student.avatarVerifiedBy.name || "Admin"}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Bar */}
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

          {/* Photo Pagination */}
          {photoTotalPages > 1 && (
            <div className="p-4 border-t border-line flex justify-between items-center">
              <span className="text-xs text-ink-faint">
                Showing page {photoPage} of {photoTotalPages} ({photoTotalCount} total students)
              </span>
              <Pagination
                currentPage={photoPage}
                totalPages={photoTotalPages}
                onPageChange={setPhotoPage}
              />
            </div>
          )}
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL: REJECT PHOTO REASON DIALOGUE                           */}
      {/* ───────────────────────────────────────────────────────────── */}
      {selectedStudentForReject && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedStudentForReject(null)}
          title="Reject Student Photo ID"
        >
          <form onSubmit={handleRejectPhotoSubmit} className="space-y-4">
            <p className="text-xs text-ink-soft">
              Please specify the reason why the portrait for{" "}
              <strong>{selectedStudentForReject.name}</strong> ({selectedStudentForReject.rollNo}) is rejected.
              The student will receive an in-app notification prompting them to re-upload.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink">Rejection Reason</label>
              <textarea
                rows={3}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Photo is blurry / Sunglasses or mask worn / Not a front-facing formal passport portrait."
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

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL: HIGH-RES PORTRAIT ZOOM VIEWER                          */}
      {/* ───────────────────────────────────────────────────────────── */}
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
              Inspect sharpness, facial lighting, and background uniformity according to campus turnstile pass guidelines.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default CampusAccessLedger;
