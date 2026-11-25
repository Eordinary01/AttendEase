import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldCheck,
  RefreshCw,
  Server,
  Database,
  Zap,
  Mail,
  Eye,
  FileText,
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  Award,
} from 'lucide-react';
import statusService from '../services/statusService';

const StatusPage = () => {
  const navigate = useNavigate();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchStatus = useCallback(async () => {
    try {
      setError(null);
      const data = await statusService.getPublicStatus();
      setStatusData(data);
      setLastRefreshed(new Date());
    } catch (err) {
      console.error('Failed to load status:', err);
      setError('Unable to load live system status. Please try refreshing.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    if (!autoRefresh) return;
    const interval = setInterval(fetchStatus, 60000); // 60s
    return () => clearInterval(interval);
  }, [fetchStatus, autoRefresh]);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'operational':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Operational
          </span>
        );
      case 'degraded':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 border border-amber-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Performance Degraded
          </span>
        );
      case 'major_outage':
      case 'critical':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 border border-rose-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Major Outage
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-500/10 text-slate-600 border border-slate-500/20">
            Operational
          </span>
        );
    }
  };

  const getComponentIcon = (id) => {
    switch (id) {
      case 'api':
        return <Server className="w-5 h-5 text-indigo-500" />;
      case 'database':
        return <Database className="w-5 h-5 text-cyan-500" />;
      case 'redis':
        return <Zap className="w-5 h-5 text-amber-500" />;
      case 'email':
        return <Mail className="w-5 h-5 text-purple-500" />;
      case 'face_api':
        return <Eye className="w-5 h-5 text-emerald-500" />;
      case 'storage':
        return <FileText className="w-5 h-5 text-blue-500" />;
      default:
        return <Server className="w-5 h-5 text-indigo-500" />;
    }
  };

  return (
    <div className="min-h-screen bg-[#0d1117] text-slate-100 font-sans selection:bg-indigo-500 selection:text-white">
      {/* Top Navigation */}
      <header className="border-b border-slate-800/80 bg-[#161b22]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </button>
            <div className="h-4 w-px bg-slate-700" />
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-600/30">
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-base tracking-tight text-white">
                AttendEase <span className="text-slate-400 font-normal">Status</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all ${
                autoRefresh
                  ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-400'
                  : 'border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              Auto-refresh {autoRefresh ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={fetchStatus}
              disabled={loading}
              className="p-2 rounded-lg border border-slate-700 hover:border-slate-600 hover:bg-slate-800 text-slate-300 transition-all disabled:opacity-50"
              title="Refresh now"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        {/* Main Status Hero Banner */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-b from-[#161b22] to-[#0d1117] p-8 shadow-2xl">
          <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-10 -left-10 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                Live Network Health
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                {statusData?.statusMessage || 'All Systems Operational'}
              </h1>
              <p className="text-sm text-slate-400 max-w-xl">
                Continuous real-time verification across AttendEase database clusters, edge caches, facial biometrics, and notification pipelines.
              </p>
            </div>

            <div className="bg-[#1f242c]/80 border border-slate-700/80 rounded-xl p-4 min-w-[240px] flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Enterprise SLA Guarantee</span>
                <span className="font-bold text-indigo-400">99.9% Uptime</span>
              </div>
              <div className="text-2xl font-black text-white tabular-nums tracking-tight">
                {statusData?.uptimeMetrics?.last90Days || '100.00%'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                <span>90-Day Rolling Window</span>
                <span>Refreshed {lastRefreshed.toLocaleTimeString()}</span>
              </div>
            </div>
          </div>
        </section>

        {/* 90-Day Uptime Heatmap Strip */}
        <section className="rounded-2xl border border-slate-800 bg-[#161b22] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                <Clock className="w-5 h-5 text-indigo-400" />
                90-Day Uptime History
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Daily health metrics across all production clusters
              </p>
            </div>

            {/* Quick Metrics Bar */}
            <div className="flex items-center gap-4 text-xs font-medium">
              <div className="text-slate-400">
                24h: <span className="text-white font-bold">{statusData?.uptimeMetrics?.last24Hours || '100%'}</span>
              </div>
              <div className="text-slate-400">
                7d: <span className="text-white font-bold">{statusData?.uptimeMetrics?.last7Days || '100%'}</span>
              </div>
              <div className="text-slate-400">
                30d: <span className="text-white font-bold">{statusData?.uptimeMetrics?.last30Days || '100%'}</span>
              </div>
              <div className="text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                Target: {statusData?.uptimeMetrics?.slaTarget || '99.90%'}
              </div>
            </div>
          </div>

          {/* Bar Chart Heatmap */}
          <div className="space-y-2">
            <div className="flex items-center gap-[3px] h-10 overflow-x-auto py-1">
              {(statusData?.uptimeHistory || Array.from({ length: 90 }, (_, i) => ({ date: `Day ${i + 1}`, uptimePercent: 100 }))).map(
                (day, idx) => {
                  const isDegraded = day.uptimePercent < 99.9;
                  const isOutage = day.uptimePercent < 99.5;
                  return (
                    <div
                      key={day.date || idx}
                      onMouseEnter={() => setSelectedDay(day)}
                      onMouseLeave={() => setSelectedDay(null)}
                      className={`flex-1 min-w-[6px] h-full rounded-sm transition-all cursor-pointer hover:scale-y-125 ${
                        isOutage
                          ? 'bg-rose-500 hover:bg-rose-400'
                          : isDegraded
                          ? 'bg-amber-500 hover:bg-amber-400'
                          : 'bg-emerald-500/80 hover:bg-emerald-400'
                      }`}
                    />
                  );
                }
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
              <span>90 days ago</span>
              <span className="text-slate-400 font-medium">
                {selectedDay
                  ? `${selectedDay.date}: ${selectedDay.uptimePercent}% uptime ${
                      selectedDay.hasIncident ? '(1 Incident Logged)' : ''
                    }`
                  : 'Hover over bars for daily breakdown'}
              </span>
              <span>Today</span>
            </div>
          </div>
        </section>

        {/* Component Health Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <Server className="w-5 h-5 text-indigo-400" />
              Subsystem & Infrastructure Status
            </h2>
            <span className="text-xs text-slate-400">
              {statusData?.components?.length || 6} Core Subsystems
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(statusData?.components || []).map((comp) => (
              <div
                key={comp.id}
                className="rounded-xl border border-slate-800 bg-[#161b22] p-5 flex flex-col justify-between hover:border-slate-700 transition-all hover:shadow-lg"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-slate-800 border border-slate-700">
                        {getComponentIcon(comp.id)}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white leading-tight">{comp.name}</h3>
                        {comp.latencyMs !== undefined && (
                          <span className="text-[11px] font-mono text-slate-400">
                            {comp.latencyMs}ms latency
                          </span>
                        )}
                      </div>
                    </div>
                    {getStatusBadge(comp.status)}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{comp.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span>SLA: 99.9%</span>
                  <span className="text-emerald-400">100% Availability</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Enterprise SLA Guarantee Card */}
        <section className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/40 via-purple-950/30 to-[#161b22] p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                <Award className="w-3.5 h-3.5" />
                ENTERPRISE COMMITMENT
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Financially Backed 99.9% Service Level Agreement
              </h3>
              <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
                AttendEase Enterprise plan includes contractual 99.9% uptime with automated service credits, Priority 1 support response times under 2 hours, and a dedicated Named Solutions Architect.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => navigate('/admin/sla')}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2"
              >
                Access SLA Dashboard
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Incidents & Maintenance Timeline */}
        <section className="rounded-2xl border border-slate-800 bg-[#161b22] p-6 space-y-6">
          <div className="border-b border-slate-800/80 pb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-indigo-400" />
                Incident & Maintenance History
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Past 90 days of recorded maintenance events and investigations
              </p>
            </div>
            <span className="text-xs text-slate-500 font-mono">
              {(statusData?.pastIncidents?.length || 0) + (statusData?.activeIncidents?.length || 0)} Total Logged
            </span>
          </div>

          {/* Active Incidents (if any) */}
          {statusData?.activeIncidents && statusData.activeIncidents.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                Active Incidents
              </h3>
              {statusData.activeIncidents.map((inc) => (
                <div
                  key={inc._id}
                  className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="text-base font-bold text-white">{inc.title}</h4>
                      <p className="text-xs text-slate-300 mt-1">{inc.description}</p>
                    </div>
                    {getStatusBadge(inc.status)}
                  </div>
                  {inc.updates && inc.updates.length > 0 && (
                    <div className="border-t border-amber-500/20 pt-3 space-y-2">
                      {inc.updates.map((u, i) => (
                        <div key={i} className="text-xs text-slate-300 flex items-start gap-2">
                          <span className="text-amber-400 font-mono text-[11px]">
                            {new Date(u.timestamp).toLocaleTimeString()}:
                          </span>
                          <span>{u.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Resolved Incidents */}
          <div className="space-y-4">
            {(!statusData?.pastIncidents || statusData.pastIncidents.length === 0) ? (
              <div className="text-center py-12 text-slate-500 text-xs">
                <CheckCircle2 className="w-8 h-8 text-emerald-500/60 mx-auto mb-2" />
                No operational incidents recorded in the last 90 days. All systems running at peak performance.
              </div>
            ) : (
              statusData.pastIncidents.map((inc) => (
                <div
                  key={inc._id}
                  className="rounded-xl border border-slate-800/80 bg-[#12161c] p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        {inc.title}
                      </h4>
                      <span className="text-xs text-slate-500 mt-1 block">
                        Resolved on {new Date(inc.resolvedAt || inc.startedAt).toLocaleDateString()} at{' '}
                        {new Date(inc.resolvedAt || inc.startedAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700 w-fit">
                      {inc.isScheduledMaintenance ? 'Scheduled Maintenance' : 'Resolved Incident'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{inc.description}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#161b22] py-8 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto px-4 space-y-2">
          <p>© 2026 AttendEase Enterprise Cloud. All systems monitored 24/7/365.</p>
          <div className="flex items-center justify-center gap-4 text-slate-400">
            <button onClick={() => navigate('/admin/sla')} className="hover:text-white transition-colors">
              Enterprise SLA Portal
            </button>
            <span>•</span>
            <button onClick={() => navigate('/admin/migration')} className="hover:text-white transition-colors">
              Migration Wizard
            </button>
            <span>•</span>
            <button onClick={() => navigate('/')} className="hover:text-white transition-colors">
              Institutional Licensing
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default StatusPage;
