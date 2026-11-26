import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Fingerprint,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Check,
  Clock,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import api from '../../utils/api';

/**
 * AdminTriageDock
 * First-principles morning triage dock for institutional administrators:
 * Surfacing actionable items requiring same-day resolution (Leaves, Biometric enrollments, UGC shortage cohorts).
 */
export default function AdminTriageDock({
  pendingStudents = [],
  atRiskSummary = { warningCount: 0, criticalCount: 0, impossibleCount: 0 },
  onRefresh,
}) {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(() => {
    try {
      const stored = localStorage.getItem('attendease:triage-dock-open');
      return stored !== null ? JSON.parse(stored) : true;
    } catch {
      return true;
    }
  });

  const [activeTab, setActiveTab] = useState('leaves'); // 'leaves' | 'biometrics' | 'defaulters' | 'truancy'
  const [facultyLeaves, setFacultyLeaves] = useState([]);
  const [truancyAlerts, setTruancyAlerts] = useState([]);
  const [, setLoadingLeaves] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const fetchLeaves = useCallback(async () => {
    try {
      setLoadingLeaves(true);
      const [leavesRes, truancyRes] = await Promise.all([
        api.get('/leaves/admin/faculty', { params: { status: 'pending' } }).catch(() => null),
        api.get('/campus-access/truancy-alerts').catch(() => null),
      ]);
      if (leavesRes?.data?.success && Array.isArray(leavesRes.data.data)) {
        setFacultyLeaves(leavesRes.data.data);
      }
      if (truancyRes?.data?.success && Array.isArray(truancyRes.data.data)) {
        setTruancyAlerts(truancyRes.data.data);
      }
    } catch {
      // Non-critical fallback
    } finally {
      setLoadingLeaves(false);
    }
  }, []);

  useEffect(() => {
    fetchLeaves();
  }, [fetchLeaves]);

  const toggleOpen = () => {
    setIsOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('attendease:triage-dock-open', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const handleApproveLeave = async (leaveId) => {
    try {
      setActionLoadingId(leaveId);
      const res = await api.post(`/leaves/admin/faculty/${leaveId}/review`, {
        decision: 'approved',
        remarks: 'Approved via Morning Triage Dock',
      });
      if (res.data?.success) {
        setFacultyLeaves((prev) => prev.filter((l) => l._id !== leaveId));
        if (typeof window !== 'undefined' && window.notifyToast) {
          window.notifyToast('Faculty leave approved successfully!', 'success');
        }
        if (onRefresh) onRefresh();
      }
    } catch (err) {
      if (typeof window !== 'undefined' && window.notifyToast) {
        window.notifyToast(err.response?.data?.message || 'Failed to approve leave', 'error');
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const pendingLeavesCount = facultyLeaves.length;
  const pendingBioCount = pendingStudents.length;
  const criticalShortageCount = (atRiskSummary.criticalCount || 0) + (atRiskSummary.warningCount || 0);
  const truancyCount = truancyAlerts.length;

  const totalTriageIssues = pendingLeavesCount + pendingBioCount + criticalShortageCount + truancyCount;

  return (
    <div className="bg-surface rounded-2xl border border-line/80 shadow-card overflow-hidden transition-all duration-300">
      {/* Institutional Top Accent Strip */}
      <div className={`h-1 w-full ${
        totalTriageIssues > 0
          ? 'bg-gradient-to-r from-amber-500 via-primary to-rose-500'
          : 'bg-gradient-to-r from-emerald-500 to-teal-500'
      }`} />

      {/* Triage Master Strip Header */}
      <div className="p-4 sm:px-6 sm:py-3.5 flex flex-wrap items-center justify-between gap-3 bg-surface-subtle/40 border-b border-line/60">
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            totalTriageIssues > 0
              ? 'bg-status-warning-bg text-status-warning-text border border-status-warning-border'
              : 'bg-status-success-bg text-status-success-text border border-status-success-border'
          }`}>
            {totalTriageIssues > 0 ? (
              <Sparkles className="w-4 h-4" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-ink font-sans tracking-tight">
                Morning Operations Triage Dock
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full font-bold bg-primary/10 text-primary border border-primary/20">
                CAMPUS OS
              </span>
            </div>
            <p className="text-[11px] text-ink-muted">
              {totalTriageIssues > 0
                ? `${totalTriageIssues} administrative exceptions requiring review for zero-disruption operations`
                : 'All statutory systems in balance — no urgent actions pending this morning'}
            </p>
          </div>
        </div>

        {/* Action Counters & Collapse Toggle */}
        <div className="flex items-center gap-2">
          {pendingLeavesCount > 0 && (
            <button
              onClick={() => {
                setActiveTab('leaves');
                setIsOpen(true);
              }}
              className={`px-2.5 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                activeTab === 'leaves' && isOpen
                  ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                  : 'bg-status-warning-bg text-status-warning-text border-status-warning-border hover:bg-status-warning-bg'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>{pendingLeavesCount} Leaves</span>
            </button>
          )}

          {pendingBioCount > 0 && (
            <button
              onClick={() => {
                setActiveTab('biometrics');
                setIsOpen(true);
              }}
              className={`px-2.5 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                activeTab === 'biometrics' && isOpen
                  ? 'bg-primary text-white border-primary-dark shadow-xs'
                  : 'bg-primary/10 text-primary-dark border-primary/20 hover:bg-primary/20'
              }`}
            >
              <Fingerprint className="w-3.5 h-3.5" />
              <span>{pendingBioCount} Biometrics</span>
            </button>
          )}

          {criticalShortageCount > 0 && (
            <button
              onClick={() => {
                setActiveTab('defaulters');
                setIsOpen(true);
              }}
              className={`px-2.5 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                activeTab === 'defaulters' && isOpen
                  ? 'bg-rose-500 text-white border-rose-600 shadow-xs'
                  : 'bg-status-error-bg text-status-error-text border-status-error-border hover:bg-status-error-bg'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{criticalShortageCount} Defaulters</span>
            </button>
          )}

          {totalTriageIssues === 0 && (
            <span className="px-2.5 py-1 rounded-xl text-xs font-bold text-status-success-text bg-status-success-bg border border-status-success-border flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-status-success-text" />
              <span>100% Compliant</span>
            </span>
          )}

          <button
            onClick={toggleOpen}
            className="p-1.5 rounded-xl border border-line text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors ml-1"
            title={isOpen ? 'Collapse Triage Dock' : 'Expand Triage Dock'}
            aria-label="Toggle Triage Dock"
          >
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Collapsible Content Body */}
      {isOpen && (
        <div className="p-4 sm:p-5">
          {totalTriageIssues === 0 ? (
            <div className="py-6 px-4 text-center space-y-2 bg-surface-subtle/30 rounded-xl border border-dashed border-line">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <h4 className="text-sm font-bold text-ink">Zero Morning Operational Blockers</h4>
              <p className="text-xs text-ink-muted max-w-md mx-auto">
                All staff leave requests are cleared, student facial recognition biometrics are synced, and no statutory attendance gaps are unaddressed.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Tab Navigation */}
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('leaves')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    activeTab === 'leaves'
                      ? 'bg-surface text-ink shadow-xs border border-line'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5 text-amber-500" />
                  <span>Pending Staff Leaves ({pendingLeavesCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('biometrics')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    activeTab === 'biometrics'
                      ? 'bg-surface text-ink shadow-xs border border-line'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Fingerprint className="w-3.5 h-3.5 text-primary" />
                  <span>Biometric Enrollments ({pendingBioCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('defaulters')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    activeTab === 'defaulters'
                      ? 'bg-surface text-ink shadow-xs border border-line'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                  <span>Statutory Shortages ({criticalShortageCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('truancy')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    activeTab === 'truancy'
                      ? 'bg-surface text-ink shadow-xs border border-line'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                  <span>Gate vs Lecture ({truancyCount})</span>
                </button>
              </div>

              {/* Tab 1: Pending Faculty Leaves */}
              {activeTab === 'leaves' && (
                <div className="space-y-2">
                  {facultyLeaves.length === 0 ? (
                    <div className="py-4 text-center text-xs text-ink-muted">
                      No pending faculty leave requests this morning.
                    </div>
                  ) : (
                    facultyLeaves.slice(0, 3).map((leave) => {
                      const applicantName =
                        leave.teacherId?.name ||
                        leave.applicantName ||
                        leave.teacherName ||
                        'Faculty Member';
                      const leaveType = leave.type || leave.leaveType || 'Casual Leave';
                      const startStr = leave.startDate ? new Date(leave.startDate).toLocaleDateString() : 'Today';
                      const endStr = leave.endDate ? new Date(leave.endDate).toLocaleDateString() : 'Today';

                      return (
                        <div
                          key={leave._id}
                          className="p-3 rounded-xl border border-line bg-surface hover:bg-surface-subtle/50 transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-status-warning-bg border border-status-warning-border text-status-warning-text flex items-center justify-center font-bold text-xs shrink-0">
                              {applicantName[0]}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-ink truncate">{applicantName}</span>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-status-warning-bg text-status-warning-text border border-status-warning-border font-semibold">
                                  {leaveType}
                                </span>
                              </div>
                              <p className="text-[11px] text-ink-muted truncate mt-0.5">
                                {startStr} – {endStr} • Reason: {leave.reason || 'Personal duties'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                            <button
                              type="button"
                              onClick={() => handleApproveLeave(leave._id)}
                              disabled={actionLoadingId === leave._id}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1 shadow-xs disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate('/admin/leaves')}
                              className="px-3 py-1.5 rounded-lg bg-surface border border-line text-ink-soft hover:bg-surface-subtle text-xs font-medium transition"
                            >
                              Review
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                  {facultyLeaves.length > 3 && (
                    <button
                      onClick={() => navigate('/admin/leaves')}
                      className="text-xs text-primary font-bold inline-flex items-center gap-1 hover:underline pt-1"
                    >
                      <span>View all {facultyLeaves.length} pending faculty leaves in Leave Console</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {/* Tab 2: Biometric Enrollments Due */}
              {activeTab === 'biometrics' && (
                <div className="space-y-2">
                  {pendingStudents.length === 0 ? (
                    <div className="py-4 text-center text-xs text-ink-muted">
                      100% of enrolled scholars have registered 3D face biometric vectors.
                    </div>
                  ) : (
                    pendingStudents.slice(0, 3).map((student, idx) => {
                      const name = student.fullName || student.name || 'Scholar';
                      const roll = student.rollNo || student.enrollmentNumber || '—';
                      const sec = student.section || 'A';

                      return (
                        <div
                          key={student._id || idx}
                          className="p-3 rounded-xl border border-line bg-surface hover:bg-surface-subtle/50 transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                              {name[0]}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-ink truncate">{name}</span>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted border border-line">
                                  Roll {roll} • Sec {sec}
                                </span>
                              </div>
                              <p className="text-[11px] text-status-warning-text font-medium mt-0.5 flex items-center gap-1">
                                <Clock className="w-3 h-3" /> Missing 3D facial verification descriptor
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                            <button
                              type="button"
                              onClick={() => navigate('/face-registration')}
                              className="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-bold transition flex items-center gap-1 shadow-xs"
                            >
                              <Fingerprint className="w-3.5 h-3.5" />
                              <span>Launch Vector Registration</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                  {pendingStudents.length > 3 && (
                    <button
                      onClick={() => navigate('/students')}
                      className="text-xs text-primary font-bold inline-flex items-center gap-1 hover:underline pt-1"
                    >
                      <span>View all {pendingStudents.length} scholars awaiting biometric setup</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {/* Tab 3: Statutory Defaulters (<75%) */}
              {activeTab === 'defaulters' && (
                <div className="space-y-2">
                  <div className="p-3.5 rounded-xl border border-status-error-border bg-status-error-bg/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-status-error-text">UGC Statutory Attendance Shortage</span>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-rose-200 text-status-error-text">
                          {atRiskSummary.criticalCount || 0} Critical • {atRiskSummary.warningCount || 0} Warning
                        </span>
                      </div>
                      <p className="text-[11px] text-status-error-text">
                        Scholars trending below the mandatory 75% attendance threshold risking semester examination debarment.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate('/reports')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition flex items-center gap-1 shadow-xs"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Defaulter Radar Report</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {/* Tab 4: Gate vs Classroom Cross-Check ("On Campus, Missing Lecture") */}
              {activeTab === 'truancy' && (
                <div className="space-y-2">
                  {truancyAlerts.length === 0 ? (
                    <div className="py-4 text-center text-xs text-ink-muted">
                      Zero gate-vs-lecture discrepancies detected today.
                    </div>
                  ) : (
                    truancyAlerts.slice(0, 4).map((alert) => (
                      <div
                        key={alert._id}
                        className="p-3 rounded-xl border border-status-warning-border bg-status-warning-bg/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-ink">{alert.studentName}</span>
                            {alert.rollNo && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted">
                                {alert.rollNo}
                              </span>
                            )}
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                              On Campus • Missed Lecture
                            </span>
                          </div>
                          <p className="text-[11px] text-ink-muted">
                            Scanned IN at {alert.gateId}
                            {alert.firstInTime ? ` (${new Date(alert.firstInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}
                            {' '}• Marked absent in <strong className="text-ink">{alert.subjectName}</strong> (Sec {alert.section})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('/mentor/cohort')}
                          className="text-xs font-bold text-primary hover:underline shrink-0 self-start sm:self-center"
                        >
                          Mentor Console →
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

