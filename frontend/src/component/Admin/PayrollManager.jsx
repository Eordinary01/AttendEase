import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CreditCard,
  DollarSign,
  Calendar,
  CheckCircle2,
  Clock,
  Sparkles,
  QrCode,
  AlertCircle,
  Loader2,
  Search,
  Settings,
  FileText,
  Upload,
  Eye,
  ShieldCheck,
  UserCheck,
  Building,
  X,
  AlertTriangle,
} from 'lucide-react';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Badge from '../common/ui/Badge';
import Modal from '../common/ui/Modal';
import { useToast } from '../../contexts/ToastContext';

export default function PayrollManager() {
  const { success: toastSuccess, error: toastError } = useToast();

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [markingId, setMarkingId] = useState(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');

  // Salary Config Modal State
  const [selectedTeacherForSalary, setSelectedTeacherForSalary] = useState(null);
  const [salaryModalOpen, setSalaryModalOpen] = useState(false);
  const [savingSalary, setSavingSalary] = useState(false);
  const [salaryForm, setSalaryForm] = useState({
    payModel: 'monthly',
    baseSalary: 55000,
    perLectureRate: 1200,
    allowances: { hra: 12000, da: 6000, special: 2000 },
    deductions: { pf: 3600, tax: 2500, penaltyPerAbsence: 800 },
  });

  // Conduction Audit Modal State (Admin Only)
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditData, setAuditData] = useState(null);

  // Biometric Import Modal State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importingPunches, setImportingPunches] = useState(false);
  const [punchCsvText, setPunchCsvText] = useState('');

  const fetchPayroll = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(`/payroll?month=${month}&year=${year}`);
      if (res.data?.success) {
        setRecords(res.data.records || []);
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to fetch payroll records');
    } finally {
      setLoading(false);
    }
  }, [month, year, toastError]);

  useEffect(() => {
    fetchPayroll();
  }, [fetchPayroll]);

  const handleGeneratePayroll = async () => {
    try {
      setGenerating(true);
      const res = await api.post('/payroll/generate', { month, year });
      if (res.data?.success) {
        toastSuccess(res.data.message || 'Payroll computed successfully!');
        fetchPayroll();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to compute monthly payroll');
    } finally {
      setGenerating(false);
    }
  };

  const handleMarkPaid = async (recordId) => {
    try {
      setMarkingId(recordId);
      const res = await api.post(`/payroll/${recordId}/pay`);
      if (res.data?.success) {
        toastSuccess('Salary disbursement recorded as Paid!');
        fetchPayroll();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to update payment status');
    } finally {
      setMarkingId(null);
    }
  };

  // Open Salary Config Modal
  const handleOpenSalaryConfig = (teacher) => {
    setSelectedTeacherForSalary(teacher);
    const prof = teacher.salaryProfile || {};
    setSalaryForm({
      payModel: prof.payModel || 'monthly',
      baseSalary: prof.baseSalary || 55000,
      perLectureRate: prof.perLectureRate || 1200,
      allowances: {
        hra: prof.allowances?.hra ?? 12000,
        da: prof.allowances?.da ?? 6000,
        special: prof.allowances?.special ?? 2000,
      },
      deductions: {
        pf: prof.deductions?.pf ?? 3600,
        tax: prof.deductions?.tax ?? 2500,
        penaltyPerAbsence: prof.deductions?.penaltyPerAbsence ?? 800,
      },
    });
    setSalaryModalOpen(true);
  };

  const handleSaveSalaryConfig = async (e) => {
    e.preventDefault();
    if (!selectedTeacherForSalary) return;
    try {
      setSavingSalary(true);
      const res = await api.put(`/payroll/compensation/${selectedTeacherForSalary._id}`, salaryForm);
      if (res.data?.success) {
        toastSuccess(res.data.message || 'Salary structure saved!');
        setSalaryModalOpen(false);
        // Automatically recompute for immediate update
        handleGeneratePayroll();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to update salary structure');
    } finally {
      setSavingSalary(false);
    }
  };

  // Open Conduction Audit Modal (Admin Only)
  const handleOpenConductionAudit = async (teacher) => {
    try {
      setAuditLoading(true);
      setAuditModalOpen(true);
      const res = await api.get(`/payroll/conduction-audit/${teacher._id}?month=${month}&year=${year}`);
      if (res.data?.success) {
        setAuditData(res.data);
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to fetch conduction audit');
      setAuditModalOpen(false);
    } finally {
      setAuditLoading(false);
    }
  };

  // Import Biometric Logs
  const handleImportBiometricPunches = async () => {
    if (!punchCsvText.trim()) {
      toastError('Please enter punch log data');
      return;
    }
    try {
      setImportingPunches(true);
      const lines = punchCsvText.trim().split('\n').filter(Boolean);
      const punches = lines.map((line, idx) => {
        const parts = line.split(',').map((p) => p.trim());
        return {
          facultyId: parts[0] || `FAC_${idx + 1}`,
          date: parts[1] || new Date().toISOString().split('T')[0],
          time: parts[2] || '09:00 AM',
          gate: parts[3] || 'Main Gate Kiosk',
        };
      });

      const res = await api.post('/payroll/import-biometric-punches', { punches });
      if (res.data?.success) {
        toastSuccess(res.data.message || 'Biometric punches imported successfully!');
        setImportModalOpen(false);
        setPunchCsvText('');
        handleGeneratePayroll();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to import biometric punch logs');
    } finally {
      setImportingPunches(false);
    }
  };

  // Filtered Records
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      const teacher = r.teacherId || {};
      const name = teacher.name?.toLowerCase() || '';
      const email = teacher.email?.toLowerCase() || '';
      const dept = teacher.department?.toLowerCase() || '';
      const q = searchQuery.toLowerCase().trim();

      if (q && !name.includes(q) && !email.includes(q) && !dept.includes(q)) {
        return false;
      }

      if (statusFilter !== 'all' && r.paymentStatus !== statusFilter) {
        return false;
      }

      if (healthFilter === 'full-conduction' && (r.attendanceSummary?.unapprovedAbsences || 0) > 0) {
        return false;
      }
      if (healthFilter === 'has-deductions' && (r.attendanceSummary?.unapprovedAbsences || 0) === 0) {
        return false;
      }

      return true;
    });
  }, [records, searchQuery, statusFilter, healthFilter]);

  const totalPayrollPayout = filteredRecords.reduce((acc, r) => acc + (r.netSalary || 0), 0);
  const totalConductedInView = filteredRecords.reduce((acc, r) => acc + (r.attendanceSummary?.lecturesConducted || 0), 0);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <CreditCard className="w-7 h-7 text-primary" />
            Attendance-Linked Staff Payroll & Conduction Engine
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Dynamic compensation linked to calendar lecture conduction, biometric presence, and approved leave exemptions.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            leftIcon={Upload}
            onClick={() => setImportModalOpen(true)}
            className="border-line text-ink hover:bg-surface-muted text-xs cursor-pointer"
          >
            Import Biometric Punches
          </Button>
          <Button
            variant="primary"
            leftIcon={Sparkles}
            loading={generating}
            onClick={handleGeneratePayroll}
            className="bg-primary text-white cursor-pointer shadow-xs text-xs font-semibold"
          >
            Compute {month}/{year} Payroll
          </Button>
        </div>
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="p-4 border-line/60">
          <p className="text-xs font-semibold text-ink-muted uppercase">Calendar Period</p>
          <div className="flex items-center gap-2 mt-2">
            <select
              value={month}
              onChange={(e) => setMonth(parseInt(e.target.value, 10))}
              className="px-2.5 py-1.5 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:border-primary"
            >
              {[
                { m: 1, name: 'January' },
                { m: 2, name: 'February' },
                { m: 3, name: 'March' },
                { m: 4, name: 'April' },
                { m: 5, name: 'May' },
                { m: 6, name: 'June' },
                { m: 7, name: 'July' },
                { m: 8, name: 'August' },
                { m: 9, name: 'September' },
                { m: 10, name: 'October' },
                { m: 11, name: 'November' },
                { m: 12, name: 'December' },
              ].map(({ m, name }) => (
                <option key={m} value={m}>
                  {name}
                </option>
              ))}
            </select>
            <select
              value={year}
              onChange={(e) => setYear(parseInt(e.target.value, 10))}
              className="px-2.5 py-1.5 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:border-primary"
            >
              {[2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </Card>

        <Card className="p-4 border-line/60">
          <p className="text-xs font-semibold text-ink-muted uppercase">Total Net Disbursement</p>
          <p className="text-2xl font-bold text-primary mt-1">₹{totalPayrollPayout.toLocaleString()}</p>
          <p className="text-[11px] text-ink-muted mt-0.5">Across {filteredRecords.length} staff members</p>
        </Card>

        <Card className="p-4 border-line/60">
          <p className="text-xs font-semibold text-ink-muted uppercase">Conducted Lectures</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{totalConductedInView} Sessions</p>
          <p className="text-[11px] text-ink-muted mt-0.5">Verified class conduction</p>
        </Card>

        <Card className="p-4 border-line/60">
          <p className="text-xs font-semibold text-ink-muted uppercase">Campus Gate Verification</p>
          <div className="flex items-center gap-1.5 mt-1 text-emerald-600 font-bold text-sm">
            <ShieldCheck className="w-5 h-5 text-emerald-600" /> Two-Gate Active
          </div>
          <p className="text-[11px] text-ink-muted mt-0.5">Gate 1: Punch · Gate 2: Class Quorum</p>
        </Card>
      </div>

      {/* Live Search and Filter Toolbar */}
      <Card className="p-4 border-line/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search faculty by name, email, department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-surface-muted/40 border border-line rounded-xl text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Payment Status Filter */}
            <div className="flex items-center gap-1.5 text-xs text-ink-muted font-medium">
              <span>Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-surface border border-line rounded-lg text-ink text-xs focus:outline-none focus:border-primary"
              >
                <option value="all">All Statuses</option>
                <option value="approved">Approved</option>
                <option value="paid">Paid</option>
                <option value="draft">Draft</option>
              </select>
            </div>

            {/* Attendance Health Filter */}
            <div className="flex items-center gap-1.5 text-xs text-ink-muted font-medium">
              <span>Attendance:</span>
              <select
                value={healthFilter}
                onChange={(e) => setHealthFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-surface border border-line rounded-lg text-ink text-xs focus:outline-none focus:border-primary"
              >
                <option value="all">All Faculty</option>
                <option value="full-conduction">Full Conduction (0 Missed)</option>
                <option value="has-deductions">Has Absence Deductions</option>
              </select>
            </div>
          </div>
        </div>
      </Card>

      {/* Ledger Table */}
      <Card className="overflow-hidden border-line/60">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-surface-muted/40 border-b border-line text-xs font-semibold text-ink-muted uppercase">
                <th className="py-3 px-4">Faculty Member</th>
                <th className="py-3 px-4">Pay Model & Base</th>
                <th className="py-3 px-4">Conducted vs Scheduled</th>
                <th className="py-3 px-4">Absence Deductions</th>
                <th className="py-3 px-4">Net Payout</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/40">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-ink-muted">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    <span>Loading payroll records...</span>
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-ink-muted">
                    <CreditCard className="w-10 h-10 mx-auto mb-2 text-ink-muted/40" />
                    <p className="font-semibold text-ink">No matching payroll records</p>
                    <p className="text-xs text-ink-muted mt-1">
                      {searchQuery
                        ? 'Try clearing the search query or adjusting your filters.'
                        : 'Click "Compute Payroll" above to dynamically evaluate timetable and attendance conduction.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => {
                  const teacher = r.teacherId || {};
                  const conducted = r.attendanceSummary?.lecturesConducted || 0;
                  const scheduled = r.attendanceSummary?.totalLecturesScheduled || 0;
                  const excused = r.attendanceSummary?.excusedAbsences || 0;
                  const unapproved = r.attendanceSummary?.unapprovedAbsences || 0;
                  const isPerLecture = r.payModel === 'per_lecture';

                  return (
                    <tr key={r._id} className="hover:bg-surface-muted/20 transition">
                      {/* 1. Faculty Details */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-ink flex items-center gap-1.5">
                          {teacher.name || 'Faculty Member'}
                          {teacher.department && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-surface-muted text-ink-muted border border-line">
                              {teacher.department}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-ink-muted">{teacher.email}</div>
                      </td>

                      {/* 2. Base & Allowances */}
                      <td className="py-3 px-4 font-mono text-xs">
                        <div className="font-bold text-ink">
                          {isPerLecture ? (
                            <span className="text-indigo-600">Per-Lecture (₹{r.perLectureRate || 1200}/slot)</span>
                          ) : (
                            <span>Base: ₹{r.baseSalary?.toLocaleString()}</span>
                          )}
                        </div>
                        <div className="text-[11px] text-ink-muted">Gross: ₹{r.grossSalary?.toLocaleString()}</div>
                      </td>

                      {/* 3. Conducted vs Scheduled with Audit Click */}
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleOpenConductionAudit(teacher)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-emerald-600 font-extrabold text-sm group-hover:underline">
                              {conducted}
                            </span>
                            <span className="text-xs text-ink-muted">/ {scheduled} Lectures</span>
                            <Eye className="w-3.5 h-3.5 text-primary opacity-0 group-hover:opacity-100 transition" />
                          </div>
                          {excused > 0 && (
                            <div className="text-[10px] text-amber-600 font-medium">
                              +{excused} leave day(s) excused
                            </div>
                          )}
                        </button>
                      </td>

                      {/* 4. Absence Deductions */}
                      <td className="py-3 px-4 text-xs font-mono">
                        {r.deductions?.unapprovedAbsenceDeductions > 0 ? (
                          <div className="text-rose-600 font-bold">
                            -₹{r.deductions.unapprovedAbsenceDeductions.toLocaleString()}
                            <div className="text-[10px] text-rose-500 font-normal">
                              ({unapproved} unapproved absence{unapproved > 1 ? 's' : ''})
                            </div>
                          </div>
                        ) : (
                          <span className="text-emerald-600 font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Full Attendance
                          </span>
                        )}
                      </td>

                      {/* 5. Net Payout */}
                      <td className="py-3 px-4 font-mono text-sm font-extrabold text-primary">
                        ₹{r.netSalary?.toLocaleString()}
                      </td>

                      {/* 6. Payment Status */}
                      <td className="py-3 px-4">
                        <Badge
                          variant={r.paymentStatus === 'paid' ? 'success' : 'primary'}
                          className="capitalize text-xs font-semibold"
                        >
                          {r.paymentStatus}
                        </Badge>
                      </td>

                      {/* 7. Action Buttons */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title="Audit Lecture Conduction"
                            onClick={() => handleOpenConductionAudit(teacher)}
                            className="p-1.5 rounded-lg border border-line hover:bg-surface-muted text-ink-muted hover:text-ink transition cursor-pointer"
                          >
                            <FileText className="w-4 h-4 text-primary" />
                          </button>
                          <button
                            type="button"
                            title="Configure Salary Structure"
                            onClick={() => handleOpenSalaryConfig(teacher)}
                            className="p-1.5 rounded-lg border border-line hover:bg-surface-muted text-ink-muted hover:text-ink transition cursor-pointer"
                          >
                            <Settings className="w-4 h-4 text-ink" />
                          </button>
                          {r.paymentStatus === 'paid' ? (
                            <span className="text-xs text-emerald-600 font-medium flex items-center gap-1 ml-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Disbursed
                            </span>
                          ) : (
                            <Button
                              size="sm"
                              variant="primary"
                              loading={markingId === r._id}
                              onClick={() => handleMarkPaid(r._id)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs cursor-pointer shadow-xs ml-1"
                            >
                              Disburse
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* MODAL 1: Configure Faculty Compensation Structure */}
      <Modal
        isOpen={salaryModalOpen}
        onClose={() => setSalaryModalOpen(false)}
        title={`Salary Structure — ${selectedTeacherForSalary?.name || 'Faculty Member'}`}
        subtitle="Configure individual base pay, allowances, deductions, and per-lecture rate."
        size="lg"
      >
        <form onSubmit={handleSaveSalaryConfig} className="space-y-4 text-sm">
          {/* Pay Model Selection */}
          <div className="grid grid-cols-2 gap-3">
            <label
              className={`p-3 rounded-xl border cursor-pointer flex flex-col gap-1 transition ${
                salaryForm.payModel === 'monthly'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-line bg-surface text-ink hover:bg-surface-muted'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span>Monthly Salaried</span>
                <input
                  type="radio"
                  name="payModel"
                  value="monthly"
                  checked={salaryForm.payModel === 'monthly'}
                  onChange={() => setSalaryForm((p) => ({ ...p, payModel: 'monthly' }))}
                  className="accent-primary"
                />
              </div>
              <span className="text-xs text-ink-muted">Fixed monthly base salary with allowances & absence penalties</span>
            </label>

            <label
              className={`p-3 rounded-xl border cursor-pointer flex flex-col gap-1 transition ${
                salaryForm.payModel === 'per_lecture'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-line bg-surface text-ink hover:bg-surface-muted'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span>Per-Lecture Conduction</span>
                <input
                  type="radio"
                  name="payModel"
                  value="per_lecture"
                  checked={salaryForm.payModel === 'per_lecture'}
                  onChange={() => setSalaryForm((p) => ({ ...p, payModel: 'per_lecture' }))}
                  className="accent-primary"
                />
              </div>
              <span className="text-xs text-ink-muted">Paid per verified conducted lecture (Adjunct / Guest Faculty)</span>
            </label>
          </div>

          {/* Base Pay or Per-Lecture Rate */}
          {salaryForm.payModel === 'monthly' ? (
            <div>
              <label className="block text-xs font-semibold text-ink-muted uppercase">Base Salary (₹/month)</label>
              <input
                type="number"
                value={salaryForm.baseSalary}
                onChange={(e) => setSalaryForm((p) => ({ ...p, baseSalary: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 bg-surface border border-line rounded-xl text-ink font-mono focus:outline-none focus:border-primary"
                required
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-ink-muted uppercase">Per-Lecture Rate (₹/conducted class)</label>
              <input
                type="number"
                value={salaryForm.perLectureRate}
                onChange={(e) => setSalaryForm((p) => ({ ...p, perLectureRate: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 bg-surface border border-line rounded-xl text-ink font-mono focus:outline-none focus:border-primary"
                required
              />
            </div>
          )}

          {/* Allowances Section */}
          <div className="border-t border-line/60 pt-3">
            <p className="text-xs font-bold text-ink mb-2">Monthly Allowances</p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-ink-muted font-medium">HRA (₹)</label>
                <input
                  type="number"
                  value={salaryForm.allowances.hra}
                  onChange={(e) =>
                    setSalaryForm((p) => ({ ...p, allowances: { ...p.allowances, hra: Number(e.target.value) } }))
                  }
                  className="w-full mt-1 px-3 py-1.5 bg-surface border border-line rounded-lg text-ink font-mono focus:outline-none focus:border-primary text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-ink-muted font-medium">Dearness (DA) (₹)</label>
                <input
                  type="number"
                  value={salaryForm.allowances.da}
                  onChange={(e) =>
                    setSalaryForm((p) => ({ ...p, allowances: { ...p.allowances, da: Number(e.target.value) } }))
                  }
                  className="w-full mt-1 px-3 py-1.5 bg-surface border border-line rounded-lg text-ink font-mono focus:outline-none focus:border-primary text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-ink-muted font-medium">Special Allowance (₹)</label>
                <input
                  type="number"
                  value={salaryForm.allowances.special}
                  onChange={(e) =>
                    setSalaryForm((p) => ({ ...p, allowances: { ...p.allowances, special: Number(e.target.value) } }))
                  }
                  className="w-full mt-1 px-3 py-1.5 bg-surface border border-line rounded-lg text-ink font-mono focus:outline-none focus:border-primary text-xs"
                />
              </div>
            </div>
          </div>

          {/* Deductions & Absence Penalties */}
          <div className="border-t border-line/60 pt-3">
            <p className="text-xs font-bold text-ink mb-2">Deductions & Absence Penalty Policy</p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-ink-muted font-medium">PF (₹)</label>
                <input
                  type="number"
                  value={salaryForm.deductions.pf}
                  onChange={(e) =>
                    setSalaryForm((p) => ({ ...p, deductions: { ...p.deductions, pf: Number(e.target.value) } }))
                  }
                  className="w-full mt-1 px-3 py-1.5 bg-surface border border-line rounded-lg text-ink font-mono focus:outline-none focus:border-primary text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-ink-muted font-medium">Income Tax (TDS) (₹)</label>
                <input
                  type="number"
                  value={salaryForm.deductions.tax}
                  onChange={(e) =>
                    setSalaryForm((p) => ({ ...p, deductions: { ...p.deductions, tax: Number(e.target.value) } }))
                  }
                  className="w-full mt-1 px-3 py-1.5 bg-surface border border-line rounded-lg text-ink font-mono focus:outline-none focus:border-primary text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-rose-600 font-medium">Missed Slot Penalty (₹/class)</label>
                <input
                  type="number"
                  value={salaryForm.deductions.penaltyPerAbsence}
                  onChange={(e) =>
                    setSalaryForm((p) => ({
                      ...p,
                      deductions: { ...p.deductions, penaltyPerAbsence: Number(e.target.value) },
                    }))
                  }
                  className="w-full mt-1 px-3 py-1.5 bg-surface border border-rose-300 rounded-lg text-rose-700 font-mono focus:outline-none focus:border-rose-500 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-line">
            <Button variant="outline" type="button" onClick={() => setSalaryModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={savingSalary} className="bg-primary text-white">
              Save Compensation Profile
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: Admin-Only Conduction Audit Sheet */}
      <Modal
        isOpen={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
        title={`Conduction Audit Sheet — ${auditData?.teacher?.name || 'Faculty Member'}`}
        subtitle={`Strictly Admin View · Genuine lecture sessions and verified attendance quorums for ${month}/${year}.`}
        size="xl"
      >
        {auditLoading ? (
          <div className="py-12 text-center text-ink-muted">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-primary" />
            <p className="text-sm">Generating comprehensive conduction audit...</p>
          </div>
        ) : !auditData ? (
          <div className="py-8 text-center text-ink-muted">
            <p>No audit data available</p>
          </div>
        ) : (
          <div className="space-y-5 text-sm">
            {/* Faculty Conduction Stats Banner */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-surface-muted/40 rounded-xl border border-line">
              <div>
                <p className="text-xs text-ink-muted uppercase font-semibold">Total Verified Sessions</p>
                <p className="text-2xl font-extrabold text-emerald-600 mt-0.5">
                  {auditData.totalSessionsConducted} Classes Conducted
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted uppercase font-semibold">Faculty Email & Dept</p>
                <p className="text-sm font-bold text-ink mt-1">{auditData.teacher?.email}</p>
                <p className="text-xs text-ink-muted">{auditData.teacher?.department || 'Department Staff'}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted uppercase font-semibold">Approved Leave Days</p>
                <p className="text-sm font-bold text-amber-600 mt-1">
                  {auditData.approvedLeaves?.length || 0} Request(s) Excused
                </p>
              </div>
            </div>

            {/* List of Unique Verified Class Sessions */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold text-ink uppercase tracking-wide flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Verified Class Sessions ({auditData.sessions?.length || 0})
                </p>
                <span className="text-[11px] text-ink-muted">Logged with unique classSessionId</span>
              </div>

              {auditData.sessions?.length === 0 ? (
                <div className="p-6 text-center text-ink-muted border border-dashed border-line rounded-xl">
                  <AlertTriangle className="w-8 h-8 mx-auto mb-1 text-amber-500" />
                  <p className="font-semibold text-ink">Zero Conducted Sessions in this Calendar Month</p>
                  <p className="text-xs mt-1">Faculty has not marked attendance for any class sessions in {month}/{year}.</p>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-80 border border-line rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-surface-muted/60 border-b border-line text-ink-muted font-semibold">
                        <th className="py-2.5 px-3">Date & Day</th>
                        <th className="py-2.5 px-3">Subject & Section</th>
                        <th className="py-2.5 px-3">Slot / Room</th>
                        <th className="py-2.5 px-3">Quorum / Attendance</th>
                        <th className="py-2.5 px-3 text-right">Verification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/40">
                      {auditData.sessions.map((s, idx) => (
                        <tr key={s.classSessionId || idx} className="hover:bg-surface-muted/20">
                          <td className="py-2 px-3">
                            <div className="font-bold text-ink">
                              {new Date(s.date).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </div>
                            <div className="text-[10px] text-ink-muted">{s.day}</div>
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-ink">{s.subjectName}</div>
                            <div className="text-[10px] text-ink-muted">
                              {s.subjectCode} · Section {s.section}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <div>{s.startTime} - {s.endTime}</div>
                            {s.room && <div className="text-[10px] text-ink-muted">Room: {s.room}</div>}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-bold text-emerald-600">{s.presentCount} Present</span> /{' '}
                            {s.totalEnrolled} Enrolled
                            {s.absentCount > 0 && (
                              <span className="text-[10px] text-rose-500 ml-1">({s.absentCount} abs)</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                              <CheckCircle2 className="w-3 h-3" /> Biometric Quorum Met
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Approved Leave Exemptions Breakdown */}
            {auditData.approvedLeaves?.length > 0 && (
              <div className="border-t border-line/60 pt-3">
                <p className="text-xs font-bold text-ink uppercase tracking-wide mb-2 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-amber-500" />
                  Approved Leave Exemptions ({auditData.approvedLeaves.length})
                </p>
                <div className="space-y-2">
                  {auditData.approvedLeaves.map((l, idx) => (
                    <div
                      key={l._id || idx}
                      className="p-3 bg-amber-500/5 border border-amber-500/20 rounded-xl flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-ink">
                          {new Date(l.fromDate).toLocaleDateString()} — {new Date(l.toDate).toLocaleDateString()}
                        </div>
                        <div className="text-ink-muted capitalize">
                          Type: {l.leaveType} · Reason: {l.reason}
                        </div>
                      </div>
                      <Badge variant="warning" className="text-[10px]">
                        Exempt from Payroll Deduction
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* MODAL 3: Import Biometric Punch Logs */}
      <Modal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Import Biometric Punch Logs (Gate 1 Presence)"
        subtitle="Upload or paste daily biometric punch records to establish physical campus presence."
        size="md"
      >
        <div className="space-y-3 text-sm">
          <p className="text-xs text-ink-muted">
            Format: One punch entry per line in CSV format:
            <code className="block mt-1 p-2 bg-surface-muted rounded text-[11px] font-mono text-ink">
              facultyIdOrEmail, YYYY-MM-DD, HH:MM AM/PM, gateName
            </code>
          </p>
          <textarea
            rows={6}
            placeholder={`vihaan.gupta@institution.edu, 2026-11-04, 08:45 AM, Main Gate Kiosk\nrashmi.verma@institution.edu, 2026-11-04, 08:52 AM, North Campus Gate`}
            value={punchCsvText}
            onChange={(e) => setPunchCsvText(e.target.value)}
            className="w-full p-3 bg-surface border border-line rounded-xl font-mono text-xs text-ink focus:outline-none focus:border-primary"
          />
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
            <Button variant="outline" onClick={() => setImportModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={importingPunches}
              onClick={handleImportBiometricPunches}
              className="bg-primary text-white"
            >
              Process Punch Logs
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
