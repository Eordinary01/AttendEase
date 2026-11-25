// src/component/SuperAdmin/SuperAdminSLALedgerModal.jsx
import { useConfirm } from '../../contexts/ConfirmContext';
// SuperAdmin SLA Credit Ledger, Automated Governance & Outage Simulator
import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  Award,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Play,
  RefreshCw,
  Search,
  Filter,
  DollarSign,
  FileText,
  User,
  ArrowRight,
  Zap,
  Activity,
  Layers,
} from "lucide-react";
import Modal from "../common/ui/Modal";
import Button from "../common/ui/Button";
import slaService from "../../services/slaService";
import api from "../../utils/api";
import { logError } from "../../utils/logger";

export default function SuperAdminSLALedgerModal({ isOpen, onClose }) {
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState("ledger"); // "ledger" | "simulator"
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [actionSuccess, setActionSuccess] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [processingId, setProcessingId] = useState(null);
  const [sweepLoading, setSweepLoading] = useState(false);

  // Outage Simulator State
  const [simTenantId, setSimTenantId] = useState("");
  const [simTitle, setSimTitle] = useState("Simulated Database Latency Spike");
  const [simImpact, setSimImpact] = useState("critical");
  const [simMinutes, setSimMinutes] = useState(50);
  const [simIsMaintenance, setSimIsMaintenance] = useState(false);
  const [simComponents, setSimComponents] = useState(["api", "database"]);
  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState(null);

  const fetchLedger = async () => {
    setLoading(true);
    setActionError(null);
    try {
      const params = {};
      if (filterStatus !== "all") params.status = filterStatus;
      const data = await slaService.getLedger(params);
      setEntries(data?.entries || []);
    } catch (err) {
      logError("Fetch SLA Ledger", err);
      setActionError("Failed to load SLA credit ledger entries.");
    } finally {
      setLoading(false);
    }
  };

  const fetchTenants = async () => {
    try {
      const res = await api.get("/admin/super/tenants?limit=100");
      if (res.data?.success && res.data.data) {
        const list = Array.isArray(res.data.data)
          ? res.data.data
          : res.data.data.tenants || [];
        setTenants(list);
        // Pre-select demo tenant if available
        const demo = list.find((t) => t.isDemo || t.subdomain === "demo" || t.name?.includes("Demo"));
        if (demo && !simTenantId) {
          setSimTenantId(demo._id);
        } else if (list.length > 0 && !simTenantId) {
          setSimTenantId(list[0]._id);
        }
      }
    } catch (err) {
      logError("Fetch Tenants for SLA", err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchLedger();
      fetchTenants();
      setActionSuccess(null);
      setActionError(null);
    }
  }, [isOpen, filterStatus]);

  // Handle Monthly Batch Credit Sweep
  const handleRunMonthlySweep = async () => {
    if (!(await confirm({ title: "Run Monthly SLA Sweep", description: "Run the automated monthly SLA credit sweep? All approved credits for the active billing cycle will be marked 'applied' and tenant admins notified.", confirmLabel: "Run Sweep", confirmVariant: "primary" }))) {
      return;
    }
    setSweepLoading(true);
    setActionError(null);
    try {
      const result = await slaService.applyMonthlyCredits();
      setActionSuccess(`Monthly credit sweep executed successfully: ${result.applied} credit(s) applied totaling ₹${result.totalCredit.toLocaleString()}.`);
      fetchLedger();
    } catch (err) {
      logError("Monthly Credit Sweep", err);
      setActionError(err.response?.data?.message || "Failed to execute monthly credit sweep.");
    } finally {
      setSweepLoading(false);
    }
  };

  // Handle Outage Simulation
  const handleSimulateOutage = async (e) => {
    e.preventDefault();
    setSimulating(true);
    setActionError(null);
    setSimResult(null);

    try {
      const payload = {
        tenantId: simTenantId || null,
        title: simTitle,
        impact: simImpact,
        downtimeMinutes: Number(simMinutes) || 0,
        isMaintenance: simIsMaintenance,
        affectedComponents: simComponents,
      };

      const res = await slaService.simulateOutage(payload);
      setSimResult(res);
      setActionSuccess(`Outage simulated & resolved! Generated ₹${res.creditsCalculated} in automatic SLA credits.`);
      fetchLedger();
    } catch (err) {
      logError("Simulate Outage", err);
      setActionError(err.response?.data?.message || "Failed to simulate outage.");
    } finally {
      setSimulating(false);
    }
  };

  // Preset configuration helper
  const handleApplyPreset = (minutes, isMaint, title, impact) => {
    setSimMinutes(minutes);
    setSimIsMaintenance(isMaint);
    setSimTitle(title);
    setSimImpact(impact);
  };

  const filteredEntries = entries.filter((entry) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    const refMatch = entry.claimReference?.toLowerCase().includes(query);
    const tenantMatch =
      entry.tenantId?.name?.toLowerCase().includes(query) ||
      entry.tenantId?.subdomain?.toLowerCase().includes(query);
    const reasonMatch = entry.reason?.toLowerCase().includes(query);
    return refMatch || tenantMatch || reasonMatch;
  });

  const approvedSum = entries
    .filter((e) => e.status === "approved")
    .reduce((acc, cur) => acc + (cur.creditAmount || 0), 0);
  const appliedSum = entries
    .filter((e) => e.status === "applied")
    .reduce((acc, cur) => acc + (cur.creditAmount || 0), 0);

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="xl">
      <div className="space-y-6 max-h-[85vh] flex flex-col font-sans">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center text-indigo-700">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                SLA Automated Governance & Outage Simulator
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time contractual uptime verification, automated breach credits, and sandbox simulation.
              </p>
            </div>
          </div>

          {/* Tab Switcher */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl self-start sm:self-auto">
            <button
              onClick={() => setActiveTab("ledger")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                activeTab === "ledger"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Credit Ledger</span>
            </button>
            <button
              onClick={() => setActiveTab("simulator")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                activeTab === "simulator"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Outage Simulator</span>
            </button>
          </div>
        </div>

        {/* Notifications */}
        {actionSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{actionSuccess}</span>
            </div>
            <button
              onClick={() => setActionSuccess(null)}
              className="text-emerald-600 hover:text-emerald-800 font-bold"
            >
              ×
            </button>
          </div>
        )}

        {actionError && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{actionError}</span>
            </div>
            <button
              onClick={() => setActionError(null)}
              className="text-rose-600 hover:text-rose-800 font-bold"
            >
              ×
            </button>
          </div>
        )}

        {/* TAB 1: AUTOMATED AUDIT LEDGER */}
        {activeTab === "ledger" && (
          <div className="space-y-4 flex-1 flex flex-col min-h-0">
            {/* Top Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Total Audit Records
                </div>
                <div className="text-xl font-black text-slate-900 mt-1">
                  {entries.length}
                </div>
              </div>

              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl">
                <div className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider">
                  Available (Unapplied)
                </div>
                <div className="text-xl font-black text-indigo-700 mt-1">
                  ₹{approvedSum.toLocaleString()}
                </div>
              </div>

              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                <div className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
                  Applied to Invoices
                </div>
                <div className="text-xl font-black text-emerald-700 mt-1">
                  ₹{appliedSum.toLocaleString()}
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Monthly Job
                  </div>
                  <div className="text-xs font-bold text-slate-700 mt-1">
                    Cron: 1st / Mo
                  </div>
                </div>
                <button
                  onClick={handleRunMonthlySweep}
                  disabled={sweepLoading}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition shadow-xs flex items-center gap-1"
                  title="Manually trigger monthly credit application to all tenants"
                >
                  <RefreshCw className={`w-3 h-3 ${sweepLoading ? "animate-spin" : ""}`} />
                  <span>Run Sweep</span>
                </button>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between shrink-0">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by claim ref, campus name, or incident reason..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2 self-stretch sm:self-auto">
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs">
                  {["all", "approved", "applied"].map((status) => (
                    <button
                      key={status}
                      onClick={() => setFilterStatus(status)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold capitalize transition ${
                        filterStatus === status
                          ? "bg-white text-indigo-700 shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {status === "all" ? "All" : status}
                    </button>
                  ))}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchLedger}
                  disabled={loading}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                </Button>
              </div>
            </div>

            {/* Table Container */}
            <div className="flex-1 overflow-y-auto border border-slate-200 rounded-xl min-h-[220px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Claim Reference</th>
                    <th className="py-2.5 px-3">Campus / Tenant</th>
                    <th className="py-2.5 px-3">Credit Amount</th>
                    <th className="py-2.5 px-3">Cycle</th>
                    <th className="py-2.5 px-3">Reason & Trigger</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan="6" className="text-center py-10 text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                        Loading automated SLA records...
                      </td>
                    </tr>
                  ) : filteredEntries.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center py-10 text-slate-400">
                        No credit ledger records found. Use the <strong>Outage Simulator</strong> tab to test automated credit generation.
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((entry) => (
                      <tr key={entry._id} className="hover:bg-slate-50/60 transition">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                          {entry.claimReference}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-slate-800">
                            {entry.tenantId?.name || "Institution"}
                          </span>
                          <span className="text-[10px] text-slate-400 block font-mono">
                            {entry.tenantId?.subdomain || "portal"}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-extrabold text-indigo-600">
                            ₹{entry.creditAmount?.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-slate-500 ml-1">
                            ({entry.creditPercent}%)
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {entry.billingCycle}
                        </td>
                        <td className="py-2.5 px-3 max-w-xs truncate text-slate-600" title={entry.reason}>
                          {entry.reason}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase font-mono ${
                              entry.status === "applied"
                                ? "bg-emerald-100 text-emerald-800"
                                : entry.status === "approved"
                                ? "bg-indigo-100 text-indigo-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {entry.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: OUTAGE & SLA BREACH SIMULATOR */}
        {activeTab === "simulator" && (
          <form onSubmit={handleSimulateOutage} className="space-y-5 flex-1 overflow-y-auto pr-1">
            <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl flex items-start gap-3">
              <Zap className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div className="text-xs text-indigo-950 leading-relaxed">
                <span className="font-bold">Automated SLA Outage Simulator:</span> Test your contractual 99.9% uptime credit engine in isolation. Selecting an outage duration will automatically log the incident, trigger escalation alerts, calculate the exact percentage tier, and issue an auto-approved credit ledger record.
              </div>
            </div>

            {/* Presets */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Quick SLA Tier Presets
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleApplyPreset(5, false, "Simulated 5m Minor Degradation", "minor")}
                  className={`p-3 rounded-xl border text-left transition ${
                    simMinutes === 5 && !simIsMaintenance
                      ? "bg-indigo-50 border-indigo-400 text-indigo-900 shadow-xs"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="text-xs font-extrabold">5 Mins Downtime</div>
                  <div className="text-[10px] text-indigo-600 font-semibold mt-0.5">Tier 1: 10% Credit</div>
                  <div className="text-[10px] text-slate-400 mt-1">&gt; 4.32m breach</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyPreset(25, false, "Simulated 25m Moderate Outage", "major")}
                  className={`p-3 rounded-xl border text-left transition ${
                    simMinutes === 25 && !simIsMaintenance
                      ? "bg-indigo-50 border-indigo-400 text-indigo-900 shadow-xs"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="text-xs font-extrabold">25 Mins Downtime</div>
                  <div className="text-[10px] text-indigo-600 font-semibold mt-0.5">Tier 2: 25% Credit</div>
                  <div className="text-[10px] text-slate-400 mt-1">&gt; 21.6m breach</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyPreset(50, false, "Simulated Critical System Crash", "critical")}
                  className={`p-3 rounded-xl border text-left transition ${
                    simMinutes === 50 && !simIsMaintenance
                      ? "bg-indigo-50 border-indigo-400 text-indigo-900 shadow-xs"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="text-xs font-extrabold">50 Mins Downtime</div>
                  <div className="text-[10px] text-indigo-600 font-semibold mt-0.5">Tier 3: 50% Credit</div>
                  <div className="text-[10px] text-slate-400 mt-1">&gt; 43.2m max breach</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyPreset(60, true, "Scheduled Platform Indexing Window", "none")}
                  className={`p-3 rounded-xl border text-left transition ${
                    simIsMaintenance
                      ? "bg-amber-50 border-amber-400 text-amber-900 shadow-xs"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="text-xs font-extrabold">Maintenance Window</div>
                  <div className="text-[10px] text-amber-700 font-semibold mt-0.5">0% (Excluded)</div>
                  <div className="text-[10px] text-slate-400 mt-1">Contractually exempt</div>
                </button>
              </div>
            </div>

            {/* Configuration Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Target Tenant Scope
                </label>
                <select
                  value={simTenantId}
                  onChange={(e) => setSimTenantId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Platform-Wide (All Active Enterprise Tenants)</option>
                  {tenants.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name} ({t.subdomain}) {t.isDemo ? "★ [Demo Sandbox]" : ""}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Select AttendEase Demo Academy for isolated sandbox testing.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Incident Severity
                </label>
                <select
                  value={simImpact}
                  onChange={(e) => setSimImpact(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="critical">Critical (Core API / Database Outage)</option>
                  <option value="major">Major (Performance Degradation)</option>
                  <option value="minor">Minor (Localized Glitch)</option>
                  <option value="none">None (Scheduled Maintenance)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Incident Title
                </label>
                <input
                  type="text"
                  value={simTitle}
                  onChange={(e) => setSimTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Downtime Duration (Minutes)
                  </label>
                  <span className="text-xs font-mono font-bold text-indigo-700">
                    {simMinutes} mins
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="120"
                  value={simMinutes}
                  onChange={(e) => setSimMinutes(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>

            {/* Results Preview Card */}
            {simResult && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span className="text-sm font-bold text-emerald-950">
                      Simulation Complete — Automatic SLA Credits Issued
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("ledger")}
                    className="text-xs font-bold text-emerald-700 underline hover:text-emerald-900"
                  >
                    View in Credit Ledger →
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-emerald-200 text-xs">
                  <div>
                    <span className="text-slate-500 block text-[10px]">Downtime</span>
                    <span className="font-bold text-slate-900">{simResult.downtimeMinutes} mins</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Calculated Credit</span>
                    <span className="font-extrabold text-emerald-700 text-sm">₹{simResult.creditsCalculated}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Incident Status</span>
                    <span className="font-bold text-slate-900 capitalize">{simResult.incident?.status}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Incident ID</span>
                    <span className="font-mono text-[10px] text-slate-600">{simResult.incident?._id?.slice(-8)}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={simulating}
                className="flex items-center gap-1.5"
              >
                <Play className={`w-3.5 h-3.5 ${simulating ? "animate-spin" : ""}`} />
                {simulating ? "Simulating & Resolving..." : "Simulate & Resolve Outage"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
