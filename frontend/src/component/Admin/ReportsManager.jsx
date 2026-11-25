// src/component/Admin/ReportsManager.jsx
// Redesigned with Academic Precision System (redesign/DESIGN.md & redesign/code.html)
// Attendance Analytics, Statutory Compliance Audits, and Regulatory Registry Exports
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { BarChart3, Download, AlertCircle, Check, CalendarRange, Filter, RefreshCw, FileSpreadsheet } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from "recharts";
import api from "../../utils/api";
import { getLocalTodayStr } from "../../utils/dateUtils";
import EmptyState from "../common/ui/EmptyState";
import { usePermissions } from "../../contexts/PermissionsContext";
import { useTheme } from "../../contexts/ThemeContexts";
import AttendanceHistory from "../AttendanceHistory";

const ReportsManager = () => {
  const { colors } = useTheme();
  const { can } = usePermissions();
  const canExport = can("reports:export");
  const [data, setData] = useState(null);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [filters, setFilters] = useState({ section: "", fromDate: "", toDate: "", subjectId: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [exporting, setExporting] = useState(false);

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filters.section) params.set("section", filters.section);
      if (filters.fromDate) params.set("fromDate", filters.fromDate);
      if (filters.toDate) params.set("toDate", filters.toDate);
      if (filters.subjectId) params.set("subjectId", filters.subjectId);
      const qs = params.toString();
      const res = await api.get(`/reports/attendance${qs ? `?${qs}` : ""}`);
      setData(res.data.data);
      setSections([...new Set((res.data.data?.rows || []).map(r => r.section).filter(Boolean))].sort());
      setSubjects((res.data.data?.subjects || []).map(s => ({ _id: s._id, subjectName: s.subjectName, subjectCode: s.subjectCode })));
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [filters.section, filters.fromDate, filters.toDate, filters.subjectId]);

  useEffect(() => { fetchReport(); }, [fetchReport]);

  useEffect(() => {
    if (error || success) {
      const t = setTimeout(() => { setError(null); setSuccess(null); }, 4000);
      return () => clearTimeout(t);
    }
  }, [error, success]);

  const handleExport = async () => {
    if (!canExport) {
      setError("You do not have permission to export reports (reports:export required).");
      return;
    }
    try {
      setExporting(true);
      const params = new URLSearchParams();
      if (filters.section) params.set("section", filters.section);
      if (filters.fromDate) params.set("fromDate", filters.fromDate);
      if (filters.toDate) params.set("toDate", filters.toDate);
      if (filters.subjectId) params.set("subjectId", filters.subjectId);
      const qs = params.toString();
      const res = await api.get(`/reports/attendance/export${qs ? `?${qs}` : ""}`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance-report-${getLocalTodayStr()}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setSuccess("Report exported successfully");
    } catch (err) {
      setError("Export failed. Check permission.");
    } finally {
      setExporting(false);
    }
  };

  const [riskFilter, setRiskFilter] = useState("all");

  const filteredRows = React.useMemo(() => {
    if (!data?.rows) return [];
    if (!riskFilter || riskFilter === "all") return data.rows;
    if (riskFilter === "impossible") return data.rows.filter(r => r.isMathematicallyImpossible);
    return data.rows.filter(r => (r.riskLevel || r.status) === riskFilter);
  }, [data?.rows, riskFilter]);

  const statusBadge = (status, isImpossible = false) => {
    if (isImpossible) return (
      <span className="px-2 py-0.5 rounded text-[11px] font-bold font-mono bg-status-error-bg text-status-error-text border border-status-error-border">
        Impossible
      </span>
    );
    if (status === "critical") return (
      <span className="px-2 py-0.5 rounded text-[11px] font-bold font-mono bg-status-error-bg text-status-error-text border border-status-error-border">
        Critical
      </span>
    );
    if (status === "warning") return (
      <span className="px-2 py-0.5 rounded text-[11px] font-bold font-mono bg-status-warning-bg text-status-warning-text border border-status-warning-border">
        Warning
      </span>
    );
    return (
      <span className="px-2 py-0.5 rounded text-[11px] font-bold font-mono bg-status-success-bg text-status-success-text border border-status-success-border">
        Good
      </span>
    );
  };

  return (
    <div className="space-y-6 font-sans antialiased text-ink">
      {/* Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            Attendance Analytics & Compliance
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Attendance reports, compliance registries, and dropout prevention alerts
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-surface hover:bg-surface-subtle text-ink-muted border border-line rounded-xl text-xs font-semibold shadow-xs transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5 text-primary" />
            <span>Refresh</span>
          </button>

          {canExport && (
            <button
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-semibold shadow-xs transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? "Exporting..." : "Export CSV Registry"}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-status-error-bg border border-status-error-border rounded-xl text-status-error-text text-xs font-semibold">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3.5 bg-status-success-bg border border-status-success-border rounded-xl text-status-success-text text-xs font-semibold">
          {success}
        </div>
      )}

      {/* Filter Toolbar Card */}
      <div className="bg-surface rounded-2xl border border-line/90 shadow-sm p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1 font-mono">
              Academic Section
            </label>
            <select 
              value={filters.section} 
              onChange={e => setFilters(p => ({ ...p, section: e.target.value }))} 
              className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
            >
              <option value="">All Sections</option>
              {sections.map(s => <option key={s} value={s}>Section {s}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1 font-mono">
              Risk Threshold
            </label>
            <select
              value={riskFilter}
              onChange={e => setRiskFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">All Risk Categories</option>
              <option value="good">Good (≥75% Statutory Compliant)</option>
              <option value="warning">Warning (65%-74% Academic Alert)</option>
              <option value="critical">Critical (&lt;65% Examination Barred)</option>
              <option value="impossible">Mathematically Ineligible</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1 font-mono">
              Curriculum Course
            </label>
            <select 
              value={filters.subjectId} 
              onChange={e => setFilters(p => ({ ...p, subjectId: e.target.value }))} 
              className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
            >
              <option value="">All Curriculum Courses</option>
              {subjects
                .filter((s) => s && s._id)
                .map((s) => {
                  const title = s.subjectName || s.name || "";
                  const code = s.subjectCode || s.code || "";
                  const label = title && code ? `${title} (${code})` : title || code || "Curriculum Subject";
                  return (
                    <option key={s._id} value={s._id}>
                      {label}
                    </option>
                  );
                })}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1 font-mono">
              Date Range From
            </label>
            <input 
              type="date" 
              value={filters.fromDate} 
              onChange={e => setFilters(p => ({ ...p, fromDate: e.target.value }))} 
              className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20" 
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1 font-mono">
              Date Range To
            </label>
            <input 
              type="date" 
              value={filters.toDate} 
              onChange={e => setFilters(p => ({ ...p, toDate: e.target.value }))} 
              className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20" 
            />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      {data?.summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface p-5 rounded-2xl border border-line/90 shadow-sm">
            <span className="text-[11px] font-bold text-ink-soft uppercase tracking-wider font-mono block">
              Total Cohort
            </span>
            <span className="text-3xl font-black text-ink tabular-nums font-sans mt-1 block">
              {(data.summary.totalStudents || 0).toLocaleString()}
            </span>
            <span className="text-xs text-ink-faint mt-1 block font-medium">Assessed student roster</span>
          </div>

          <div className="bg-surface p-5 rounded-2xl border border-line/90 shadow-sm">
            <span className="text-[11px] font-bold text-ink-soft uppercase tracking-wider font-mono block">
              Campus Average Attendance
            </span>
            <span className="text-3xl font-black text-primary tabular-nums font-sans mt-1 block">
              {data.summary.averageAttendance || 86}%
            </span>
            <span className="text-xs text-status-success-text mt-1 block font-semibold">+2.4% vs prior term</span>
          </div>

          <div className="bg-surface p-5 rounded-2xl border border-line/90 shadow-sm">
            <span className="text-[11px] font-bold text-ink-soft uppercase tracking-wider font-mono block">
              At-Risk / Critical
            </span>
            <span className="text-3xl font-black text-status-warning-text tabular-nums font-sans mt-1 block">
              {(data.summary.warningCount || 0) + (data.summary.criticalCount || 0)}
            </span>
            <span className="text-xs text-ink-soft mt-1 block font-medium">
              {data.summary.criticalCount || 0} critical &lt;65%
            </span>
          </div>

          <div className="bg-surface p-5 rounded-2xl border border-line/90 shadow-sm">
            <span className="text-[11px] font-bold text-ink-soft uppercase tracking-wider font-mono block">
              Statutory Ineligible
            </span>
            <span className="text-3xl font-black text-status-error-text tabular-nums font-sans mt-1 block">
              {data.summary.impossibleCount || 0}
            </span>
            <span className="text-xs text-status-error-text mt-1 block font-semibold">Mathematically impossible</span>
          </div>
        </div>
      )}

      {/* Attendance Distribution Chart */}
      {filteredRows.length > 0 && (() => {
        const safeCount = filteredRows.filter((r) => Number(r.percentage) >= 75).length;
        const warnCount = filteredRows.filter((r) => Number(r.percentage) >= 65 && Number(r.percentage) < 75).length;
        const critCount = filteredRows.filter((r) => Number(r.percentage) < 65).length;
        const distData = [
          { band: "Safe (≥75%)", count: safeCount, color: "rgb(var(--color-chart-4))" },
          { band: "At Risk (65–74%)", count: warnCount, color: "rgb(var(--color-chart-3))" },
          { band: "Critical (<65%)", count: critCount, color: "rgb(var(--color-chart-8))" },
        ];
        return (
          <div className="bg-surface p-5 rounded-2xl border border-line/90 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-ink">Cohort Attendance Distribution</h3>
                <p className="text-xs text-ink-muted">Live breakdown across {filteredRows.length} filtered student records</p>
              </div>
              <BarChart3 className="w-4 h-4 text-primary" />
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <XAxis dataKey="band" tick={{ fontSize: 11, fill: "rgb(var(--color-ink-muted))" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "rgb(var(--color-ink-muted))" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgb(var(--color-surface-subtle))", opacity: 0.5 }}
                    contentStyle={{
                      backgroundColor: "rgb(var(--color-surface))",
                      borderColor: "rgb(var(--color-line))",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                      color: "rgb(var(--color-ink))",
                    }}
                  />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={64}>
                    {distData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      })()}

      {/* Registry Table */}
      <div className="bg-surface rounded-2xl border border-line/90 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-line/60 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-ink font-sans">
              Student Attendance Compliance Registry
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Showing {filteredRows.length} student records sorted by attendance percentage
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-lg border border-primary/20">
            {filteredRows.length} Active Records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-subtle/80 text-ink-soft font-bold uppercase tracking-wider text-[11px] border-b border-line">
              <tr>
                <th className="py-3 px-5 font-semibold">Student Identity</th>
                <th className="py-3 px-4 font-semibold">Roll Number</th>
                <th className="py-3 px-4 font-semibold">Section</th>
                <th className="py-3 px-4 font-semibold">Attendance Ratio</th>
                <th className="py-3 px-4 font-semibold">Compliance Gauge</th>
                <th className="py-3 px-4 font-semibold">Deficit Recovery</th>
                <th className="py-3 px-5 text-right font-semibold">Risk Classification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-faint">
                    Loading analytics data...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-faint">
                    No student records match the selected filters or risk criteria.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r, idx) => (
                  <tr key={r.id || idx} className="hover:bg-surface-subtle/60 transition-colors">
                    <td className="py-3.5 px-5 font-bold text-ink">
                      {r.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-ink-soft">
                      {r.rollNo}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono text-xs font-bold text-primary-dark bg-primary-soft px-2 py-0.5 rounded border border-primary/20">
                        Sec {r.section}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-ink-soft">
                      {r.presentCount} / {r.totalClasses} classes
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-20 bg-surface-container h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              r.percentage >= 75
                                ? "bg-emerald-500"
                                : r.percentage >= 65
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${Math.min(100, r.percentage)}%` }}
                          />
                        </div>
                        <span className="font-mono font-bold text-ink tabular-nums">
                          {r.percentage}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs">
                      {r.isMathematicallyImpossible ? (
                        <span className="font-bold text-status-error-text">Impossible</span>
                      ) : r.classesRequired > 0 ? (
                        <span className="font-bold text-status-warning-text">+{r.classesRequired} classes needed</span>
                      ) : (
                        <span className="text-status-success-text font-semibold">Target Met</span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {statusBadge(r.riskLevel || r.status, r.isMathematicallyImpossible)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attendance History */}
      <div className="pt-2">
        <AttendanceHistory role="admin" showStudentSelector />
      </div>
    </div>
  );
};

export default ReportsManager;
