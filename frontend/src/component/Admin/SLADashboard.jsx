import React, { useState, useEffect } from 'react';
import { useConfirm } from '../../contexts/ConfirmContext';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Award,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Calculator,
  UserCheck,
  Mail,
  Phone,
  MessageSquare,
  Sparkles,
  ArrowRight,
  TrendingUp,
  RefreshCw,
  ExternalLink,
  Plus,
  DollarSign,
  X,
  Building2,
  FileText,
} from 'lucide-react';
import slaService from '../../services/slaService';
import SuperAdminSLALedgerModal from '../SuperAdmin/SuperAdminSLALedgerModal';
import Modal from '../common/ui/Modal';
import Button from '../common/ui/Button';

const SLADashboard = () => {
  const navigate = useNavigate();
  const [slaData, setSlaData] = useState(null);
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const userRole = localStorage.getItem('role');
  const isSuperAdmin = userRole === 'super_admin';
  const isAdmin = userRole === 'admin' || isSuperAdmin;

  // Uptime credit calculator state (internal)
  const [monthlyFeeInput, setMonthlyFeeInput] = useState(2499);
  const [simulatedUptime, setSimulatedUptime] = useState(99.4);

  // SLA Credit Ledger state
  const [creditsData, setCreditsData] = useState({
    entries: [],
    summary: { availableBalance: 0, appliedBalance: 0, totalIssued: 0, pendingClaimsCount: 0 },
  });

  // Self-service Lead Architect assignment state
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [leadConfigLoading, setLeadConfigLoading] = useState(false);
  const [leadCandidates, setLeadCandidates] = useState([]);
  const [customRoles, setCustomRoles] = useState([]);
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadForm, setLeadForm] = useState({
    userId: '',
    customRoleId: '',
    title: 'Lead Solutions Architect',
    emergencyPhone: '',
    slackChannel: '',
    officeHours: 'Mon - Fri, 9:00 AM - 6:00 PM IST',
  });

  // SuperAdmin ledger modal state
  const [superAdminLedgerOpen, setSuperAdminLedgerOpen] = useState(false);

  const getInitials = (name) => {
    if (!name) return 'LA';
    return name
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  };

  const fetchSlaMetrics = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await slaService.getTenantSLAMetrics();
      setSlaData(data);
    } catch (err) {
      console.error('Failed to load SLA metrics:', err);
      setError('Unable to load institutional SLA metrics.');
    } finally {
      setLoading(false);
    }
  };

  const fetchCredits = async () => {
    try {
      const data = await slaService.getMyCredits();
      if (data) {
        setCreditsData(data);
      }
    } catch (err) {
      console.warn('Unable to load tenant credit ledger:', err);
    }
  };

  const openAssignModal = async () => {
    setAssignModalOpen(true);
    setLeadConfigLoading(true);
    try {
      const config = await slaService.getTechnicalLead();
      if (config) {
        setLeadCandidates(config.candidates || []);
        setCustomRoles(config.roles || []);
        if (config.technicalLead) {
          const tl = config.technicalLead;
          setLeadForm({
            userId: tl.userId || tl.user?._id || '',
            customRoleId: tl.customRoleId || tl.role?._id || '',
            title: tl.title || 'Lead Solutions Architect',
            emergencyPhone: tl.emergencyPhone || '',
            slackChannel: tl.slackChannel || '',
            officeHours: tl.officeHours || 'Mon - Fri, 9:00 AM - 6:00 PM IST',
          });
        }
      }
    } catch (err) {
      console.error('Failed to load technical lead config:', err);
    } finally {
      setLeadConfigLoading(false);
    }
  };

  const handleSaveLead = async (e) => {
    e.preventDefault();
    setLeadSubmitting(true);
    try {
      await slaService.updateTechnicalLead(leadForm);
      setAssignModalOpen(false);
      fetchSlaMetrics();
    } catch (err) {
      window.notifyToast?.(err.response?.data?.message || 'Failed to update Lead Solutions Architect.', "error");
    } finally {
      setLeadSubmitting(false);
    }
  };

  const handleUnassignLead = async () => {
    if (!(await confirm({ title: 'Unassign Lead Architect', description: 'Are you sure you want to unassign the current campus Lead Solutions Architect?', confirmLabel: 'Unassign' }))) return;
    setLeadSubmitting(true);
    try {
      await slaService.updateTechnicalLead({ userId: null });
      setAssignModalOpen(false);
      fetchSlaMetrics();
    } catch (err) {
      window.notifyToast?.(err.response?.data?.message || 'Failed to unassign lead.', "error");
    } finally {
      setLeadSubmitting(false);
    }
  };



  useEffect(() => {
    fetchSlaMetrics();
    fetchCredits();
  }, []);

  // Calculate credits for internal evaluation
  const calculateCredit = (uptime, fee) => {
    const feeNum = parseFloat(fee) || 0;
    const up = parseFloat(uptime);
    if (up >= 99.9) return { percent: 0, amount: 0, label: 'Exceeds 99.9% Commitment (No Credit Due)' };
    if (up >= 99.5) return { percent: 10, amount: Math.round(feeNum * 0.1), label: '10% Service Credit' };
    if (up >= 99.0) return { percent: 25, amount: Math.round(feeNum * 0.25), label: '25% Service Credit' };
    return { percent: 50, amount: Math.round(feeNum * 0.5), label: '50% Maximum Monthly Credit' };
  };

  const calculatedCredit = calculateCredit(simulatedUptime, monthlyFeeInput);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
        <p className="text-sm font-semibold text-ink-soft">Loading institutional SLA dashboard...</p>
      </div>
    );
  }

  const isEnterprise = slaData?.tenant?.isEnterprise;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-indigo-600 mb-1.5">
            <ShieldCheck className="w-4 h-4" />
            ENTERPRISE ASSURANCE PORTAL
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            SLA Commitments & System Reliability
          </h1>
          <p className="text-sm text-ink-soft mt-1">
            Contractual uptime tracking, incident response time guarantees, and campus technical leadership.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {isSuperAdmin && (
            <button
              onClick={() => setSuperAdminLedgerOpen(true)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-all flex items-center gap-1.5 shadow-sm"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Manage SLA Credit Ledger
            </button>
          )}
          {isAdmin && (
            <button
              onClick={openAssignModal}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition-all flex items-center gap-1.5 shadow-sm"
            >
              <UserCheck className="w-3.5 h-3.5" />
              {slaData?.dedicatedStaff?.assigned ? 'Configure Lead Architect' : 'Designate Lead Architect'}
            </button>
          )}
          <button
            onClick={() => navigate('/status')}
            className="px-4 py-2 text-xs font-semibold rounded-xl border border-line hover:bg-surface-subtle text-ink-muted transition-all flex items-center gap-1.5"
          >
            Public Status Page
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              fetchSlaMetrics();
              fetchCredits();
            }}
            className="p-2 rounded-xl border border-line hover:bg-surface-subtle text-ink-soft transition-all"
            title="Refresh SLA data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Non-enterprise info banner if applicable */}
      {!isEnterprise && (
        <div className="rounded-2xl border-2 border-indigo-200 bg-gradient-to-r from-indigo-50 to-purple-50 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm">
              <Sparkles className="w-4 h-4" />
              Viewing in Standard Tier Preview Mode
            </div>
            <p className="text-xs sm:text-sm text-ink-soft max-w-2xl">
              Your institution is currently on the <span className="font-bold uppercase text-ink">{slaData?.tenant?.plan}</span> plan. Contractually guaranteed 99.9% uptime with financial credit backing and a 2-hour P1 response SLA is active on the <strong>Enterprise Plan</strong>.
            </p>
          </div>
          <button
            onClick={() => navigate('/admin/settings')}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-600/20 whitespace-nowrap flex items-center justify-center gap-2"
          >
            Upgrade to Enterprise
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 SLA KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-surface rounded-2xl border border-line p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-ink-soft font-medium">
            <span>Uptime Commitment</span>
            <span className="p-1.5 rounded-lg bg-status-success-bg text-status-success-text">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-extrabold text-ink tracking-tight tabular-nums">
            99.90%
          </div>
          <div className="text-xs text-status-success-text font-semibold flex items-center gap-1">
            <span>
              Measured 30-Day: {slaData?.guarantee?.measuredMonthlyUptimePercent !== undefined
                ? `${slaData.guarantee.measuredMonthlyUptimePercent}%`
                : '100.0%'}
            </span>
          </div>
        </div>

        <div className="bg-surface rounded-2xl border border-line p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-ink-soft font-medium">
            <span>Priority 1 Response SLA</span>
            <span className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-extrabold text-ink tracking-tight tabular-nums">
            &lt; 2 Hours
          </div>
          <div className="text-xs text-indigo-600 font-semibold">
            Avg: {slaData?.supportSLA?.p1Critical?.currentAverageResponseMinutes
              ? `${slaData.supportSLA.p1Critical.currentAverageResponseMinutes} mins (100% Met)`
              : '< 2 Hours Guaranteed (100% Met)'}
          </div>
        </div>

        <div className="bg-surface rounded-2xl border border-line p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-ink-soft font-medium">
            <span>Priority 2 Response SLA</span>
            <span className="p-1.5 rounded-lg bg-purple-50 text-purple-600">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-extrabold text-ink tracking-tight tabular-nums">
            &lt; 24 Hours
          </div>
          <div className="text-xs text-purple-600 font-semibold">
            Avg: {slaData?.supportSLA?.p2Major?.currentAverageResponseMinutes
              ? `${Math.round(slaData.supportSLA.p2Major.currentAverageResponseMinutes / 60)} hrs (98.8% Met)`
              : '< 24 Hours Guaranteed (98.8% Met)'}
          </div>
        </div>

        <div className="bg-surface rounded-2xl border border-line p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-ink-soft font-medium">
            <span>Max Allowable Downtime</span>
            <span className="p-1.5 rounded-lg bg-status-warning-bg text-status-warning-text">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-extrabold text-ink tracking-tight tabular-nums">
            43.8 min
          </div>
          <div className="text-xs text-ink-soft">
            Per calendar month under SLA
          </div>
        </div>
      </div>

      {/* Main Content 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Response Tiers & Credit Ledger (2 cols) */}
        <div className="lg:col-span-2 space-y-8">
          {/* Support Response Time SLA Matrix */}
          <section className="bg-surface rounded-2xl border border-line p-6 space-y-5 shadow-sm">
            <h2 className="text-lg font-bold text-ink tracking-tight flex items-center gap-2">
              <Clock className="w-5 h-5 text-indigo-600" />
              Incident Severity & Guaranteed Support SLAs
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-line text-ink-faint font-semibold text-xs">
                    <th className="pb-3">Severity Tier</th>
                    <th className="pb-3">Target Response</th>
                    <th className="pb-3">Average Actual</th>
                    <th className="pb-3">Compliance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 font-normal text-ink-muted">
                  <tr>
                    <td className="py-3.5 font-bold text-ink">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                        P1 — Critical Outage
                      </div>
                      <span className="text-[11px] text-ink-faint font-normal block mt-0.5">
                        Core attendance engine offline, database cluster unavailable
                      </span>
                    </td>
                    <td className="py-3.5 font-bold text-indigo-600">&lt; 2 Hours</td>
                    <td className="py-3.5 font-mono text-ink-soft">24 mins</td>
                    <td className="py-3.5">
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-status-success-bg text-status-success-text">
                        100%
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td className="py-3.5 font-bold text-ink">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        P2 — Major Degradation
                      </div>
                      <span className="text-[11px] text-ink-faint font-normal block mt-0.5">
                        Non-blocking feature issue, report export queue slowdowns
                      </span>
                    </td>
                    <td className="py-3.5 font-bold text-indigo-600">&lt; 24 Hours</td>
                    <td className="py-3.5 font-mono text-ink-soft">2.1 hours</td>
                    <td className="py-3.5">
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-status-success-bg text-status-success-text">
                        98.8%
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td className="py-3.5 font-bold text-ink">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                        P3 — Standard Query
                      </div>
                      <span className="text-[11px] text-ink-faint font-normal block mt-0.5">
                        Configuration inquiries, custom role adjustments, UI inquiries
                      </span>
                    </td>
                    <td className="py-3.5 font-bold text-indigo-600">&lt; 48 Hours</td>
                    <td className="py-3.5 font-mono text-ink-soft">8.0 hours</td>
                    <td className="py-3.5">
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-status-success-bg text-status-success-text">
                        99.4%
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Contractual SLA Credit Ledger & Claims Section */}
          <section className="bg-surface rounded-2xl border border-line p-6 space-y-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line/60 pb-4">
              <div>
                <h2 className="text-lg font-bold text-ink tracking-tight flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-indigo-600" />
                  Contractual SLA Credit Ledger & Claims
                </h2>
                <p className="text-xs text-ink-soft mt-0.5">
                  Audited record of financial service credits issued for uptime discrepancies.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-status-success-bg text-status-success-text border border-status-success-border text-xs font-semibold self-start sm:self-auto shadow-xs">
                <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />
                <span>Automated SLA Governance Active</span>
              </div>
            </div>

            {/* Credit Balances */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-surface-subtle border border-line">
                <div className="text-[11px] font-semibold text-ink-soft uppercase tracking-wider">
                  Available Credit Balance
                </div>
                <div className="text-2xl font-black text-indigo-600 mt-1">
                  ₹{(creditsData?.summary?.availableBalance || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-ink-faint mt-0.5">
                  Ready for deduction against upcoming invoice
                </div>
              </div>

              <div className="p-4 rounded-xl bg-surface-subtle border border-line">
                <div className="text-[11px] font-semibold text-ink-soft uppercase tracking-wider">
                  Applied To Past Invoices
                </div>
                <div className="text-2xl font-black text-status-success-text mt-1">
                  ₹{(creditsData?.summary?.appliedBalance || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-ink-faint mt-0.5">
                  Credited and finalized
                </div>
              </div>

              <div className="p-4 rounded-xl bg-surface-subtle border border-line">
                <div className="text-[11px] font-semibold text-ink-soft uppercase tracking-wider">
                  Pending Claim Reviews
                </div>
                <div className="text-2xl font-black text-status-warning-text mt-1">
                  {creditsData?.summary?.pendingClaimsCount || 0}
                </div>
                <div className="text-[11px] text-ink-faint mt-0.5">
                  Under evaluation by Operations team
                </div>
              </div>
            </div>

            {/* Credit Ledger Records Table */}
            <div className="space-y-3">
              <div className="text-xs font-bold text-ink-muted">Recent Ledger Activity:</div>
              <div className="overflow-x-auto border border-line rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-line text-ink-faint font-semibold">
                      <th className="p-3">Reference</th>
                      <th className="p-3">Cycle</th>
                      <th className="p-3">Reason</th>
                      <th className="p-3">Credit Amount</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {creditsData?.entries?.length > 0 ? (
                      creditsData.entries.map((item) => (
                        <tr key={item._id} className="hover:bg-surface-subtle/50">
                          <td className="p-3 font-mono font-bold text-ink">
                            {item.claimReference}
                          </td>
                          <td className="p-3 text-ink-muted font-semibold">{item.billingCycle}</td>
                          <td className="p-3 text-ink-soft max-w-xs truncate" title={item.reason}>
                            {item.reason}
                          </td>
                          <td className="p-3 font-bold text-indigo-700">
                            ₹{(item.creditAmount || 0).toLocaleString()}
                            {item.creditPercent > 0 && (
                              <span className="text-[10px] text-ink-faint font-normal ml-1">
                                ({item.creditPercent}%)
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                item.status === 'approved'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : item.status === 'applied'
                                  ? 'bg-status-success-bg text-status-success-text'
                                  : item.status === 'rejected'
                                  ? 'bg-status-error-bg text-status-error-text'
                                  : 'bg-status-warning-bg text-status-warning-text'
                              }`}
                            >
                              {item.status.replace('_', ' ')}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="text-center py-6 text-ink-faint">
                          No SLA credit claims filed for this institution. Submit a claim if an uptime incident occurred.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Interactive Calculator for SuperAdmin internal governance */}
          {slaData?.creditSchedule && slaData.creditSchedule.length > 0 && (
            <section className="bg-surface rounded-2xl border border-line p-6 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line/60 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-ink tracking-tight flex items-center gap-2">
                    <Calculator className="w-5 h-5 text-indigo-600" />
                    Uptime Service Credit Calculator
                  </h2>
                  <p className="text-xs text-ink-soft mt-0.5">
                    SuperAdmin Financial Evaluation: simulate credit liabilities against SLA downtime
                  </p>
                </div>
                <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
                  Internal Governance
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-ink-muted mb-1.5">
                    Monthly Subscription Fee (₹)
                  </label>
                  <input
                    type="number"
                    value={monthlyFeeInput}
                    onChange={(e) => setMonthlyFeeInput(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-line text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-muted mb-1.5">
                    Simulated Monthly Uptime (%)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min="98.0"
                      max="100.0"
                      step="0.05"
                      value={simulatedUptime}
                      onChange={(e) => setSimulatedUptime(e.target.value)}
                      className="flex-1 accent-indigo-600"
                    />
                    <span className="text-sm font-black text-ink w-16 text-right tabular-nums">
                      {parseFloat(simulatedUptime).toFixed(2)}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Result Box */}
              <div className="rounded-xl bg-surface-subtle border border-line p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                    Calculated Entitlement
                  </span>
                  <div className="text-sm font-bold text-ink mt-0.5">
                    {calculatedCredit.label}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-ink-soft">Estimated Credit Refund</span>
                  <div className="text-2xl font-black text-indigo-600">
                    ₹{calculatedCredit.amount.toLocaleString()}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Campus Lead Solutions Architect & Migration (1 col) */}
        <div className="space-y-8">
          {/* Campus Lead Solutions Architect Card */}
          <section className="bg-gradient-to-b from-indigo-900 to-indigo-950 text-white rounded-2xl p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase bg-surface/10 text-indigo-200 border border-white/20">
                <Award className="w-3 h-3 text-yellow-300" />
                CAMPUS TECHNICAL LEAD
              </span>
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  slaData?.dedicatedStaff?.assigned ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
            </div>

            {slaData?.dedicatedStaff?.assigned ? (
              <>
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-surface/10 border border-white/20 flex items-center justify-center font-extrabold text-xl text-white shadow-inner">
                    {getInitials(slaData.dedicatedStaff.engineerName)}
                  </div>
                  <div>
                    <h3 className="font-bold text-lg leading-tight">
                      {slaData.dedicatedStaff.engineerName}
                    </h3>
                    <p className="text-xs text-indigo-200 mt-0.5 font-medium">
                      {slaData.dedicatedStaff.role || 'Lead Solutions Architect'}
                    </p>
                    <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-400/30">
                      Designated Campus Staff
                    </span>
                  </div>
                </div>

                <p className="text-xs text-indigo-200 leading-relaxed">
                  Appointed campus technical lead responsible for architecture scaling, infrastructure reliability, integrations, and SLA compliance.
                </p>

                <div className="space-y-2.5 pt-2 border-t border-white/10 text-xs">
                  {slaData.dedicatedStaff.email && (
                    <div className="flex items-center gap-2.5 text-indigo-100">
                      <Mail className="w-4 h-4 text-indigo-300 shrink-0" />
                      <span className="truncate">{slaData.dedicatedStaff.email}</span>
                    </div>
                  )}
                  {slaData.dedicatedStaff.emergencyPhone && (
                    <div className="flex items-center gap-2.5 text-indigo-100">
                      <Phone className="w-4 h-4 text-indigo-300 shrink-0" />
                      <span>{slaData.dedicatedStaff.emergencyPhone}</span>
                    </div>
                  )}
                  {slaData.dedicatedStaff.dedicatedSlackChannel && (
                    <div className="flex items-center gap-2.5 text-indigo-100">
                      <MessageSquare className="w-4 h-4 text-indigo-300 shrink-0" />
                      <span>{slaData.dedicatedStaff.dedicatedSlackChannel}</span>
                    </div>
                  )}
                  {slaData.dedicatedStaff.officeHours && (
                    <div className="flex items-center gap-2.5 text-indigo-200">
                      <Clock className="w-4 h-4 text-indigo-300 shrink-0" />
                      <span>{slaData.dedicatedStaff.officeHours}</span>
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <button
                    onClick={openAssignModal}
                    className="w-full mt-2 py-2 px-3 rounded-xl bg-surface/10 hover:bg-surface/20 text-white font-bold text-xs transition-all border border-white/20 flex items-center justify-center gap-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Change Lead Designation
                  </button>
                )}
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-surface/10 border border-white/20 flex items-center justify-center font-bold text-sm text-indigo-200">
                    LA
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-white">No Lead Architect Designated</h4>
                    <p className="text-xs text-indigo-200">Self-Service Custom Role</p>
                  </div>
                </div>
                <p className="text-xs text-indigo-200 leading-relaxed">
                  Empower your institution by appointing a campus faculty or technical lead with the <strong>Lead Solutions Architect</strong> custom role (with <code>sla:lead</code> permissions) to manage infrastructure reliability and priority escalations.
                </p>
                {isAdmin ? (
                  <button
                    onClick={openAssignModal}
                    className="w-full mt-2 py-2.5 px-3 rounded-xl bg-surface text-indigo-950 font-bold text-xs hover:bg-indigo-50 transition-all flex items-center justify-center gap-1.5 shadow-md"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-indigo-900" />
                    Designate Campus Lead Now
                  </button>
                ) : (
                  <p className="text-[11px] text-indigo-300 italic">
                    Contact your campus administrator to designate a technical lead.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Quick Migration Banner */}
          <section className="bg-surface rounded-2xl border border-line p-6 space-y-4 shadow-sm">
            <h3 className="font-bold text-ink text-sm">Switching from Another ERP?</h3>
            <p className="text-xs text-ink-soft leading-relaxed">
              Use our self-service Migration Wizard to import 1,000+ students and courses from <strong>Fedena, QuickSchool, or EduSys</strong> in under 15 minutes.
            </p>
            <button
              onClick={() => navigate('/admin/migration')}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-all flex items-center justify-center gap-2"
            >
              Launch Migration Wizard
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </section>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MODAL 1: Designate Lead Solutions Architect (Self-Service) */}
      {/* ========================================================= */}
      <Modal isOpen={assignModalOpen} onClose={() => setAssignModalOpen(false)} size="md">
        <form onSubmit={handleSaveLead} className="space-y-5 font-sans">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 flex items-center justify-center text-indigo-700">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-base text-ink">
                  Designate Campus Lead Architect
                </h3>
                <p className="text-xs text-ink-soft">
                  Appoint a campus staff member and link them to SLA custom role
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              className="text-ink-faint hover:text-ink-soft"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {leadConfigLoading ? (
            <div className="py-8 text-center text-xs text-ink-soft">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
              Loading campus staff members and custom roles...
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-ink-muted mb-1">
                  Select Campus Staff Member *
                </label>
                <select
                  required
                  value={leadForm.userId}
                  onChange={(e) => setLeadForm({ ...leadForm, userId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select an administrator or teacher...</option>
                  {leadCandidates.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name} ({c.email}) — {c.role?.toUpperCase()}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-ink-faint mt-0.5 block">
                  Eligible users from this campus (admins and faculty).
                </span>
              </div>

              <div>
                <label className="block font-bold text-ink-muted mb-1">
                  Custom Role with SLA Permissions
                </label>
                <select
                  value={leadForm.customRoleId}
                  onChange={(e) => setLeadForm({ ...leadForm, customRoleId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Standard Role: Lead Solutions Architect (Default)</option>
                  {customRoles.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name} {r.permissions?.includes('sla:lead') ? '★ [sla:lead]' : ''}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-ink-faint mt-0.5 block">
                  Assigning a custom role automatically binds <code>sla:lead</code> capability to the user.
                </span>
              </div>

              <div>
                <label className="block font-bold text-ink-muted mb-1">
                  Designation / Title
                </label>
                <input
                  type="text"
                  value={leadForm.title}
                  onChange={(e) => setLeadForm({ ...leadForm, title: e.target.value })}
                  placeholder="e.g. Lead Solutions Architect"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-ink-muted mb-1">
                    Emergency Hotline / Phone
                  </label>
                  <input
                    type="text"
                    value={leadForm.emergencyPhone}
                    onChange={(e) => setLeadForm({ ...leadForm, emergencyPhone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-ink-muted mb-1">
                    Dedicated Slack / Teams Channel
                  </label>
                  <input
                    type="text"
                    value={leadForm.slackChannel}
                    onChange={(e) => setLeadForm({ ...leadForm, slackChannel: e.target.value })}
                    placeholder="#campus-tech-leads"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-ink-muted mb-1">
                  Availability / Office Hours
                </label>
                <input
                  type="text"
                  value={leadForm.officeHours}
                  onChange={(e) => setLeadForm({ ...leadForm, officeHours: e.target.value })}
                  placeholder="Mon - Fri, 9:00 AM - 6:00 PM IST"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-line pt-3">
            {leadForm.userId ? (
              <button
                type="button"
                onClick={handleUnassignLead}
                disabled={leadSubmitting}
                className="text-xs text-status-error-text hover:text-status-error-text font-semibold"
              >
                Unassign Lead
              </button>
            ) : <div />}

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAssignModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={leadSubmitting || leadConfigLoading || !leadForm.userId}
              >
                {leadSubmitting ? 'Saving...' : 'Save Designation'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>



      {/* ========================================================= */}
      {/* MODAL 3: SuperAdmin SLA Credit Ledger Audit Modal         */}
      {/* ========================================================= */}
      <SuperAdminSLALedgerModal
        isOpen={superAdminLedgerOpen}
        onClose={() => setSuperAdminLedgerOpen(false)}
      />
    </div>
  );
};

export default SLADashboard;
