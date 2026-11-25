import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe,
  Palette,
  Layers,
  Sparkles,
  Building2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Upload,
  RefreshCw,
  ExternalLink,
  Plus,
  Lock,
  Copy,
  Check,
} from 'lucide-react';
import api from '../../utils/api';

const COLOR_PRESETS = [
  { name: 'Imperial Violet', primary: '#6366f1', secondary: '#8b5cf6' },
  { name: 'Emerald University', primary: '#059669', secondary: '#10b981' },
  { name: 'Oxford Navy', primary: '#1e3a8a', secondary: '#3b82f6' },
  { name: 'Crimson Tech', primary: '#b91c1c', secondary: '#ef4444' },
  { name: 'Royal Amber', primary: '#d97706', secondary: '#f59e0b' },
];

export const WhiteLabelSetup = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('branding'); // 'branding' | 'domain' | 'fleet'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState(null);

  // Branding State
  const [branding, setBranding] = useState({
    institutionName: '',
    logo: '',
    primaryColor: '#6366f1',
    secondaryColor: '#8b5cf6',
    accentColor: '#6366f1',
    welcomeMessage: '',
    favicon: '',
  });

  // Custom Domain State
  const [customDomain, setCustomDomain] = useState('');
  const [sslStatus, setSslStatus] = useState('active');

  // Reseller Fleet State
  const [tenants, setTenants] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    subdomain: '',
    adminEmail: '',
    adminName: '',
    maxStudents: 1000,
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Fetch current tenant info
      const tenantRes = await api.get('/tenant/info');
      if (tenantRes.data?.success && tenantRes.data?.data?.tenant) {
        const t = tenantRes.data.data.tenant;
        setBranding({
          institutionName: t.branding?.institutionName || t.name || '',
          logo: t.branding?.logo || '',
          primaryColor: t.branding?.primaryColor || '#6366f1',
          secondaryColor: t.branding?.secondaryColor || '#8b5cf6',
          accentColor: t.branding?.accentColor || t.branding?.primaryColor || '#6366f1',
          welcomeMessage: t.branding?.welcomeMessage || '',
          favicon: t.branding?.favicon || '',
        });
        setCustomDomain(t.customDomain || '');
        setSslStatus(t.sslEnabled ? 'active' : 'pending');
      }

      // 2. Attempt fetching reseller fleet if role permits
      try {
        const fleetRes = await api.get('/reseller/tenants');
        if (fleetRes.data?.success) {
          setTenants(fleetRes.data.data || []);
        }
        const metricsRes = await api.get('/reseller/metrics');
        if (metricsRes.data?.success) {
          setMetrics(metricsRes.data.data);
        }
      } catch {
        // Non-resellers just use single-tenant branding mode
      }
    } catch (err) {
      console.warn('Failed loading white-label configuration:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBranding = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await api.put('/tenant/branding', {
        branding: {
          ...branding,
        },
        customDomain: customDomain.trim().toLowerCase() || null,
      });

      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Brand configuration saved successfully!' });
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save branding settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCname = () => {
    navigator.clipboard.writeText('custom.attendease.com');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCreateTenant = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/reseller/create-tenant', createForm);
      if (res.data?.success) {
        setShowCreateModal(false);
        setCreateForm({ name: '', subdomain: '', adminEmail: '', adminName: '', maxStudents: 1000 });
        loadData();
      }
    } catch (err) {
      window.notifyToast?.(err.response?.data?.message || 'Failed to provision tenant', "error");
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
        <p className="text-sm font-semibold text-ink-soft">Loading White-Label Engine...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-indigo-600 mb-1.5 font-mono">
            <Sparkles className="w-4 h-4" />
            ENTERPRISE WHITE-LABEL ENGINE
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            Institutional Branding & Custom Domains
          </h1>
          <p className="text-sm text-ink-soft mt-1">
            Re-brand the AttendEase suite with institutional colors, logos, and custom university domains.
          </p>
        </div>

        {metrics && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md shadow-indigo-600/20"
          >
            <Plus className="w-4 h-4" />
            <span>Provision New Campus</span>
          </button>
        )}
      </div>

      {message && (
        <div
          className={`p-4 rounded-xl text-xs font-bold flex items-center gap-2 ${
            message.type === 'success'
              ? 'bg-status-success-bg text-status-success-text border border-status-success-border'
              : 'bg-status-error-bg text-status-error-text border border-status-error-border'
          }`}
        >
          {message.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{message.text}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-line">
        <button
          onClick={() => setActiveTab('branding')}
          className={`px-4 py-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 transition-all ${
            activeTab === 'branding'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-ink-soft hover:text-ink'
          }`}
        >
          <Palette className="w-4 h-4" />
          <span>Brand Identity Studio</span>
        </button>
        <button
          onClick={() => setActiveTab('domain')}
          className={`px-4 py-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 transition-all ${
            activeTab === 'domain'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-ink-soft hover:text-ink'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Custom Domain & TLS</span>
        </button>
        {tenants.length > 0 && (
          <button
            onClick={() => setActiveTab('fleet')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'fleet'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-ink-soft hover:text-ink'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Partner Campus Fleet ({tenants.length})</span>
          </button>
        )}
      </div>

      {/* TAB 1: Brand Identity Studio */}
      {activeTab === 'branding' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Controls Column (7 cols) */}
          <form onSubmit={handleSaveBranding} className="lg:col-span-7 bg-surface rounded-2xl border border-line p-6 space-y-6 shadow-sm">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted font-mono mb-2">
                Institution Display Name
              </label>
              <input
                type="text"
                value={branding.institutionName}
                onChange={(e) => setBranding({ ...branding, institutionName: e.target.value })}
                placeholder="e.g. Apex Institute of Technology"
                className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:border-indigo-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted font-mono mb-2">
                Campus Logo Image URL
              </label>
              <input
                type="url"
                value={branding.logo}
                onChange={(e) => setBranding({ ...branding, logo: e.target.value })}
                placeholder="https://your-campus.edu/logo.png"
                className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:border-indigo-500 outline-none"
              />
              <p className="text-[11px] text-ink-faint mt-1">Recommended: Transparent PNG or SVG, min 256x256 px.</p>
            </div>

            {/* Presets */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted font-mono mb-2">
                Curated Color Palettes
              </label>
              <div className="flex flex-wrap gap-2">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      setBranding({
                        ...branding,
                        primaryColor: preset.primary,
                        secondaryColor: preset.secondary,
                        accentColor: preset.primary,
                      })
                    }
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-line text-xs font-semibold hover:border-slate-400 transition"
                  >
                    <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: preset.primary }} />
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Color Pickers */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-ink-muted mb-1.5">Primary Brand Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={branding.primaryColor}
                    onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                    className="w-10 h-10 rounded-lg cursor-pointer border border-line p-0.5"
                  />
                  <input
                    type="text"
                    value={branding.primaryColor}
                    onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-xl border border-line text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink-muted mb-1.5">Secondary Accent Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={branding.secondaryColor}
                    onChange={(e) => setBranding({ ...branding, secondaryColor: e.target.value })}
                    className="w-10 h-10 rounded-lg cursor-pointer border border-line p-0.5"
                  />
                  <input
                    type="text"
                    value={branding.secondaryColor}
                    onChange={(e) => setBranding({ ...branding, secondaryColor: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-xl border border-line text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted font-mono mb-2">
                Portal Welcome Headline
              </label>
              <input
                type="text"
                value={branding.welcomeMessage}
                onChange={(e) => setBranding({ ...branding, welcomeMessage: e.target.value })}
                placeholder="Empowering academic dignity and attendance precision."
                className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:border-indigo-500 outline-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-md transition disabled:opacity-50"
              >
                {saving ? 'Applying Brand Theme...' : 'Publish Brand Identity'}
              </button>
            </div>
          </form>

          {/* Live Preview Column (5 cols) */}
          <div className="lg:col-span-5 bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 shadow-xl space-y-5 sticky top-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-ink-faint">
                Live Portal Simulation
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            </div>

            {/* Simulated Login Card */}
            <div className="bg-slate-950/90 rounded-2xl p-6 border border-slate-800/80 shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-base text-white shadow-md"
                  style={{ backgroundColor: branding.primaryColor }}
                >
                  {branding.logo ? (
                    <img src={branding.logo} alt="" className="w-7 h-7 object-contain" />
                  ) : (
                    (branding.institutionName || 'A').charAt(0)
                  )}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white tracking-tight">
                    {branding.institutionName || 'Academic Institution'}
                  </h4>
                  <p className="text-[10px] text-ink-faint font-mono">Institutional Portal</p>
                </div>
              </div>

              <div className="text-xs text-slate-300 leading-relaxed font-normal">
                {branding.welcomeMessage || 'Sign in with your university credentials to access lectures, exams, and attendance.'}
              </div>

              <div className="space-y-2 pt-2">
                <div className="h-8 bg-slate-900 rounded-lg border border-slate-800" />
                <div className="h-8 bg-slate-900 rounded-lg border border-slate-800" />
                <button
                  type="button"
                  className="w-full py-2 rounded-lg text-xs font-bold text-white shadow-sm"
                  style={{ backgroundColor: branding.primaryColor }}
                >
                  Sign In to Campus
                </button>
              </div>
            </div>

            <p className="text-xs text-ink-faint leading-relaxed">
              Theme updates take effect instantly across faculty, student, guardian, and administrative views.
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: Custom Domain & TLS */}
      {activeTab === 'domain' && (
        <div className="max-w-3xl bg-surface rounded-2xl border border-line p-8 space-y-6 shadow-sm">
          <div>
            <h3 className="text-lg font-bold text-ink">Custom Institutional Domain</h3>
            <p className="text-xs text-ink-soft mt-1">
              Bind your official university domain (e.g. <span className="font-mono">erp.university.ac.in</span>) to AttendEase with automatic TLS 1.3 certificates.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted font-mono mb-2">
                Target Custom Domain
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="erp.myuniversity.edu"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-line text-sm font-mono focus:border-indigo-500 outline-none"
                />
                <button
                  onClick={handleSaveBranding}
                  disabled={saving}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold"
                >
                  Save Domain
                </button>
              </div>
            </div>

            {/* DNS Instructions Box */}
            <div className="p-5 rounded-2xl bg-surface-subtle border border-line space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink uppercase tracking-wider font-mono">
                  DNS Configuration (CNAME Record)
                </span>
                <span className="text-[11px] font-semibold text-status-success-text bg-status-success-bg px-2 py-0.5 rounded border border-status-success-border">
                  Automated SSL Active
                </span>
              </div>
              <p className="text-xs text-ink-soft">
                Log into your domain DNS provider (Cloudflare, GoDaddy, Route53, Namecheap) and create the following record:
              </p>

              <div className="bg-surface rounded-xl p-3 border border-line flex items-center justify-between font-mono text-xs text-ink">
                <div>
                  <span className="text-ink-faint">Type:</span> <span className="font-bold">CNAME</span> &nbsp;|&nbsp;
                  <span className="text-ink-faint">Host:</span> <span className="font-bold">{customDomain || 'erp'}</span> &nbsp;|&nbsp;
                  <span className="text-ink-faint">Target:</span> <span className="font-bold text-indigo-600">custom.attendease.com</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCname}
                  className="p-1 text-ink-faint hover:text-indigo-600"
                  title="Copy CNAME target"
                >
                  {copied ? <Check className="w-4 h-4 text-status-success-text" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Partner Campus Fleet */}
      {activeTab === 'fleet' && tenants.length > 0 && (
        <div className="bg-surface rounded-2xl border border-line overflow-hidden shadow-sm">
          <div className="p-6 border-b border-line/60 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-ink">Campuses</h3>
              <p className="text-xs text-ink-soft mt-0.5">Manage licenses, sub-domains, and sub-tenant statuses</p>
            </div>
            {metrics && (
              <span className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
                Partner Commission: {metrics.commissionRate}
              </span>
            )}
          </div>

          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-subtle/70 border-b border-line/80 text-[11px] font-bold text-ink-soft uppercase tracking-wider font-mono">
                <th className="py-3 px-5">Institution Name</th>
                <th className="py-3 px-4">Portal Subdomain</th>
                <th className="py-3 px-4">Custom Domain</th>
                <th className="py-3 px-4">Enrolled Students</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {tenants.map((t) => (
                <tr key={t._id} className="hover:bg-surface-subtle/50 transition">
                  <td className="py-3.5 px-5 font-bold text-ink">{t.name}</td>
                  <td className="py-3.5 px-4 font-mono text-indigo-600">/login/{t.subdomain}</td>
                  <td className="py-3.5 px-4 font-mono text-ink-soft">{t.customDomain || '—'}</td>
                  <td className="py-3.5 px-4 font-bold tabular-nums">
                    {(t.stats?.totalStudents || 0).toLocaleString()}
                  </td>
                  <td className="py-3.5 px-4 font-semibold uppercase font-mono text-[11px]">
                    {t.subscription?.plan || 'Enterprise'}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <span className="px-2 py-0.5 rounded-full bg-status-success-bg text-status-success-text font-bold text-[10px] border border-status-success-border uppercase font-mono">
                      {t.subscription?.status || 'Active'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Provision Campus Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-ink">Provision New Institutional Campus</h3>
            <form onSubmit={handleCreateTenant} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-ink-muted mb-1">Institution Name</label>
                <input
                  type="text"
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="e.g. Stanford Academy"
                  className="w-full px-3 py-2 rounded-xl border border-line text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-muted mb-1">Subdomain</label>
                <input
                  type="text"
                  required
                  value={createForm.subdomain}
                  onChange={(e) => setCreateForm({ ...createForm, subdomain: e.target.value })}
                  placeholder="stanford"
                  className="w-full px-3 py-2 rounded-xl border border-line text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-muted mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  value={createForm.adminEmail}
                  onChange={(e) => setCreateForm({ ...createForm, adminEmail: e.target.value })}
                  placeholder="admin@stanford.edu"
                  className="w-full px-3 py-2 rounded-xl border border-line text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3 py-2 rounded-xl text-xs text-ink-soft hover:bg-surface-container"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs"
                >
                  Provision Campus
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default WhiteLabelSetup;
