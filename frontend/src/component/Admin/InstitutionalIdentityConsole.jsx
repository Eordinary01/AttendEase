import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Mail,
  Server,
  RefreshCw,
  Users,
  Settings2,
  CheckCircle2,
  AlertCircle,
  Key,
  Globe,
  Sliders,
  Send,
  Loader2,
  Lock,
  Eye,
  UserCheck,
  UserX,
  Sparkles,
  Layers,
  ChevronRight,
  Search,
  Filter,
} from 'lucide-react';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Badge from '../common/ui/Badge';
import Modal from '../common/ui/Modal';
import Input from '../common/ui/Input';
import { useToast } from '../../contexts/ToastContext';

export default function InstitutionalIdentityConsole() {
  const { success: toastSuccess, error: toastError } = useToast();

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'provider' | 'policies' | 'accounts' | 'bulk'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  // Config & stats
  const [config, setConfig] = useState({
    enabled: true,
    identityMode: 'simulated',
    provider: 'simulated',
    primaryDomain: 'university.edu.in',
    authorizedDomains: [],
    studentUsernamePattern: '{firstName}.{lastName}',
    facultyUsernamePattern: '{firstName}.{lastName}',
    collisionStrategy: 'append_admission_number',
    studentProvisioning: true,
    facultyProvisioning: true,
    graduationPolicy: 'suspend',
    departurePolicy: 'suspend',
    notifyPersonalEmailOnProvision: true,
    simulationSettings: {
      simulateFailureRate: 0,
      failureType: 'none',
      latencyMs: 120,
    },
  });

  const [stats, setStats] = useState({
    totalIdentities: 0,
    provisionedCount: 0,
    pendingCount: 0,
    failedCount: 0,
    suspendedCount: 0,
    simulatedCount: 0,
    liveCount: 0,
  });

  const [providerHealth, setProviderHealth] = useState(null);
  const [hasEncryptedCredentials, setHasEncryptedCredentials] = useState(false);
  const [credentialsInput, setCredentialsInput] = useState('');

  // Accounts table
  const [accounts, setAccounts] = useState([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsPage, setAccountsPage] = useState(1);
  const [accountsTotal, setAccountsTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');

  // Account details modal
  const [selectedIdentity, setSelectedIdentity] = useState(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);

  // Interactive Live Preview
  const [previewInput, setPreviewInput] = useState({
    firstName: 'Rahul',
    lastName: 'Sharma',
    rollNo: '24015',
    department: 'CSE',
    role: 'student',
  });
  const [previewResult, setPreviewResult] = useState('');

  // Bulk provisioning
  const [bulkPreview, setBulkPreview] = useState([]);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkExecuting, setBulkExecuting] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);

  // Fetch Config & Stats
  const loadConfig = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/api/identity/config');
      if (res.data.success) {
        setConfig((prev) => ({ ...prev, ...(res.data.config || {}) }));
        setStats(res.data.stats || {});
        setHasEncryptedCredentials(!!res.data.hasEncryptedCredentials);
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to load identity configuration');
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  // Fetch Accounts
  const loadAccounts = useCallback(async () => {
    try {
      setAccountsLoading(true);
      const params = {
        page: accountsPage,
        limit: 15,
        search: searchQuery,
        status: statusFilter,
        entityType: roleFilter,
      };
      const res = await api.get('/api/identity/accounts', { params });
      if (res.data.success) {
        setAccounts(res.data.identities || []);
        setAccountsTotal(res.data.pagination?.total || 0);
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to load institutional accounts');
    } finally {
      setAccountsLoading(false);
    }
  }, [accountsPage, searchQuery, statusFilter, roleFilter, toastError]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    if (activeTab === 'accounts') {
      loadAccounts();
    }
  }, [activeTab, loadAccounts]);

  // Update Live Preview when inputs change
  useEffect(() => {
    const updatePreview = async () => {
      try {
        const res = await api.post('/api/identity/preview', previewInput);
        if (res.data.success && res.data.preview) {
          setPreviewResult(res.data.preview.email);
        }
      } catch (e) {
        setPreviewResult(`${previewInput.firstName.toLowerCase()}.${previewInput.lastName.toLowerCase()}@${config.primaryDomain || 'university.edu.in'}`);
      }
    };
    const t = setTimeout(updatePreview, 200);
    return () => clearTimeout(t);
  }, [previewInput, config.primaryDomain]);

  // Save Settings
  const handleSaveConfig = async () => {
    try {
      setSaving(true);
      const res = await api.put('/api/identity/config', config);
      if (res.data.success) {
        toastSuccess('Institutional identity settings updated successfully!');
        loadConfig();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  // Test Provider Connection
  const handleTestConnection = async () => {
    try {
      setTesting(true);
      const res = await api.post('/api/identity/provider/test');
      if (res.data.success) {
        setProviderHealth(res.data);
        toastSuccess(`Provider verified: ${res.data.status.toUpperCase()} (${res.data.latencyMs}ms)`);
      }
    } catch (err) {
      setProviderHealth({ status: 'error', message: err.response?.data?.message || 'Connection failed' });
      toastError(err.response?.data?.message || 'Provider connection probe failed');
    } finally {
      setTesting(false);
    }
  };

  // Save Provider Credentials (AES Encrypted)
  const handleSaveCredentials = async () => {
    if (!credentialsInput.trim()) {
      toastError('Please enter service account JSON or OAuth secrets');
      return;
    }
    try {
      setSaving(true);
      const res = await api.post('/api/identity/provider/credentials', {
        credentials: credentialsInput.trim(),
        provider: config.provider,
      });
      if (res.data.success) {
        toastSuccess('Provider credentials encrypted (AES-256-GCM) and saved!');
        setHasEncryptedCredentials(true);
        setCredentialsInput('');
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to encrypt credentials');
    } finally {
      setSaving(false);
    }
  };

  // Account Actions
  const handleRetryAccount = async (id) => {
    try {
      const res = await api.post(`/api/identity/accounts/${id}/retry`);
      if (res.data.success) {
        toastSuccess('Provisioning operation retried successfully');
        loadAccounts();
        loadConfig();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Retry operation failed');
    }
  };

  const handleSuspendAccount = async (id) => {
    try {
      const res = await api.post(`/api/identity/accounts/${id}/suspend`, { reason: 'Admin dashboard suspension' });
      if (res.data.success) {
        toastSuccess('Account suspended successfully');
        loadAccounts();
        loadConfig();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to suspend account');
    }
  };

  const handleReactivateAccount = async (id) => {
    try {
      const res = await api.post(`/api/identity/accounts/${id}/reactivate`);
      if (res.data.success) {
        toastSuccess('Account reactivated successfully');
        loadAccounts();
        loadConfig();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to reactivate account');
    }
  };

  // Bulk Preview & Execution
  const handleLoadBulkPreview = async (role = 'student') => {
    try {
      setBulkLoading(true);
      setBulkResult(null);
      const res = await api.post('/api/identity/bulk/preview', { role });
      if (res.data.success) {
        setBulkPreview(res.data.previews || []);
        if ((res.data.previews || []).length === 0) {
          toastSuccess('All currently enrolled students already have institutional identities provisioned!');
        }
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to generate bulk preview');
    } finally {
      setBulkLoading(false);
    }
  };

  const handleExecuteBulk = async () => {
    const userIds = bulkPreview.map((p) => p.userId);
    if (!userIds.length) return;

    try {
      setBulkExecuting(true);
      const res = await api.post('/api/identity/bulk/execute', { userIds });
      if (res.data.success) {
        setBulkResult(res.data.results);
        toastSuccess(`Provisioned ${res.data.results?.provisioned || 0} accounts successfully!`);
        setBulkPreview([]);
        loadConfig();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to execute bulk provisioning');
    } finally {
      setBulkExecuting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-ink dark:text-white">
              Institutional Identity & Accounts
            </h1>
            <Badge variant={config.identityMode === 'production' ? 'success' : 'info'}>
              {config.identityMode === 'production' ? 'Production Mode' : 'Simulated (Dev Mode)'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-ink-soft dark:text-ink-faint">
            Automated campus email generation, directory provisioning & lifecycle synchronization
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={handleTestConnection}
            disabled={testing}
            className="flex items-center gap-2"
          >
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Test Directory Connection
          </Button>

          {activeTab === 'policies' || activeTab === 'provider' ? (
            <Button
              variant="primary"
              onClick={handleSaveConfig}
              disabled={saving}
              className="flex items-center gap-2"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Save Changes
            </Button>
          ) : null}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-line dark:border-slate-800">
        <nav className="flex space-x-8">
          {[
            { id: 'overview', label: 'Overview & Status', icon: Server },
            { id: 'provider', label: 'Provider & Domains', icon: Globe },
            { id: 'policies', label: 'Naming & Policies', icon: Sliders },
            { id: 'accounts', label: 'Account Directory', icon: Users },
            { id: 'bulk', label: 'Bulk Provisioning', icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 border-b-2 py-4 text-sm font-medium transition-colors ${
                  active
                    ? 'border-teal-600 text-teal-600 dark:border-teal-400 dark:text-teal-400'
                    : 'border-transparent text-ink-soft hover:border-line hover:text-ink-muted dark:text-ink-faint'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: OVERVIEW & STATUS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Highlight Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card className="p-4">
              <span className="text-xs font-medium uppercase text-ink-soft">Total Identities</span>
              <p className="mt-2 text-2xl font-bold text-ink dark:text-white">{stats.totalIdentities}</p>
              <div className="mt-1 flex items-center gap-1 text-xs text-ink-soft">
                <span>{stats.liveCount} Live</span> • <span>{stats.simulatedCount} Simulated</span>
              </div>
            </Card>

            <Card className="p-4 border-l-4 border-l-emerald-500">
              <span className="text-xs font-medium uppercase text-status-success-text dark:text-emerald-400">
                Provisioned
              </span>
              <p className="mt-2 text-2xl font-bold text-status-success-text dark:text-emerald-400">
                {stats.provisionedCount}
              </p>
              <p className="mt-1 text-xs text-ink-soft">Mailbox & SSO Ready</p>
            </Card>

            <Card className="p-4 border-l-4 border-l-amber-500">
              <span className="text-xs font-medium uppercase text-status-warning-text dark:text-amber-400">Pending</span>
              <p className="mt-2 text-2xl font-bold text-status-warning-text dark:text-amber-400">
                {stats.pendingCount}
              </p>
              <p className="mt-1 text-xs text-ink-soft">Queued in Engine</p>
            </Card>

            <Card className="p-4 border-l-4 border-l-rose-500">
              <span className="text-xs font-medium uppercase text-status-error-text dark:text-rose-400">Failed</span>
              <p className="mt-2 text-2xl font-bold text-status-error-text dark:text-rose-400">{stats.failedCount}</p>
              <p className="mt-1 text-xs text-ink-soft">Action Required</p>
            </Card>

            <Card className="p-4 border-l-4 border-l-slate-400">
              <span className="text-xs font-medium uppercase text-ink-soft">Suspended</span>
              <p className="mt-2 text-2xl font-bold text-ink-muted dark:text-slate-300">
                {stats.suspendedCount}
              </p>
              <p className="mt-1 text-xs text-ink-soft">Access Restricted</p>
            </Card>
          </div>

          {/* Operating Mode Informational Banner */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-5 dark:border-teal-900/50 dark:bg-teal-950/20">
            <div className="flex items-start gap-4">
              <div className="rounded-lg bg-teal-600/10 p-2.5 text-teal-600 dark:text-teal-400">
                <Sparkles className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-ink dark:text-white">
                  {config.identityMode === 'production'
                    ? 'Production Directory Integration Active'
                    : 'Development & Testing Mode Active (Simulated Provider)'}
                </h3>
                <p className="text-sm text-ink-soft dark:text-ink-faint">
                  {config.identityMode === 'production'
                    ? `Account provisioning is securely connected to ${config.provider === 'google_workspace' ? 'Google Workspace for Education' : 'Microsoft 365 Entra ID'} for domain ${config.primaryDomain}.`
                    : 'AttendEase is currently utilizing an isolated, high-performance in-memory simulated directory. It supports full student admission onboarding, collision testing, and bulk lifecycle verification with zero external Google or Microsoft account requirements.'}
                </p>
              </div>
            </div>
          </div>

          {/* Provider Health Check Report */}
          {providerHealth && (
            <Card className="p-5">
              <div className="flex items-center justify-between border-b pb-4 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  <div>
                    <h4 className="font-semibold text-ink dark:text-white">
                      Directory Connectivity Health
                    </h4>
                    <p className="text-xs text-ink-soft">
                      Probe latency: {providerHealth.latencyMs}ms • Mode: {providerHealth.identityMode}
                    </p>
                  </div>
                </div>
                <Badge variant={providerHealth.status === 'healthy' ? 'success' : 'danger'}>
                  {providerHealth.status.toUpperCase()}
                </Badge>
              </div>
              <p className="mt-3 text-sm text-ink-soft dark:text-ink-faint">{providerHealth.message}</p>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: PROVIDER & DOMAINS */}
      {activeTab === 'provider' && (
        <div className="space-y-6">
          <Card className="p-6">
            <h3 className="text-base font-semibold text-ink dark:text-white">
              Identity Provider & Operating Mode
            </h3>
            <p className="mt-1 text-sm text-ink-soft">
              Configure whether this tenant provisions accounts into a real institutional directory or a sandbox.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase text-ink-soft">Operating Mode</label>
                <select
                  value={config.identityMode}
                  onChange={(e) => setConfig({ ...config, identityMode: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-line bg-surface p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="simulated">Simulated Mode (Development / Offline)</option>
                  <option value="production">Production Mode (Real Directory Integration)</option>
                </select>
                <p className="mt-1 text-xs text-ink-faint">
                  Enforces backend isolation. Never touches external APIs in Simulated Mode.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase text-ink-soft">Directory Provider</label>
                <select
                  value={config.provider}
                  onChange={(e) => setConfig({ ...config, provider: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-line bg-surface p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="simulated">Simulated Directory (Fast Local Mock)</option>
                  <option value="google_workspace">Google Workspace for Education</option>
                  <option value="microsoft_365">Microsoft 365 / Microsoft Entra ID</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase text-ink-soft">Primary Domain</label>
                <Input
                  value={config.primaryDomain}
                  onChange={(e) => setConfig({ ...config, primaryDomain: e.target.value })}
                  placeholder="e.g. jecrcu.edu.in"
                  className="mt-1.5"
                />
                <p className="mt-1 text-xs text-ink-faint">
                  Domain suffix applied to all generated student and faculty email addresses.
                </p>
              </div>

              <div className="flex items-center gap-3 pt-6">
                <input
                  type="checkbox"
                  id="enableProvisioning"
                  checked={config.enabled}
                  onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                  className="h-4 w-4 rounded border-line text-teal-600 focus:ring-teal-500"
                />
                <label htmlFor="enableProvisioning" className="text-sm font-medium text-ink-muted dark:text-slate-300">
                  Enable Automated Account Provisioning on Admission
                </label>
              </div>
            </div>
          </Card>

          {/* Production Credential Vault */}
          {config.identityMode === 'production' && (
            <Card className="p-6">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                <h3 className="text-base font-semibold text-ink dark:text-white">
                  Encrypted Provider Credentials Vault (AES-256-GCM)
                </h3>
              </div>
              <p className="mt-1 text-sm text-ink-soft">
                Credentials are encrypted before being persisted in MongoDB. No plain secrets are ever exposed.
              </p>

              <div className="mt-4">
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant={hasEncryptedCredentials ? 'success' : 'warning'}>
                    {hasEncryptedCredentials ? 'Credentials Active' : 'No Credentials Configured'}
                  </Badge>
                </div>

                <textarea
                  value={credentialsInput}
                  onChange={(e) => setCredentialsInput(e.target.value)}
                  placeholder={
                    config.provider === 'google_workspace'
                      ? 'Paste Google Service Account Key JSON here...'
                      : 'Paste Entra ID Client ID & Secret JSON here...'
                  }
                  rows={4}
                  className="w-full rounded-lg border border-line bg-surface-subtle p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                />

                <div className="mt-3 flex justify-end">
                  <Button variant="secondary" onClick={handleSaveCredentials} disabled={saving}>
                    Encrypt & Save Credentials
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* Simulation Controls for Dev Mode */}
          {config.identityMode === 'simulated' && (
            <Card className="p-6">
              <div className="flex items-center gap-2">
                <Sliders className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-semibold text-ink dark:text-white">
                  Simulation & Chaos Engineering Controls
                </h3>
              </div>
              <p className="mt-1 text-sm text-ink-soft">
                Simulate realistic edge cases and failure modes deterministically without external infrastructure.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold uppercase text-ink-soft">Simulated Failure Mode</label>
                  <select
                    value={config.simulationSettings?.failureType || 'none'}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        simulationSettings: { ...config.simulationSettings, failureType: e.target.value },
                      })
                    }
                    className="mt-1.5 w-full rounded-lg border border-line bg-surface p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="none">None (100% Deterministic Success)</option>
                    <option value="duplicate">Conflict: Duplicate Email (409)</option>
                    <option value="timeout">Gateway Timeout (504)</option>
                    <option value="permission">Insufficient Permissions (403)</option>
                    <option value="rate_limit">Rate Quota Exceeded (429)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold uppercase text-ink-soft">
                    Failure Rate ({config.simulationSettings?.simulateFailureRate || 0}%)
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={config.simulationSettings?.simulateFailureRate || 0}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        simulationSettings: {
                          ...config.simulationSettings,
                          simulateFailureRate: parseInt(e.target.value, 10),
                        },
                      })
                    }
                    className="mt-3 w-full"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold uppercase text-ink-soft">
                    Artificial Latency ({config.simulationSettings?.latencyMs || 0}ms)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="3000"
                    value={config.simulationSettings?.latencyMs || 0}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        simulationSettings: {
                          ...config.simulationSettings,
                          latencyMs: parseInt(e.target.value, 10),
                        },
                      })
                    }
                    className="mt-1.5 w-full rounded-lg border border-line bg-surface p-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: NAMING & POLICIES */}
      {activeTab === 'policies' && (
        <div className="space-y-6">
          <Card className="p-6">
            <h3 className="text-base font-semibold text-ink dark:text-white">
              Email Username Naming Convention Engine
            </h3>
            <p className="mt-1 text-sm text-ink-soft">
              Configure how official campus emails are compiled from student and faculty records.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase text-ink-soft">Student Username Pattern</label>
                <select
                  value={config.studentUsernamePattern}
                  onChange={(e) => setConfig({ ...config, studentUsernamePattern: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-line bg-surface p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="{firstName}.{lastName}">john.doe@domain (First.Last)</option>
                  <option value="{firstInitial}{lastName}">jdoe@domain (Initial+Last)</option>
                  <option value="{firstName}{lastName}">johndoe@domain (FirstLast)</option>
                  <option value="{admissionNumber}">24015@domain (Admission/Roll No)</option>
                  <option value="{firstName}.{rollNo}">john.24015@domain (First.Roll)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase text-ink-soft">Collision Resolution Strategy</label>
                <select
                  value={config.collisionStrategy}
                  onChange={(e) => setConfig({ ...config, collisionStrategy: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-line bg-surface p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="append_admission_number">Append Roll / Admission Number (e.g. john.doe.2401)</option>
                  <option value="append_numeric_suffix">Append Numeric Suffix (e.g. john.doe2)</option>
                  <option value="append_department">Append Department (e.g. john.doe.cse)</option>
                  <option value="fail_and_alert">Fail & Alert Administrator</option>
                </select>
              </div>
            </div>

            {/* Interactive Live Preview Box */}
            <div className="mt-8 rounded-xl border border-teal-200 bg-surface-subtle p-5 dark:border-slate-800 dark:bg-slate-900/60">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                Interactive Live Preview Engine
              </span>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div>
                  <label className="text-xs text-ink-soft">First Name</label>
                  <Input
                    value={previewInput.firstName}
                    onChange={(e) => setPreviewInput({ ...previewInput, firstName: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs text-ink-soft">Last Name</label>
                  <Input
                    value={previewInput.lastName}
                    onChange={(e) => setPreviewInput({ ...previewInput, lastName: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs text-ink-soft">Roll / Admission No</label>
                  <Input
                    value={previewInput.rollNo}
                    onChange={(e) => setPreviewInput({ ...previewInput, rollNo: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs text-ink-soft">Department</label>
                  <Input
                    value={previewInput.department}
                    onChange={(e) => setPreviewInput({ ...previewInput, department: e.target.value })}
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between rounded-lg bg-surface p-4 shadow-sm dark:bg-slate-800">
                <span className="text-sm font-medium text-ink-soft dark:text-ink-faint">
                  Resulting Institutional Email:
                </span>
                <code className="text-base font-bold text-teal-600 dark:text-teal-400">
                  {previewResult || 'Calculating...'}
                </code>
              </div>
            </div>
          </Card>

          {/* Lifecycle & Departure Policies */}
          <Card className="p-6">
            <h3 className="text-base font-semibold text-ink dark:text-white">
              Lifecycle Policies & Dual Email Routing
            </h3>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase text-ink-soft">Student Graduation Policy</label>
                <select
                  value={config.graduationPolicy}
                  onChange={(e) => setConfig({ ...config, graduationPolicy: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-line bg-surface p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="suspend">Suspend Directory Account on Graduation</option>
                  <option value="retain">Retain Active Mailbox</option>
                  <option value="alumni_domain">Transition to Alumni Subdomain</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase text-ink-soft">Faculty Departure Policy</label>
                <select
                  value={config.departurePolicy}
                  onChange={(e) => setConfig({ ...config, departurePolicy: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-line bg-surface p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="suspend">Suspend Directory Account on Departure</option>
                  <option value="delete">Delete Account Permanently</option>
                </select>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="notifyPersonal"
                  checked={config.notifyPersonalEmailOnProvision}
                  onChange={(e) => setConfig({ ...config, notifyPersonalEmailOnProvision: e.target.checked })}
                  className="h-4 w-4 rounded border-line text-teal-600 focus:ring-teal-500"
                />
                <label htmlFor="notifyPersonal" className="text-sm font-medium text-ink-muted dark:text-slate-300">
                  Send Welcome & Activation Package to Personal Email
                </label>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: ACCOUNT DIRECTORY */}
      {activeTab === 'accounts' && (
        <div className="space-y-6">
          <Card className="p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-faint" />
                <input
                  type="text"
                  placeholder="Search by campus email, personal email, name or roll..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setAccountsPage(1);
                  }}
                  className="w-full rounded-lg border border-line bg-surface pl-9 pr-4 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-line bg-surface p-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="provisioned">Provisioned</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                  <option value="suspended">Suspended</option>
                </select>

                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="rounded-lg border border-line bg-surface p-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="all">All Roles</option>
                  <option value="student">Students</option>
                  <option value="faculty">Faculty</option>
                </select>
              </div>
            </div>
          </Card>

          {/* Table */}
          <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm text-ink-soft dark:text-ink-faint">
              <thead className="border-b bg-surface-subtle text-xs uppercase text-ink-soft dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-6 py-4">User & Role</th>
                  <th className="px-6 py-4">Official Campus Email</th>
                  <th className="px-6 py-4">Personal Email</th>
                  <th className="px-6 py-4">Provider & Mode</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60 dark:divide-slate-800">
                {accountsLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center">
                      <Loader2 className="mx-auto h-6 w-6 animate-spin text-teal-600" />
                    </td>
                  </tr>
                ) : accounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-ink-soft">
                      No institutional identity accounts found matching query.
                    </td>
                  </tr>
                ) : (
                  accounts.map((acc) => (
                    <tr key={acc._id} className="hover:bg-surface-subtle/60 dark:hover:bg-slate-800/40">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-ink dark:text-white">
                          {acc.userId?.name || 'Academic User'}
                        </div>
                        <div className="text-xs text-ink-faint">
                          {acc.entityType?.toUpperCase()} • Roll: {acc.userId?.rollNo || 'N/A'}
                        </div>
                      </td>

                      <td className="px-6 py-4 font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                        {acc.collegeEmail}
                      </td>

                      <td className="px-6 py-4 text-xs text-ink-soft">{acc.personalEmail}</td>

                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={acc.isSimulated ? 'neutral' : 'info'}>
                            {acc.isSimulated ? 'SIMULATED' : 'LIVE'}
                          </Badge>
                          <span className="text-xs text-ink-faint capitalize">{acc.provider}</span>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <Badge
                          variant={
                            acc.provisioningStatus === 'provisioned'
                              ? 'success'
                              : acc.provisioningStatus === 'failed'
                              ? 'danger'
                              : acc.provisioningStatus === 'suspended'
                              ? 'warning'
                              : 'neutral'
                          }
                        >
                          {acc.provisioningStatus?.toUpperCase()}
                        </Badge>
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {acc.provisioningStatus === 'failed' && (
                            <button
                              onClick={() => handleRetryAccount(acc._id)}
                              className="rounded px-2 py-1 text-xs font-medium text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                              title="Retry Provisioning"
                            >
                              Retry
                            </button>
                          )}

                          {acc.provisioningStatus === 'provisioned' && (
                            <button
                              onClick={() => handleSuspendAccount(acc._id)}
                              className="rounded px-2 py-1 text-xs font-medium text-status-warning-text hover:bg-status-warning-bg dark:hover:bg-amber-950/40"
                              title="Suspend Account"
                            >
                              Suspend
                            </button>
                          )}

                          {acc.provisioningStatus === 'suspended' && (
                            <button
                              onClick={() => handleReactivateAccount(acc._id)}
                              className="rounded px-2 py-1 text-xs font-medium text-status-success-text hover:bg-status-success-bg dark:hover:bg-emerald-950/40"
                              title="Reactivate Account"
                            >
                              Reactivate
                            </button>
                          )}

                          <button
                            onClick={() => {
                              setSelectedIdentity(acc);
                              setDetailsModalOpen(true);
                            }}
                            className="rounded p-1 text-ink-faint hover:text-ink-soft dark:hover:text-white"
                            title="Inspect Details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: BULK PROVISIONING */}
      {activeTab === 'bulk' && (
        <div className="space-y-6">
          <Card className="p-6">
            <h3 className="text-base font-semibold text-ink dark:text-white">
              Bulk Enrolled Student Account Provisioning
            </h3>
            <p className="mt-1 text-sm text-ink-soft">
              Detects students enrolled in the system who have not yet received official institutional email addresses,
              previews their proposed usernames, and provisions them in a reliable asynchronous batch.
            </p>

            <div className="mt-5 flex items-center gap-3">
              <Button
                variant="outline"
                onClick={() => handleLoadBulkPreview('student')}
                disabled={bulkLoading}
              >
                {bulkLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Search className="h-4 w-4 mr-2" />}
                Discover Unprovisioned Students
              </Button>

              <Button
                variant="outline"
                onClick={() => handleLoadBulkPreview('teacher')}
                disabled={bulkLoading}
              >
                Discover Unprovisioned Faculty
              </Button>

              {bulkPreview.length > 0 && (
                <Button
                  variant="primary"
                  onClick={handleExecuteBulk}
                  disabled={bulkExecuting}
                  className="flex items-center gap-2"
                >
                  {bulkExecuting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Execute Provisioning for {bulkPreview.length} Accounts
                </Button>
              )}
            </div>
          </Card>

          {/* Bulk Preview Table */}
          {bulkPreview.length > 0 && (
            <Card className="p-6">
              <h4 className="font-semibold text-ink dark:text-white">
                Proposed Accounts Preview ({bulkPreview.length})
              </h4>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-surface-subtle text-xs uppercase text-ink-soft dark:border-slate-800 dark:bg-slate-950">
                    <tr>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3">Roll Number</th>
                      <th className="px-4 py-3">Personal Email</th>
                      <th className="px-4 py-3">Proposed Institutional Email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y dark:divide-slate-800">
                    {bulkPreview.map((item) => (
                      <tr key={item.userId}>
                        <td className="px-4 py-3 font-medium text-ink dark:text-white">{item.name}</td>
                        <td className="px-4 py-3 text-xs text-ink-soft">{item.rollNo || 'N/A'}</td>
                        <td className="px-4 py-3 text-xs text-ink-soft">{item.personalEmail}</td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                          {item.proposedEmail}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Execution Results */}
          {bulkResult && (
            <Card className="p-6 border-l-4 border-l-emerald-500">
              <h4 className="font-semibold text-ink dark:text-white">Batch Provisioning Completed</h4>
              <p className="mt-1 text-sm text-ink-soft dark:text-ink-faint">
                Successfully provisioned <strong>{bulkResult.provisioned}</strong> accounts. Failed:{' '}
                <strong>{bulkResult.failed}</strong>.
              </p>
            </Card>
          )}
        </div>
      )}

      {/* Account Details Modal */}
      {detailsModalOpen && selectedIdentity && (
        <Modal
          isOpen={detailsModalOpen}
          onClose={() => setDetailsModalOpen(false)}
          title="Institutional Identity Details"
        >
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4 rounded-lg bg-surface-subtle p-4 dark:bg-slate-900">
              <div>
                <span className="text-xs text-ink-faint">Campus Email</span>
                <p className="font-mono text-sm font-bold text-teal-600 dark:text-teal-400">
                  {selectedIdentity.collegeEmail}
                </p>
              </div>
              <div>
                <span className="text-xs text-ink-faint">Personal Email</span>
                <p className="text-sm text-ink-muted dark:text-slate-300">{selectedIdentity.personalEmail}</p>
              </div>
              <div>
                <span className="text-xs text-ink-faint">External Provider ID</span>
                <p className="font-mono text-xs text-ink-soft">{selectedIdentity.externalUserId || 'None'}</p>
              </div>
              <div>
                <span className="text-xs text-ink-faint">Provisioning Step</span>
                <p className="text-xs font-semibold text-ink-muted dark:text-slate-300">
                  {selectedIdentity.provisioningStep?.toUpperCase()}
                </p>
              </div>
            </div>

            {selectedIdentity.lastError?.message && (
              <div className="rounded-lg border border-status-error-border bg-status-error-bg p-3 text-xs text-status-error-text dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-400">
                <strong>Last Error:</strong> {selectedIdentity.lastError.message}
              </div>
            )}

            <div>
              <h5 className="font-semibold text-ink dark:text-white mb-2">Audit History</h5>
              <div className="max-h-48 overflow-y-auto space-y-2">
                {(selectedIdentity.operationHistory || []).map((op, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs border-b pb-1 dark:border-slate-800">
                    <span className="font-medium text-ink-muted dark:text-slate-300">{op.action}</span>
                    <Badge variant={op.status === 'success' ? 'success' : 'danger'}>{op.status}</Badge>
                    <span className="text-ink-faint">{new Date(op.timestamp).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

