import React, { useState, useEffect } from "react";
import {
  Calendar,
  Clock,
  FileText,
  CheckCircle2,
  XCircle,
  Search,
  ChevronRight,
  ChevronDown,
  Download,
  ShieldAlert,
  Users,
} from "lucide-react";
import api from "../../utils/api";
import { formatDateDMY, formatDateTime, getLocalTodayStr } from "../../utils/dateUtils";
import Button from "../common/ui/Button";
import Card from "../common/ui/Card";
import StatTile from "../common/ui/StatTile";
import Badge from "../common/ui/Badge";
import DashboardHeader from "../common/ui/DashboardHeader";
import { Select, Textarea } from "../common/ui/Input";
import UniversalSpinner from "../common/ui/UniversalSpinner";
import EmptyState from "../common/ui/EmptyState";
import Modal from "../common/ui/Modal";
import Drawer from "../common/ui/Drawer";
import { usePermissions } from "../../contexts/PermissionsContext";

export default function LeaveManagement() {
  const userRole = localStorage.getItem("role") || "";
  const { can } = usePermissions();

  const canApproveFaculty =
    userRole === "admin" ||
    userRole === "super_admin" ||
    can("leaves:faculty_approve") ||
    can("leaves:manage");

  const canAssignSubstitutes =
    canApproveFaculty ||
    can("timetable:write") ||
    can("timetable:substitute");

  const [scopeTab, setScopeTab] = useState(() => {
    if (userRole === "teacher") {
      if (can("leaves:faculty_manage") || can("leaves:faculty_approve")) return "faculty";
      return "students";
    }
    return "students";
  });
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSection, setSelectedSection] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedFlow, setSelectedFlow] = useState("all");
  const [expandedLeaveId, setExpandedLeaveId] = useState(null);

  // Override / Action Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [targetLeave, setTargetLeave] = useState(null);
  const [actionType, setActionType] = useState("approve"); // 'approve' | 'reject' | 'cancel'
  const [remarks, setRemarks] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionResult, setActionResult] = useState(null);

  // Reconcile trigger
  const [reconcilingId, setReconcilingId] = useState(null);

  // Faculty Substitute Assignment Drawer
  const [subDrawerOpen, setSubDrawerOpen] = useState(false);
  const [subLeave, setSubLeave] = useState(null);
  const [subLoading, setSubLoading] = useState(false);
  const [subSlots, setSubSlots] = useState([]);
  const [subSelections, setSubSelections] = useState({});
  const [subSaving, setSubSaving] = useState(false);

  const openSubstituteDrawer = async (leave) => {
    setSubLeave(leave);
    setSubDrawerOpen(true);
    setSubLoading(true);
    setSubSlots([]);
    setSubSelections({});
    try {
      const res = await api.get(`/leaves/admin/faculty/${leave._id}/substitution-suggestions`);
      const slots = res.data?.data?.impactedSlots || [];
      setSubSlots(slots);
      const initial = {};
      slots.forEach((slot) => {
        const key = `${slot.date}_${slot.timetableSlotId}`;
        if (slot.currentSubstitution?.substituteTeacherId) {
          initial[key] = slot.currentSubstitution.substituteTeacherId;
        } else if (slot.availableSubstitutes?.length > 0) {
          initial[key] = slot.availableSubstitutes[0]._id;
        }
      });
      setSubSelections(initial);
    } catch (err) {
      window.notifyToast?.(err.response?.data?.message || "Failed to load substitute suggestions", "error");
    } finally {
      setSubLoading(false);
    }
  };

  const handleSaveSubstitutes = async () => {
    if (!subLeave) return;
    const assignments = subSlots
      .map((slot) => {
        const key = `${slot.date}_${slot.timetableSlotId}`;
        const substituteTeacherId = subSelections[key];
        if (!substituteTeacherId) return null;
        return { date: slot.date, timetableSlotId: slot.timetableSlotId, substituteTeacherId };
      })
      .filter(Boolean);

    if (assignments.length === 0) {
      window.notifyToast?.("Select at least one substitute faculty member.", "warning");
      return;
    }

    try {
      setSubSaving(true);
      const res = await api.post(`/leaves/admin/faculty/${subLeave._id}/assign-substitutes`, { assignments });
      if (res.data?.success) {
        window.notifyToast?.(res.data.message || "Substitutes assigned & notified!", "success");
        setSubDrawerOpen(false);
      }
    } catch (err) {
      window.notifyToast?.(err.response?.data?.message || "Failed to assign substitutes", "error");
    } finally {
      setSubSaving(false);
    }
  };

  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const params = {};
      if (selectedStatus !== "all") params.status = selectedStatus;
      if (selectedType !== "all") params.leaveType = selectedType;
      if (selectedFlow !== "all") params.flowType = selectedFlow;

      let res;
      if (scopeTab === "faculty") {
        res = await api.get(`/leaves/admin/faculty`, { params });
      } else {
        res = await api.get(`/leaves/section/${selectedSection}`, { params });
      }

      if (res.data?.success) {
        setLeaves(res.data.data || []);
      }
    } catch (err) {
      console.error("Error fetching admin leaves:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeTab, selectedSection, selectedStatus, selectedType, selectedFlow]);



  // Export CSV Handler
  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (selectedSection !== "all") params.append("section", selectedSection);
      // eslint-disable-next-line react-hooks/exhaustive-deps
      if (selectedStatus !== "all") params.append("status", selectedStatus);
      if (selectedType !== "all") params.append("leaveType", selectedType);
      if (selectedFlow !== "all") params.append("flowType", selectedFlow);

      const res = await api.get(`/leaves/export?${params.toString()}`, {
        responseType: "blob",
      });

      const blob = new Blob([res.data], { type: "text/csv;charset=utf-8;" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Leave_Register_${getLocalTodayStr()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      window.notifyToast?.("Failed to export leave register CSV.", "error");
    }
  };

  const openActionModal = (leave, action) => {
    setTargetLeave(leave);
    setActionType(action);
    setRemarks("");
    setActionError("");
    setActionResult(null);
    setModalOpen(true);
  };

  const handleActionSubmit = async (e) => {
    e.preventDefault();
    if (!targetLeave) return;

    if (actionType === "reject" && (!remarks || remarks.trim().length < 5)) {
      setActionError("Mandatory remarks (min 5 characters) required when rejecting.");
      return;
    }

    try {
      setActionLoading(true);
      setActionError("");

      let res;
      if (targetLeave.applicantRole === "teacher") {
        res = await api.post(`/leaves/admin/faculty/${targetLeave._id}/review`, {
          decision: actionType === "approve" ? "approved" : "rejected",
          remarks: remarks.trim(),
        });
      } else if (actionType === "cancel") {
        res = await api.post(`/leaves/${targetLeave._id}/cancel`, {
          reason: remarks.trim() || "Cancelled by administrator",
        });
      } else {
        res = await api.put(`/leaves/${targetLeave._id}/approve`, {
          action: actionType,
          remarks: remarks.trim(),
        });
      }

      if (res.data?.success) {
        setActionResult(res.data);
        setTimeout(() => {
          setModalOpen(false);
          fetchLeaves();
        }, 1200);
      }
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to process override action";
      setActionError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleForceReconcile = async (leaveId) => {
    try {
      setReconcilingId(leaveId);
      const res = await api.post(`/leaves/${leaveId}/reconcile`);
      if (res.data?.success) {
        fetchLeaves();
      }
    } catch (err) {
      window.notifyToast?.(err.response?.data?.message || "Failed to re-reconcile leave attendance", "error");
    } finally {
      setReconcilingId(null);
    }
  };

  const availableSections = Array.from(
    new Set(leaves.map((l) => l.section).filter(Boolean))
  );

  const filteredLeaves = leaves.filter((leave) => {
    const q = searchQuery.toLowerCase();
    if (scopeTab === "faculty") {
      const teacherName = (leave.teacher?.name || leave.teacherId?.name || "").toLowerCase();
      const teacherEmail = (leave.teacher?.email || leave.teacherId?.email || "").toLowerCase();
      const reason = (leave.reason || "").toLowerCase();
      return !q || teacherName.includes(q) || teacherEmail.includes(q) || reason.includes(q);
    }
    const studentName = leave.student?.name?.toLowerCase() || "";
    const rollNo = leave.student?.rollNo?.toLowerCase() || "";
    const reason = leave.reason?.toLowerCase() || "";

    return !q || studentName.includes(q) || rollNo.includes(q) || reason.includes(q);
  });

  // Calculate Metrics
  const totalCount = leaves.length;
  const pendingCount = leaves.filter((l) => l.status === "pending").length;
  const approvedCount = leaves.filter(
    (l) => l.status === "approved" || l.status === "attendance-updated"
  ).length;
  const rejectedCount = leaves.filter((l) => l.status === "rejected").length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 px-4 sm:px-6 lg:px-8 py-6 font-sans antialiased text-ink">
      <DashboardHeader
        greeting="Institutional Leave Management & Reconciliation"
        badge={`${pendingCount} Pending Review`}
        meta="Manage student absence requests across sections, execute administrative overrides, and audit automated attendance reconciliation."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={handleExportCsv}
            leftIcon={Download}
            className="flex items-center gap-1.5 text-xs font-semibold"
          >
            Export CSV
          </Button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Total Applications" value={totalCount} icon={FileText} tone="neutral" />
        <StatTile label="Pending Review" value={pendingCount} icon={Clock} tone="warning" highlight={pendingCount > 0} />
        <StatTile label="Approved & Reconciled" value={approvedCount} icon={CheckCircle2} tone="success" />
        <StatTile label="Rejected" value={rejectedCount} icon={XCircle} tone="danger" />
      </div>

      {/* Scope Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setScopeTab("students")}
          className={`px-4 py-2 text-xs rounded-xl font-bold transition-all flex items-center gap-2 ${scopeTab === "students"
            ? "bg-primary text-white shadow-sm"
            : "bg-surface text-ink-soft hover:text-ink border border-line"
            }`}
        >
          <Users className="h-4 w-4" />
          <span>Student Leaves</span>
        </button>
        <button
          type="button"
          onClick={() => setScopeTab("faculty")}
          className={`px-4 py-2 text-xs rounded-xl font-bold transition-all flex items-center gap-2 ${scopeTab === "faculty"
            ? "bg-primary text-white shadow-sm"
            : "bg-surface text-ink-soft hover:text-ink border border-line"
            }`}
        >
          <Calendar className="h-4 w-4" />
          <span>Faculty & Staff Leaves (Admin & Delegated Governance)</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <Card padding="md" className="border-line">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3">
          <div className="relative md:col-span-2">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              type="text"
              placeholder={scopeTab === "faculty" ? "Search faculty name, email, or reason..." : "Search by student name, roll number, or reason..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-line bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {scopeTab === "students" && (
            <Select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="text-xs"
            >
              <option value="all">All Academic Sections</option>
              {availableSections.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </Select>
          )}

          <Select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            {scopeTab === "students" && <option value="attendance-updated">Attendance Updated</option>}
            <option value="rejected">Rejected</option>
            {scopeTab === "students" && <option value="cancelled">Cancelled</option>}
          </Select>

          <Select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="text-xs"
          >
            <option value="all">All Categories</option>
            <option value="casual">Casual Leave</option>
            <option value="medical">Medical</option>
            <option value="od">On Duty (OD)</option>
            <option value="academic">Academic</option>
            <option value="personal">Personal</option>
            <option value="bereavement">Bereavement</option>
            <option value="other">Other</option>
          </Select>

          {scopeTab === "students" && (
            <Select
              value={selectedFlow}
              onChange={(e) => setSelectedFlow(e.target.value)}
              className="text-xs"
            >
              <option value="all">All Routing Flows</option>
              <option value="single-subject">Single Subject</option>
              <option value="multi-subject">Multi-Subject</option>
              <option value="all-classes">All Classes</option>
            </Select>
          )}
        </div>
      </Card>

      {/* Leave Applications Table */}
      <Card padding="none" className="border-line overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-20 flex justify-center">
            <UniversalSpinner size="lg" />
          </div>
        ) : filteredLeaves.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Calendar}
              title="No Leave Requests"
              description="No applications match the current search or section filter criteria."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-line bg-surface-alt/60 text-ink-soft font-bold uppercase tracking-wider">
                  {scopeTab === "faculty" ? (
                    <>
                      <th className="py-3 px-4">Faculty Member</th>
                      <th className="py-3 px-4">Department & ID</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Leave Window (DD/MM/YYYY)</th>
                      <th className="py-3 px-4">Reason & Justification</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Section & Flow</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Leave Window (DD/MM/YYYY)</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Assigned Reviewer</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredLeaves.map((leave) => (
                  <React.Fragment key={leave._id}>
                    <tr className="hover:bg-surface-alt/30 transition-colors">
                      {scopeTab === "faculty" ? (
                        <>
                          <td className="py-3 px-4">
                            <div className="font-bold text-ink">
                              {leave.teacher?.name || leave.teacherId?.name || "Faculty Member"}
                            </div>
                            <div className="text-[11px] text-ink-faint">
                              {leave.teacher?.email || leave.teacherId?.email}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-ink">
                              {leave.teacher?.department || leave.teacherId?.department || "Academic Faculty"}
                            </div>
                            <div className="text-[11px] text-ink-faint font-mono">
                              ID: {leave.teacher?.employeeId || leave.teacherId?.employeeId || "N/A"}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              tone={
                                leave.leaveType === "medical"
                                  ? "danger"
                                  : leave.leaveType === "od" || leave.leaveType === "on-duty" || leave.leaveType === "academic"
                                    ? "purple"
                                    : "primary"
                              }
                            >
                              {leave.leaveType?.toUpperCase()}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-ink">
                              {formatDateDMY(leave.fromDate)}
                              {leave.fromDate !== leave.toDate && ` — ${formatDateDMY(leave.toDate)}`}
                            </div>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="font-bold text-ink">{leave.reason}</div>
                            <div className="text-[11px] text-ink-faint line-clamp-2 mt-0.5">{leave.reasonDescription}</div>
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              tone={
                                leave.status === "approved" || leave.status === "attendance-updated"
                                  ? "success"
                                  : leave.status === "rejected"
                                    ? "danger"
                                    : "warning"
                              }
                            >
                              {leave.status?.toUpperCase()}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => setExpandedLeaveId(expandedLeaveId === leave._id ? null : leave._id)}
                              className="text-[11px] inline-flex items-center gap-1"
                            >
                              {expandedLeaveId === leave._id ? (
                                <ChevronDown className="w-3.5 h-3.5 text-primary" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-ink-soft" />
                              )}
                              <span>{expandedLeaveId === leave._id ? "Collapse" : "Details"}</span>
                            </Button>

                            {leave.status === "pending" ? (
                              canApproveFaculty ? (
                                <>
                                  <Button
                                    variant="primary"
                                    size="xs"
                                    onClick={() => openActionModal(leave, "approve")}
                                    className="text-[11px]"
                                  >
                                    Approve
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="xs"
                                    onClick={() => openActionModal(leave, "reject")}
                                    className="text-[11px]"
                                  >
                                    Reject
                                  </Button>
                                </>
                              ) : (
                                <span className="text-[11px] text-ink-faint font-medium">Read-Only Delegate</span>
                              )
                            ) : leave.status === "approved" ? (
                              <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                                {canAssignSubstitutes && (
                                  <Button
                                    variant="primary"
                                    size="xs"
                                    onClick={() => openSubstituteDrawer(leave)}
                                    className="text-[11px]"
                                  >
                                    Assign Substitutes
                                  </Button>
                                )}
                                {canApproveFaculty && (
                                  <Button
                                    variant="outline"
                                    size="xs"
                                    onClick={() => openActionModal(leave, "cancel")}
                                    className="text-[11px] text-status-error-text hover:bg-status-error-bg border-status-error-border"
                                  >
                                    Cancel & Revert
                                  </Button>
                                )}
                                {!canAssignSubstitutes && !canApproveFaculty && (
                                  <span className="text-[11px] text-ink-faint font-medium">Decision Finalized</span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-ink-faint font-medium">Decision Finalized</span>
                            )}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-3 px-4">
                            <div className="font-bold text-ink">{leave.student?.name}</div>
                            <div className="text-[11px] text-ink-faint font-mono">
                              {leave.student?.rollNo || "No Roll No"}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-bold text-ink">Section {leave.section}</span>
                            <div className="mt-0.5">
                              <Badge tone={leave.flowType === "single-subject" ? "neutral" : "purple"} size="sm">
                                {leave.flowType === "single-subject"
                                  ? "Single Subject"
                                  : leave.flowType === "multi-subject"
                                    ? "Multi-Subject"
                                    : "All Classes"}
                              </Badge>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              tone={
                                leave.leaveType === "medical"
                                  ? "danger"
                                  : leave.leaveType === "od" || leave.leaveType === "on-duty"
                                    ? "purple"
                                    : "primary"
                              }
                            >
                              {leave.leaveType?.toUpperCase()}
                            </Badge>
                            {leave.examPeriodConflict && (
                              <div className="mt-1 flex items-center gap-1 text-[10px] text-red-600 font-bold">
                                <ShieldAlert className="h-3 w-3" />
                                <span>Exam Conflict</span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-ink">
                              {formatDateDMY(leave.fromDate)}
                              {leave.fromDate !== leave.toDate && ` — ${formatDateDMY(leave.toDate)}`}
                            </div>
                            <div className="text-[11px] text-ink-faint line-clamp-1">{leave.reason}</div>
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              tone={
                                leave.status === "approved" || leave.status === "attendance-updated"
                                  ? "success"
                                  : leave.status === "rejected"
                                    ? "danger"
                                    : leave.status === "cancelled"
                                      ? "neutral"
                                      : "warning"
                              }
                            >
                              {leave.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-ink-soft">
                            {leave.mentorId?.name
                              ? `Mentor: ${leave.mentorId.name}`
                              : leave.assignedTeacherId?.name
                                ? `Faculty: ${leave.assignedTeacherId.name}`
                                : "Unassigned"}
                          </td>
                          <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => setExpandedLeaveId(expandedLeaveId === leave._id ? null : leave._id)}
                              className="text-[11px] inline-flex items-center gap-1"
                            >
                              {expandedLeaveId === leave._id ? (
                                <ChevronDown className="w-3.5 h-3.5 text-primary" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-ink-soft" />
                              )}
                              <span>{expandedLeaveId === leave._id ? "Collapse" : "Details"}</span>
                            </Button>

                            {["approved", "attendance-updated"].includes(leave.status) && (
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => handleForceReconcile(leave._id)}
                                disabled={reconcilingId === leave._id}
                                className="text-[11px]"
                              >
                                {reconcilingId === leave._id ? "Reconciling..." : "Re-Reconcile"}
                              </Button>
                            )}

                            {leave.status === "pending" && (
                              <>
                                <Button
                                  variant="primary"
                                  size="xs"
                                  onClick={() => openActionModal(leave, "approve")}
                                  className="text-[11px]"
                                >
                                  Approve
                                </Button>
                                <Button
                                  variant="danger"
                                  size="xs"
                                  onClick={() => openActionModal(leave, "reject")}
                                  className="text-[11px]"
                                >
                                  Reject
                                </Button>
                              </>
                            )}

                            {["pending", "approved", "attendance-updated"].includes(leave.status) && (
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => openActionModal(leave, "cancel")}
                                className="text-[11px] text-red-600 hover:text-red-700"
                              >
                                Cancel & Revert
                              </Button>
                            )}
                          </td>
                        </>
                      )}
                    </tr>

                    {expandedLeaveId === leave._id && (
                      <tr className="bg-surface-subtle/60 border-b border-line">
                        <td colSpan={7} className="p-4">
                          <div className="bg-surface rounded-xl border border-line p-4 space-y-4 shadow-xs">
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
                              <div>
                                <div className="text-xs font-bold text-ink">
                                  Leave Request Details — {leave.leaveType?.toUpperCase()}
                                </div>
                                <div className="text-[11px] text-ink-faint">
                                  Reference #{leave._id.slice(-8).toUpperCase()} • Submitted on {formatDateTime(leave.createdAt)}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge
                                  tone={
                                    leave.status === "approved" || leave.status === "attendance-updated"
                                      ? "success"
                                      : leave.status === "rejected"
                                        ? "danger"
                                        : "warning"
                                  }
                                >
                                  {leave.status?.toUpperCase()}
                                </Badge>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                              <div className="space-y-1">
                                <span className="text-[10px] uppercase font-bold text-ink-soft tracking-wider block font-mono">
                                  Applicant Details
                                </span>
                                <div className="font-semibold text-ink">
                                  {scopeTab === "faculty"
                                    ? (leave.teacher?.name || leave.teacherId?.name || "Faculty Member")
                                    : (leave.student?.name || "Student")}
                                </div>
                                <div className="text-[11px] text-ink-soft font-mono">
                                  {scopeTab === "faculty"
                                    ? `Dept: ${leave.teacher?.department || leave.teacherId?.department || "Academic"} | ID: ${leave.teacher?.employeeId || leave.teacherId?.employeeId || "N/A"}`
                                    : `Roll No: ${leave.student?.rollNo || "N/A"} | Section ${leave.section}`}
                                </div>
                                <div className="text-[11px] text-ink-faint">
                                  {scopeTab === "faculty"
                                    ? (leave.teacher?.email || leave.teacherId?.email)
                                    : (leave.student?.email || "")}
                                </div>
                                <div className="text-[11px] text-ink-soft mt-1">
                                  <strong>Duration:</strong> {formatDateDMY(leave.fromDate)}
                                  {leave.fromDate !== leave.toDate && ` to ${formatDateDMY(leave.toDate)}`}
                                </div>
                              </div>

                              <div className="space-y-1 md:col-span-2">
                                <span className="text-[10px] uppercase font-bold text-ink-soft tracking-wider block font-mono">
                                  Full Justification & Reason
                                </span>
                                <div className="font-bold text-ink">{leave.reason}</div>
                                <p className="text-[11px] text-ink-soft leading-relaxed whitespace-pre-line bg-surface-subtle p-2.5 rounded-lg border border-line/60">
                                  {leave.reasonDescription || leave.reason}
                                </p>
                              </div>
                            </div>

                            {/* Approval Chain Audit Trail */}
                            {leave.approvalChain && leave.approvalChain.length > 0 && (
                              <div className="space-y-2 border-t border-line pt-3">
                                <span className="text-[10px] uppercase font-bold text-ink-soft tracking-wider block font-mono">
                                  Approval Chain & Decision Log
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {leave.approvalChain
                                    .filter((step) => {
                                      // If leave is finalized (approved/rejected/cancelled), never display unacted ghost placeholder pending steps
                                      if (['approved', 'rejected', 'cancelled'].includes(leave.status)) {
                                        return step.status === 'approved' || step.status === 'rejected' || Boolean(step.actedAt || step.decisionAt);
                                      }
                                      return true;
                                    })
                                    .map((step, idx) => {
                                      const isApproved = step.status === "approved";
                                      const isRejected = step.status === "rejected";

                                      const formattedTime = (step.decisionAt || step.actedAt)
                                        ? formatDateTime(step.decisionAt || step.actedAt)
                                        : (leave.updatedAt || leave.createdAt)
                                          ? formatDateTime(leave.updatedAt || leave.createdAt)
                                          : null;

                                      const timeLabel = isApproved
                                        ? (formattedTime ? `Approved • ${formattedTime}` : "Approved")
                                        : isRejected
                                          ? (formattedTime ? `Rejected • ${formattedTime}` : "Rejected")
                                          : (formattedTime ? `Pending • ${formattedTime}` : "Pending Review");

                                      return (
                                        <div key={idx} className="flex items-start gap-2.5 text-xs bg-surface-alt/40 p-2.5 rounded-lg border border-line/50">
                                          <div className="mt-0.5">
                                            {isApproved ? (
                                              <CheckCircle2 className="w-4 h-4 text-status-success-text" />
                                            ) : isRejected ? (
                                              <XCircle className="w-4 h-4 text-status-error-text" />
                                            ) : (
                                              <Clock className="w-4 h-4 text-status-warning-text" />
                                            )}
                                          </div>
                                          <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between gap-1">
                                              <span className="font-bold text-ink capitalize">
                                                {step.role || "Reviewer"} — {step.approverName || (isApproved || isRejected ? "Administrator" : "Pending Reviewer")}
                                              </span>
                                              <span className={`text-[10px] font-mono ${isApproved ? 'text-status-success-text font-semibold' : isRejected ? 'text-status-error-text font-semibold' : 'text-status-warning-text'}`}>
                                                {timeLabel}
                                              </span>
                                            </div>
                                            {step.remarks && (
                                              <p className="text-[11px] text-ink-soft mt-1 italic bg-surface-subtle p-1.5 rounded border border-line/40">
                                                "{step.remarks}"
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Override / Approval / Cancel Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          actionType === "approve"
            ? "Administrative Leave Approval"
            : actionType === "cancel"
              ? "Cancel Leave & Revert Attendance"
              : "Reject Leave Request"
        }
      >
        {actionResult ? (
          <div className="space-y-4 py-3">
            <div className="flex items-center gap-2 text-status-success-text font-bold text-sm">
              <CheckCircle2 className="h-5 w-5" />
              <span>{actionResult.message}</span>
            </div>
            {actionResult.reconciliation && (
              <div className="p-3 bg-surface-alt rounded-lg border border-line text-xs space-y-1">
                <p className="font-semibold text-ink">Reconciliation Details:</p>
                <p className="text-ink-soft">
                  • {actionResult.reconciliation.updatedCount} absent records converted to 'leave'.
                </p>
                <p className="text-ink-soft">
                  • {actionResult.reconciliation.createdCount} synthetic leave records created.
                </p>
              </div>
            )}
            {actionResult.revertOutcome && (
              <div className="p-3 bg-surface-alt rounded-lg border border-line text-xs space-y-1">
                <p className="font-semibold text-ink">Revert Outcome:</p>
                <p className="text-ink-soft">
                  • {actionResult.revertOutcome.revertedCount} records reverted to 'absent'.
                </p>
                <p className="text-ink-soft">
                  • {actionResult.revertOutcome.deletedSyntheticCount} synthetic leave records removed.
                </p>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleActionSubmit} className="space-y-4 py-2">
            {actionError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {actionError}
              </div>
            )}

            <div className="p-3 bg-surface-alt rounded-lg border border-line text-xs space-y-1">
              <p className="font-semibold text-ink">
                {targetLeave?.applicantRole === "teacher"
                  ? `Faculty: ${targetLeave.teacher?.name || targetLeave.teacherId?.name || "Faculty Member"}`
                  : `Student: ${targetLeave?.student?.name}`}
              </p>
              <p className="text-ink-soft">
                Window: {targetLeave && formatDateDMY(targetLeave.fromDate)}
                {targetLeave?.fromDate !== targetLeave?.toDate &&
                  ` to ${formatDateDMY(targetLeave?.toDate)}`}
              </p>
              <p className="text-ink-soft">Reason: {targetLeave?.reason}</p>
            </div>

            {actionType === "cancel" ? (
              <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-lg border border-amber-200 dark:border-amber-900">
                <strong>Warning:</strong> Cancelling an approved leave will delete any synthetic leave attendance records and revert converted attendance records back to 'absent'.
              </p>
            ) : actionType === "approve" ? (
              <p className="text-xs text-ink-soft">
                Admin approval overrides all pending tiers in the approval chain and initiates immediate attendance reconciliation.
              </p>
            ) : null}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-ink-soft mb-1.5">
                Remarks {actionType === "reject" ? <span className="text-red-500">* (Mandatory)</span> : "(Optional)"}
              </label>
              <Textarea
                placeholder={
                  actionType === "reject"
                    ? "Provide reason for rejection..."
                    : actionType === "cancel"
                      ? "Provide reason for cancellation..."
                      : "Add administrative override notes..."
                }
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                rows={3}
                required={actionType === "reject"}
                minLength={actionType === "reject" ? 5 : 0}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={actionType === "approve" ? "primary" : "danger"}
                disabled={actionLoading}
              >
                {actionLoading
                  ? "Processing..."
                  : actionType === "approve"
                    ? "Confirm Approval"
                    : actionType === "cancel"
                      ? "Confirm Cancellation & Revert"
                      : "Reject Request"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Faculty Substitute Assignment Drawer */}
      <Drawer
        open={subDrawerOpen}
        onClose={() => !subSaving && setSubDrawerOpen(false)}
        title="Assign Timetable Substitutes"
        subtitle={
          subLeave
            ? `${subLeave.teacher?.name || subLeave.teacherId?.name || "Faculty"} • ${formatDateDMY(subLeave.fromDate)} to ${formatDateDMY(subLeave.toDate)}`
            : ""
        }
        side="right"
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setSubDrawerOpen(false)} disabled={subSaving}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSaveSubstitutes}
              loading={subSaving}
              disabled={subLoading || subSlots.length === 0}
            >
              Confirm & Notify Substitutes
            </Button>
          </>
        }
      >
        {subLoading ? (
          <div className="py-12 flex justify-center">
            <UniversalSpinner size="md" label="Checking timetable & faculty availability..." />
          </div>
        ) : subSlots.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No Impacted Timetable Slots"
            description="No active classes were found on this faculty member's timetable during the leave dates."
          />
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-ink-muted">
              Select a clash-free substitute for each impacted period. Assigned substitutes automatically unlock roll-call & Face Attendance for that date.
            </p>
            {subSlots.map((slot) => {
              const key = `${slot.date}_${slot.timetableSlotId}`;
              const toMins = (t) => {
                const [h, m] = String(t || "00:00").split(":").map(Number);
                return (h || 0) * 60 + (m || 0);
              };
              const busyInOtherSelectedSlot = new Set(
                subSlots
                  .filter((other) => {
                    const otherKey = `${other.date}_${other.timetableSlotId}`;
                    if (otherKey === key || other.date !== slot.date) return false;
                    return (
                      toMins(other.startTime) < toMins(slot.endTime) &&
                      toMins(slot.startTime) < toMins(other.endTime)
                    );
                  })
                  .map((other) => subSelections[`${other.date}_${other.timetableSlotId}`])
                  .filter(Boolean)
              );
              const visibleSubstitutes = (slot.availableSubstitutes || []).filter(
                (fac) => !busyInOtherSelectedSlot.has(fac._id)
              );
              return (
                <div key={key} className="p-3.5 rounded-xl border border-line bg-surface-subtle/50 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-ink truncate">
                        {slot.subjectName} {slot.subjectCode ? `(${slot.subjectCode})` : ""}
                      </div>
                      <div className="text-[11px] font-mono text-ink-muted mt-0.5">
                        {slot.date} ({slot.day}) • {slot.startTime}–{slot.endTime} • Sec {slot.section}
                        {slot.room ? ` • Room ${slot.room}` : ""}
                      </div>
                    </div>
                    {slot.currentSubstitution && (
                      <Badge tone="success" size="sm">Assigned</Badge>
                    )}
                  </div>

                  {visibleSubstitutes.length === 0 ? (
                    <div className="text-[11px] text-status-error-text font-medium">
                      No free faculty available at {slot.startTime}–{slot.endTime} on {slot.day}.
                    </div>
                  ) : (
                    <Select
                      value={subSelections[key] || ""}
                      onChange={(e) => setSubSelections((prev) => ({ ...prev, [key]: e.target.value }))}
                    >
                      <option value="">— Leave Unassigned —</option>
                      {visibleSubstitutes.map((fac) => (
                        <option key={fac._id} value={fac._id}>
                          {fac.teachesSameSubject ? "★ " : ""}{fac.name}{fac.department ? ` (${fac.department})` : ""}
                        </option>
                      ))}
                    </Select>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Drawer>
    </div>
  );
}
