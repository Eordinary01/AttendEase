import React, { useState, useEffect, useCallback } from 'react';
import {
  UserPlus,
  Search,
  Sparkles,
  CheckCircle2,
  Clock,
  GraduationCap,
  FileText,
  UserCheck,
  TrendingUp,
  Loader2,
  Download,
  Layers,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Badge from '../common/ui/Badge';
import Modal from '../common/ui/Modal';
import Input from '../common/ui/Input';
import DraftRestoredBanner from '../common/ui/DraftRestoredBanner';
import useFormDraft from '../../utils/useFormDraft';
import { useToast } from '../../contexts/ToastContext';

export default function AdmissionsManager() {
  const { success: toastSuccess, error: toastError } = useToast();

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Admit Modal
  const [isAdmitModalOpen, setIsAdmitModalOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState(null);
  const [targetSection, setTargetSection] = useState('A');
  const [actionLoading, setActionLoading] = useState(false);
  const [rankingLoading, setRankingLoading] = useState(false);

  // Courses and Managed Sections
  const [courses, setCourses] = useState([]);
  const [availableSections, setAvailableSections] = useState([]);

  // Staging Batch Modal
  const [isStageModalOpen, setIsStageModalOpen] = useState(false);
  const [stageForm, setStageForm] = useState({
    title: `${new Date().getFullYear()} Merit Intake - Batch 1`,
    courseId: '',
    academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    semester: 1,
    limit: 50,
    minMeritScore: 50,
  });

  const {
    hasDraft: hasStageDraft,
    draftRestoredTime: stageDraftTime,
    discardDraft: discardStageDraft,
    clearOnSubmit: clearStageDraftOnSubmit,
  } = useFormDraft(
    'admissions_stage_batch_draft',
    stageForm,
    setStageForm,
    isStageModalOpen,
    false,
    (d) => Boolean(d?.title?.trim() || d?.courseId)
  );
  const [stagingLoading, setStagingLoading] = useState(false);

  const fetchApplications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(`/admissions?search=${encodeURIComponent(search)}&status=${statusFilter}`);
      if (res.data?.success) {
        setApplications(res.data.applications || []);
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to fetch admission applications');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, toastError]);

  useEffect(() => {
    fetchApplications();
    // Load courses for staging modal and filters
    api.get('/academic/courses')
      .then((res) => {
        if (res.data?.data) setCourses(res.data.data);
      })
      .catch((err) => console.error('Failed to load courses:', err));
  }, [fetchApplications]);

  // Fetch managed sections when selectedApp changes
  useEffect(() => {
    if (selectedApp?.courseId?._id || selectedApp?.courseId) {
      const cId = selectedApp.courseId?._id || selectedApp.courseId;
      api.get(`/academic/sections?courseId=${cId}`)
        .then((res) => {
          if (res.data?.success && res.data.sections?.length > 0) {
            setAvailableSections(res.data.sections);
            setTargetSection(res.data.sections[0].name);
          } else {
            setAvailableSections([]);
            setTargetSection('A');
          }
        })
        .catch(() => {
          setAvailableSections([]);
          setTargetSection('A');
        });
    }
  }, [selectedApp]);

  const handleCalculateMerit = async () => {
    try {
      setRankingLoading(true);
      const res = await api.post('/admissions/calculate-merit', {});
      if (res.data?.success) {
        toastSuccess(res.data.message || 'Merit ranks calculated successfully!');
        fetchApplications();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to calculate merit list');
    } finally {
      setRankingLoading(false);
    }
  };

  const handleExportApplicationsCSV = () => {
    if (!applications || applications.length === 0) {
      toastError('No applications to export.');
      return;
    }

    const headers = [
      'Application Number',
      'Applicant Name',
      'Personal Email',
      'Phone',
      'Course',
      'Branch',
      '10th %',
      '12th %',
      'Composite Merit Score',
      'Merit Rank',
      'Status',
      'Submission Date',
    ];

    const rows = applications.map((app) => [
      `"${app.applicationNumber || ''}"`,
      `"${app.applicantName || ''}"`,
      `"${app.email || ''}"`,
      `"${app.phone || ''}"`,
      `"${app.courseId?.name || ''}"`,
      `"${app.branch || ''}"`,
      `"${app.qualifyingMarks?.tenthPercentage || ''}"`,
      `"${app.qualifyingMarks?.twelfthPercentage || ''}"`,
      `"${app.qualifyingMarks?.compositeMeritScore || ''}"`,
      `"${app.meritRank || ''}"`,
      `"${app.status || ''}"`,
      `"${app.createdAt ? new Date(app.createdAt).toISOString().split('T')[0] : ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `admissions_intake_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toastSuccess(`Exported ${applications.length} applications to CSV.`);
  };

  const handleStageBatch = async (e) => {
    e.preventDefault();
    try {
      setStagingLoading(true);
      const payload = {
        title: stageForm.title,
        courseId: stageForm.courseId || null,
        academicYear: stageForm.academicYear,
        semester: Number(stageForm.semester),
        limit: Number(stageForm.limit),
        minMeritScore: Number(stageForm.minMeritScore),
      };

      const res = await api.post('/admissions/stage-batch', payload);
      if (res.data?.success) {
        toastSuccess(
          res.data.message ||
            `Batch ${res.data.data?.batchNumber} created! ${res.data.data?.applicantsCount} applicants staged for enrollment.`
        );
        await clearStageDraftOnSubmit();
        setIsStageModalOpen(false);
        fetchApplications();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to stage admissions batch');
    } finally {
      setStagingLoading(false);
    }
  };

  const handleAutoOnboard = async () => {
    try {
      setActionLoading(true);
      const res = await api.post('/admissions/auto-onboard', { limit: 50, defaultSection: 'A' });
      if (res.data?.success) {
        toastSuccess(res.data.message || 'Automated merit list onboarding completed successfully!');
        fetchApplications();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to auto-onboard applicants');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAdmitStudent = async (e) => {
    e.preventDefault();
    if (!selectedApp) return;

    try {
      setActionLoading(true);
      const res = await api.post(`/admissions/${selectedApp._id}/admit`, {
        section: targetSection,
      });

      if (res.data?.success) {
        toastSuccess(res.data.message || 'Applicant converted to enrolled student!');
        setIsAdmitModalOpen(false);
        setSelectedApp(null);
        fetchApplications();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to admit applicant');
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadgeVariant = (st) => {
    switch (st) {
      case 'admitted':
        return 'success';
      case 'shortlisted':
        return 'primary';
      case 'rejected':
        return 'danger';
      default:
        return 'neutral';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <UserPlus className="w-7 h-7 text-primary" />
            Admissions & Student Intake
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Application ledger, automated composite merit ranking, and 1-click atomic conversion into active student profiles.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            leftIcon={Download}
            onClick={handleExportApplicationsCSV}
            title="Export filtered admissions intake data as CSV spreadsheet"
          >
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={Sparkles}
            loading={rankingLoading}
            onClick={handleCalculateMerit}
            title="Calculate percentile ranks based on academic criteria and weights"
          >
            Calculate Merit
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={Layers}
            onClick={() => setIsStageModalOpen(true)}
            className="bg-primary hover:bg-primary-dark text-white cursor-pointer shadow-xs"
            title="Stage approved merit list into an immutable batch for Registrar Section Allocation & Enrollment"
          >
            Stage Batch for Enrollment
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 border-line/60">
        <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name, application ID, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
            />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-xs text-ink-muted font-medium">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
            >
              <option value="all">All Statuses</option>
              <option value="submitted">Submitted</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="admitted">Admitted</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Applications Table */}
      <Card className="overflow-hidden border-line/60">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-surface-muted/40 border-b border-line text-xs font-semibold text-ink-muted uppercase">
                <th className="py-3 px-4">App ID</th>
                <th className="py-3 px-4">Applicant</th>
                <th className="py-3 px-4">Course & Branch</th>
                <th className="py-3 px-4">Merit Score</th>
                <th className="py-3 px-4">Merit Rank</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/40">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-ink-muted">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    <span>Loading admissions ledger...</span>
                  </td>
                </tr>
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-ink-muted">
                    <UserPlus className="w-10 h-10 mx-auto mb-2 text-ink-muted/40" />
                    <p className="font-semibold text-ink">No admission applications found</p>
                    <p className="text-xs text-ink-muted mt-1">Applications received through the intake portal will appear here.</p>
                  </td>
                </tr>
              ) : (
                applications.map((app) => (
                  <tr key={app._id} className="hover:bg-surface-muted/20 transition">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-primary">
                      {app.applicationNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-ink">{app.applicantName}</div>
                      <div className="text-xs text-ink-muted">{app.email} • {app.phone}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-ink">{app.courseId?.name || 'Selected Program'}</div>
                      <div className="text-xs text-ink-muted">{app.branch || 'General'}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">
                      <span className="font-bold text-ink">
                        {app.qualifyingMarks?.compositeMeritScore || '—'}%
                      </span>
                      <div className="text-[10px] text-ink-muted">12th: {app.qualifyingMarks?.twelfthPercentage}%</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-bold text-ink">
                      {app.meritRank > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-primary/10 text-primary">#{app.meritRank}</span>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={getStatusBadgeVariant(app.status)} className="capitalize text-xs">
                        {app.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {app.status === 'admitted' ? (
                        <span className="text-xs text-emerald-600 font-medium flex items-center justify-end gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Enrolled
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="primary"
                          leftIcon={UserCheck}
                          onClick={() => {
                            setSelectedApp(app);
                            setIsAdmitModalOpen(true);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs cursor-pointer shadow-xs"
                        >
                          Admit to Student
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal: 1-Click Admit to Student */}
      <Modal isOpen={isAdmitModalOpen} onClose={() => setIsAdmitModalOpen(false)} title="Admit Applicant to Student">
        {selectedApp && (
          <form onSubmit={handleAdmitStudent} className="space-y-4">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
              <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                1-Click Student Enrollment Confirmation
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                Admitting <strong>{selectedApp.applicantName}</strong> will automatically generate their Student profile, roll number, section enrollment, initial tuition fee schedule, and provision their official campus email with activation credentials sent to their personal email (<code>{selectedApp.email}</code>).
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-line">
                <span className="text-ink-muted">Application Number:</span>
                <span className="font-mono font-bold text-ink">{selectedApp.applicationNumber}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-line">
                <span className="text-ink-muted">Program & Branch:</span>
                <span className="font-bold text-ink">{selectedApp.courseId?.name} ({selectedApp.branch})</span>
              </div>
              <div className="flex justify-between py-1 border-b border-line">
                <span className="text-ink-muted">Composite Merit:</span>
                <span className="font-bold text-ink">{selectedApp.qualifyingMarks?.compositeMeritScore}%</span>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-ink-muted mb-1 block">Assign Academic Section *</label>
              {availableSections.length > 0 ? (
                <select
                  value={targetSection}
                  onChange={(e) => setTargetSection(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
                >
                  {availableSections.map((sec) => (
                    <option key={sec._id} value={sec.name}>
                      Section {sec.name} - {sec.title || 'General'} ({sec.currentEnrollmentCount || 0}/{sec.maxCapacity || 60} Seats)
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={targetSection}
                  onChange={(e) => setTargetSection(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
                >
                  <option value="A">Section A (Default)</option>
                  <option value="B">Section B</option>
                  <option value="C">Section C</option>
                  <option value="D">Section D</option>
                </select>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-line/60">
              <Button variant="ghost" onClick={() => setIsAdmitModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={actionLoading} className="bg-emerald-600 text-white">
                Confirm & Enroll Student
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Stage Approved Batch for Enrollment Pipeline */}
      <Modal
        isOpen={isStageModalOpen}
        onClose={() => setIsStageModalOpen(false)}
        title="Stage Merit List for Enrollment Pipeline"
      >
        <form onSubmit={handleStageBatch} className="space-y-4">
          <DraftRestoredBanner
            hasDraft={hasStageDraft}
            draftRestoredTime={stageDraftTime}
            onDiscard={() => discardStageDraft({
              title: `${new Date().getFullYear()} Merit Intake - Batch 1`,
              courseId: '',
              academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
              semester: 1,
              limit: 50,
              minMeritScore: 50,
            })}
          />
          <div className="p-3 bg-primary/10 border border-primary/20 rounded-xl">
            <div className="flex items-center gap-2 text-xs font-bold text-primary">
              <ShieldCheck className="w-4 h-4" />
              <span>Tamper-Proof Staged Admissions Pipeline</span>
            </div>
            <p className="text-xs text-ink-muted mt-1">
              Staging creates an immutable snapshot of eligible applicants directly in the database. The Registrar will allocate academic sections, verify classroom capacities, and provision dual campus email credentials in <strong>Upload & Manage Enrollments</strong>.
            </p>
          </div>

          <div>
            <label className="text-xs font-medium text-ink-muted mb-1 block">Batch Title *</label>
            <input
              type="text"
              required
              value={stageForm.title}
              onChange={(e) => setStageForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. 2026 Fall Intake - Merit Batch 1"
              className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-ink-muted mb-1 block">Filter Course (Optional)</label>
              <select
                value={stageForm.courseId}
                onChange={(e) => setStageForm((f) => ({ ...f, courseId: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
              >
                <option value="">All Programs</option>
                {courses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-ink-muted mb-1 block">Academic Year *</label>
              <input
                type="text"
                required
                value={stageForm.academicYear}
                onChange={(e) => setStageForm((f) => ({ ...f, academicYear: e.target.value }))}
                placeholder="2026-2027"
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-ink-muted mb-1 block">Min. Merit Score (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={stageForm.minMeritScore}
                onChange={(e) => setStageForm((f) => ({ ...f, minMeritScore: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-ink-muted mb-1 block">Max Applicants Limit</label>
              <input
                type="number"
                min="1"
                max="500"
                value={stageForm.limit}
                onChange={(e) => setStageForm((f) => ({ ...f, limit: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-line/60">
            <Button variant="ghost" onClick={() => setIsStageModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={stagingLoading}
              leftIcon={ArrowRight}
              className="bg-primary text-white"
            >
              Stage Batch for Roster
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

