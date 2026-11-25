// src/component/SuperAdmin/PlanManager.jsx
import { useConfirm } from '../../contexts/ConfirmContext';
// Redesigned with Academic Precision System (redesign/DESIGN.md)
// Enterprise Subscription Tiers, Module Entitlements, Capacity Quotas, and Dynamic Module Registry
import React, { useState, useEffect, useMemo } from "react";
import {
  Package,
  Plus,
  Edit,
  Trash2,
  Check,
  AlertCircle,
  Save,
  Crown,
  Sparkles,
  CheckCircle2,
  Layers,
  Users,
  HardDrive,
  RefreshCw,
  X,
  Search,
  Sliders,
  CheckSquare,
  Square,
  Info,
  ShieldCheck,
  Tag,
} from "lucide-react";
import api from "../../utils/api";
import EmptyState from "../common/ui/EmptyState";
import Modal from "../common/ui/Modal";

export const SYSTEM_MODULE_CATEGORIES = [
  {
    id: "academic",
    title: "Academic & Core",
    description: "Core daily operations, scheduling, and structures",
    modules: [
      { key: "attendance", label: "Attendance Engine" },
      { key: "academicStructure", label: "Academic Structure (Courses & Branches)" },
      { key: "timetable", label: "Timetable & Schedules" },
      { key: "calendar", label: "Academic Calendar" },
      { key: "alerts", label: "Alerts & Notifications" },
      { key: "reports", label: "Reports & Exports" },
      { key: "biometricAttendance", label: "AI Face Biometrics" },
    ],
  },
  {
    id: "examinations",
    title: "Examinations & Grading",
    description: "Exam schedules, hall tickets, seating, and grading",
    modules: [
      { key: "examManagement", label: "Exam Management" },
      { key: "examStructure", label: "Exam Structure & Evaluation" },
      { key: "examSeating", label: "Exam Seating & Hall Tickets" },
    ],
  },
  {
    id: "finance_hr",
    title: "Finance & Human Resources",
    description: "Fee management, staff payroll, and leave management",
    modules: [
      { key: "financeManagement", label: "Fees & Ledger" },
      { key: "hrManagement", label: "Staff Payroll & HR Management" },
    ],
  },
  {
    id: "campus_access",
    title: "Campus Life, Access & Portals",
    description: "Physical security, events, library, LMS, and parents",
    modules: [
      { key: "campusAccess", label: "Campus Turnstile & Gate Terminal" },
      { key: "campusEvents", label: "Campus Events Management" },
      { key: "libraryManagement", label: "Library Catalog & Circulation" },
      { key: "lms", label: "Course Hub (LMS)" },
      { key: "parentPortal", label: "Parent & Guardian Portal" },
    ],
  },
  {
    id: "enterprise_governance",
    title: "Enterprise, Portals & Governance",
    description: "RBAC, public CMS, data migrations, SLAs, and white-labeling",
    modules: [
      { key: "customRoles", label: "Custom RBAC & Granular Roles" },
      { key: "portalCMS", label: "Public Portal & CMS Builder" },
      { key: "erpMigration", label: "ERP Migration Wizard" },
      { key: "slaMonitoring", label: "SLA & Reliability Ledger" },
      { key: "customBranding", label: "Custom Domain & Branding" },
      { key: "whiteLabel", label: "Full White-labeling" },
      { key: "bulkOperations", label: "Bulk Student & Faculty Imports" },
      { key: "dataExport", label: "Automated Data Exports" },
      { key: "analytics", label: "Institutional Analytics" },
      { key: "apiAccess", label: "REST API Gateway" },
      { key: "prioritySupport", label: "Priority Helpdesk SLA" },
      { key: "dedicatedSupport", label: "Dedicated Account Director" },
    ],
  },
];

// Flat lookup for labels
const FLAT_MODULE_LOOKUP = {};
SYSTEM_MODULE_CATEGORIES.forEach((cat) => {
  cat.modules.forEach((m) => {
    FLAT_MODULE_LOOKUP[m.key] = m.label;
  });
});

const PlanManager = () => {
  const confirm = useConfirm();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);

  // Quick viewer modal for inspecting all active modules of a plan
  const [viewingModulesPlan, setViewingModulesPlan] = useState(null);

  // Form states
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    description: "",
    monthly: 0,
    yearly: 0,
    currency: "INR",
    maxStudents: 50,
    maxTeachers: 5,
    maxAdmins: 1,
    maxStorageMB: 100,
    sortOrder: 0,
    isPopular: false,
    modules: {},
  });

  // Dynamic custom modules added by SuperAdmin (key -> label)
  const [customModulesRegistry, setCustomModulesRegistry] = useState(() => {
    try {
      const saved = localStorage.getItem("attendease_custom_modules");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Track modules marked for permanent deletion during edit
  const [pendingRemovedModules, setPendingRemovedModules] = useState([]);

  // Modal UI filters & controls
  const [moduleSearch, setModuleSearch] = useState("");
  const [selectedCategoryTab, setSelectedCategoryTab] = useState("all");
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [customInputKey, setCustomInputKey] = useState("");
  const [customInputLabel, setCustomInputLabel] = useState("");

  useEffect(() => {
    fetchPlans();
  }, []);

  useEffect(() => {
    if (error || success) {
      const t = setTimeout(() => {
        setError(null);
        setSuccess(null);
      }, 4000);
      return () => clearTimeout(t);
    }
  }, [error, success]);

  const fetchPlans = async () => {
    try {
      setLoading(true);
      const res = await api.get("/billing/plans");
      const fetchedPlans = res.data.data || [];
      setPlans(fetchedPlans);

      // Auto-discover any unknown module keys present in existing database plans
      const discovered = {};
      fetchedPlans.forEach((plan) => {
        if (plan.modules && typeof plan.modules === "object") {
          Object.keys(plan.modules).forEach((k) => {
            if (!FLAT_MODULE_LOOKUP[k]) {
              // Convert camelCase or snake_case to Title Case label
              const autoLabel = k
                .replace(/([A-Z])/g, " $1")
                .replace(/_/g, " ")
                .replace(/^./, (s) => s.toUpperCase());
              discovered[k] = autoLabel;
            }
          });
        }
      });

      if (Object.keys(discovered).length > 0) {
        setCustomModulesRegistry((prev) => {
          const merged = { ...discovered, ...prev };
          try {
            localStorage.setItem("attendease_custom_modules", JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to fetch plans");
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditingPlan(null);
    setPendingRemovedModules([]);
    setModuleSearch("");
    setSelectedCategoryTab("all");
    setFormData({
      name: "",
      code: "",
      description: "",
      monthly: 0,
      yearly: 0,
      currency: "INR",
      maxStudents: 50,
      maxTeachers: 5,
      maxAdmins: 1,
      maxStorageMB: 100,
      sortOrder: 0,
      isPopular: false,
      modules: { attendance: true },
    });
    setShowForm(true);
  };

  const openEdit = (plan) => {
    setEditingPlan(plan);
    setPendingRemovedModules([]);
    setModuleSearch("");
    setSelectedCategoryTab("all");
    setFormData({
      name: plan.name,
      code: plan.code,
      description: plan.description || "",
      monthly: plan.pricing?.monthly || 0,
      yearly: plan.pricing?.yearly || 0,
      currency: plan.pricing?.currency || "INR",
      maxStudents: plan.limits?.maxStudents || 50,
      maxTeachers: plan.limits?.maxTeachers || 5,
      maxAdmins: plan.limits?.maxAdmins || 1,
      maxStorageMB: plan.limits?.maxStorageMB || 100,
      sortOrder: plan.sortOrder || 0,
      isPopular: plan.isPopular || false,
      modules: plan.modules ? { ...plan.modules } : {},
    });
    setShowForm(true);
  };

  const toggleModule = (key) => {
    setFormData((prev) => ({
      ...prev,
      modules: { ...prev.modules, [key]: !prev.modules[key] },
    }));
  };

  const handleToggleCategory = (categoryModules, shouldEnable) => {
    setFormData((prev) => {
      const nextModules = { ...prev.modules };
      categoryModules.forEach((m) => {
        nextModules[m.key] = shouldEnable;
      });
      return { ...prev, modules: nextModules };
    });
  };

  const handleAddCustomModule = (e) => {
    e.preventDefault();
    const cleanKey = customInputKey.trim().replace(/\s+/g, "");
    const cleanLabel = customInputLabel.trim() || cleanKey;

    if (!cleanKey) return;

    // Register into custom modules registry
    const updatedRegistry = { ...customModulesRegistry, [cleanKey]: cleanLabel };
    setCustomModulesRegistry(updatedRegistry);
    try {
      localStorage.setItem("attendease_custom_modules", JSON.stringify(updatedRegistry));
    } catch {}

    // Enable in current form
    setFormData((prev) => ({
      ...prev,
      modules: {
        ...prev.modules,
        [cleanKey]: true,
      },
    }));

    // If was previously pending removal, unmark it
    setPendingRemovedModules((prev) => prev.filter((k) => k !== cleanKey));

    setCustomInputKey("");
    setCustomInputLabel("");
    setShowAddCustomModal(false);
    setSuccess(`Custom module "${cleanLabel}" added and enabled`);
  };

  const handleRemoveCustomModule = async (key, label) => {
    if (!(await confirm({ title: "Remove Custom Module", description: `Remove module "${label || key}" from this tier?`, confirmLabel: "Remove" }))) return;

    setFormData((prev) => {
      const nextModules = { ...prev.modules };
      delete nextModules[key];
      return { ...prev, modules: nextModules };
    });

    setPendingRemovedModules((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.code) {
      setError("Plan Name and Unique Code are required");
      return;
    }
    try {
      const payload = {
        name: formData.name,
        code: formData.code.toLowerCase().trim(),
        description: formData.description,
        pricing: {
          monthly: parseFloat(formData.monthly) || 0,
          yearly: parseFloat(formData.yearly) || 0,
          currency: formData.currency || "INR",
        },
        limits: {
          maxStudents: parseInt(formData.maxStudents, 10) || 50,
          maxTeachers: parseInt(formData.maxTeachers, 10) || 5,
          maxAdmins: parseInt(formData.maxAdmins, 10) || 1,
          maxStorageMB: parseInt(formData.maxStorageMB, 10) || 100,
        },
        modules: formData.modules,
        removeModules: pendingRemovedModules,
        sortOrder: parseInt(formData.sortOrder, 10) || 0,
        isPopular: formData.isPopular,
      };

      if (editingPlan) {
        await api.put(`/admin/plans/${editingPlan._id}`, payload);
        setSuccess(`Plan tier "${formData.name}" updated with instant tenant synchronization`);
      } else {
        await api.post("/admin/plans", payload);
        setSuccess(`New plan tier "${formData.name}" provisioned successfully`);
      }
      setShowForm(false);
      fetchPlans();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save plan");
    }
  };

  const handleDelete = async (id) => {
    if (!(await confirm({ title: "Deactivate Plan Tier", description: "Deactivate this subscription plan tier?", confirmLabel: "Deactivate" }))) return;
    try {
      await api.delete(`/admin/plans/${id}`);
      setSuccess("Plan deactivated successfully");
      fetchPlans();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete plan");
    }
  };

  const formatCurrency = (amount, currency = "INR") => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
    }).format(amount || 0);
  };

  // Compile full categorized module tree including dynamic custom modules
  const allCategoriesWithCustom = useMemo(() => {
    const categories = SYSTEM_MODULE_CATEGORIES.map((cat) => ({
      ...cat,
      modules: [...cat.modules],
    }));

    // Find any custom keys that are in formData.modules or customModulesRegistry
    const allKnownKeys = new Set();
    categories.forEach((cat) => cat.modules.forEach((m) => allKnownKeys.add(m.key)));

    const customList = [];
    const combinedCustomKeys = new Set([
      ...Object.keys(customModulesRegistry),
      ...Object.keys(formData.modules || {}),
    ]);

    combinedCustomKeys.forEach((k) => {
      if (!allKnownKeys.has(k)) {
        customList.push({
          key: k,
          label: customModulesRegistry[k] || FLAT_MODULE_LOOKUP[k] || k,
          isCustom: true,
        });
      }
    });

    if (customList.length > 0) {
      categories.push({
        id: "custom",
        title: "Dynamic & Custom Modules",
        description: "Custom capabilities provisioned without code redeployment",
        modules: customList,
      });
    }

    return categories;
  }, [customModulesRegistry, formData.modules]);

  // Filtered categories based on search and category tab
  const filteredCategories = useMemo(() => {
    const q = moduleSearch.toLowerCase().trim();
    return allCategoriesWithCustom
      .filter((cat) => selectedCategoryTab === "all" || cat.id === selectedCategoryTab)
      .map((cat) => {
        const matchingModules = cat.modules.filter((m) => {
          if (!q) return true;
          return (
            m.key.toLowerCase().includes(q) ||
            m.label.toLowerCase().includes(q) ||
            cat.title.toLowerCase().includes(q)
          );
        });
        return { ...cat, modules: matchingModules };
      })
      .filter((cat) => cat.modules.length > 0);
  }, [allCategoriesWithCustom, moduleSearch, selectedCategoryTab]);

  // Quick helper to get module display name
  const getModuleLabel = (key) => {
    return customModulesRegistry[key] || FLAT_MODULE_LOOKUP[key] || key;
  };

  return (
    <div className="space-y-6 font-sans antialiased text-ink">
      {/* 1. Header Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-1">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Subscription Tiers & Licensing Plans
            </h1>
          </div>
          <p className="text-sm text-ink-soft max-w-3xl leading-relaxed">
            Configure institutional pricing tiers, quotas, and feature module entitlements. Any module
            added, removed, or toggled propagates instantly across all connected tenant portals.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchPlans}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-surface hover:bg-surface-subtle text-ink-muted border border-line rounded-xl text-xs font-semibold shadow-xs transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5 text-primary" />
            <span>Refresh</span>
          </button>

          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-semibold shadow-sm transition-all hover:shadow hover:-translate-y-0.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New Plan</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {success && (
        <div className="rounded-xl p-3.5 bg-status-success-bg border border-status-success-border text-status-success-text text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl p-3.5 bg-status-error-bg border border-status-error-border text-status-error-text text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Plans Grid */}
      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 bg-surface rounded-2xl border border-line/80 p-6 animate-pulse" />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <EmptyState
          title="No subscription plans configured"
          description="Create your initial pricing tiers to begin onboarding institution campuses."
          icon={Package}
        />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans
            .filter((p) => p.isActive !== false)
            .map((plan) => {
              const activeModuleEntries = Object.entries(plan.modules || {}).filter(
                ([, enabled]) => !!enabled
              );
              const activeCount = activeModuleEntries.length;

              return (
                <div
                  key={plan._id}
                  className={`bg-surface rounded-2xl border shadow-sm transition-all flex flex-col justify-between relative p-6 group ${
                    plan.isPopular
                      ? "border-primary/80 ring-2 ring-primary/10 hover:shadow-md"
                      : "border-line/90 hover:border-line hover:shadow-md"
                  }`}
                >
                  {/* Popular Ribbon */}
                  {plan.isPopular && (
                    <div className="absolute -top-3 right-6 bg-primary text-white text-[10px] font-bold uppercase tracking-wider px-3 py-0.5 rounded-full shadow-xs flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      <span>Recommended</span>
                    </div>
                  )}

                  <div>
                    {/* Title & Code */}
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-lg font-bold text-ink group-hover:text-primary transition-colors">
                        {plan.name}
                      </h3>
                      <span className="font-mono text-[10px] font-bold text-ink-soft bg-surface-container px-2 py-0.5 rounded uppercase">
                        {plan.code}
                      </span>
                    </div>

                    <p className="text-xs text-ink-soft mb-4 min-h-[32px] leading-relaxed">
                      {plan.description || "Comprehensive campus operations package."}
                    </p>

                    {/* Pricing Display */}
                    <div className="pb-4 mb-4 border-b border-line/60">
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-black text-ink tabular-nums font-sans">
                          {formatCurrency(plan.pricing?.monthly, plan.pricing?.currency)}
                        </span>
                        <span className="text-xs text-ink-faint font-medium">/ month</span>
                      </div>
                      {plan.pricing?.yearly > 0 && (
                        <span className="text-[11px] text-ink-soft font-mono mt-0.5 block">
                          or {formatCurrency(plan.pricing?.yearly, plan.pricing?.currency)} billed annually
                        </span>
                      )}
                    </div>

                    {/* Quota Highlights */}
                    <div className="grid grid-cols-2 gap-2 text-xs mb-5">
                      <div className="p-2.5 bg-surface-subtle border border-line/60 rounded-xl">
                        <span className="text-[10px] uppercase font-bold text-ink-faint block">Students</span>
                        <span className="font-mono font-bold text-ink">
                          {plan.limits?.maxStudents?.toLocaleString() || "Unlimited"}
                        </span>
                      </div>
                      <div className="p-2.5 bg-surface-subtle border border-line/60 rounded-xl">
                        <span className="text-[10px] uppercase font-bold text-ink-faint block">Faculty</span>
                        <span className="font-mono font-bold text-ink">
                          {plan.limits?.maxTeachers?.toLocaleString() || "Unlimited"}
                        </span>
                      </div>
                      <div className="p-2.5 bg-surface-subtle border border-line/60 rounded-xl">
                        <span className="text-[10px] uppercase font-bold text-ink-faint block">Admins</span>
                        <span className="font-mono font-bold text-ink">
                          {plan.limits?.maxAdmins?.toLocaleString() || "1"}
                        </span>
                      </div>
                      <div className="p-2.5 bg-surface-subtle border border-line/60 rounded-xl">
                        <span className="text-[10px] uppercase font-bold text-ink-faint block">Storage</span>
                        <span className="font-mono font-bold text-ink">
                          {plan.limits?.maxStorageMB ? `${plan.limits.maxStorageMB} MB` : "Shared"}
                        </span>
                      </div>
                    </div>

                    {/* Entitlement Modules Summary */}
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">
                          Entitled Modules
                        </span>
                        <span className="text-[11px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                          {activeCount} active
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {activeModuleEntries.slice(0, 5).map(([key]) => (
                          <div key={key} className="flex items-center gap-2 text-ink-muted">
                            <Check className="w-3.5 h-3.5 text-status-success-text shrink-0" />
                            <span className="truncate">{getModuleLabel(key)}</span>
                          </div>
                        ))}
                      </div>

                      {activeCount > 5 ? (
                        <button
                          type="button"
                          onClick={() => setViewingModulesPlan(plan)}
                          className="text-[11px] text-primary hover:text-primary-dark font-semibold inline-flex items-center gap-1 pt-1 underline"
                        >
                          <span>+ {activeCount - 5} more modules (inspect all)</span>
                        </button>
                      ) : activeCount === 0 ? (
                        <span className="text-[11px] text-ink-faint italic">No modules enabled</span>
                      ) : null}
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="flex items-center justify-between pt-4 mt-6 border-t border-line/60">
                    <button
                      onClick={() => openEdit(plan)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink-muted hover:text-primary hover:bg-surface-subtle rounded-xl transition"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>Edit Modules & Quotas</span>
                    </button>

                    <button
                      onClick={() => handleDelete(plan._id)}
                      className="p-1.5 text-ink-faint hover:text-status-error-text hover:bg-status-error-bg rounded-lg transition"
                      title="Deactivate Tier"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* 3. Create / Edit Modal */}
      <Modal
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        title={editingPlan ? `Edit Tier: ${editingPlan.name} (${editingPlan.code})` : "Create New Subscription Plan"}
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5 text-xs max-h-[80vh] overflow-y-auto pr-1">
          {/* Basic Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-ink-muted mb-1">Plan Name *</label>
              <input
                type="text"
                placeholder="e.g. University Enterprise"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 text-ink"
              />
            </div>
            <div>
              <label className="block font-bold text-ink-muted mb-1">Plan Code * (Unique identifier)</label>
              <input
                type="text"
                placeholder="e.g. enterprise_v2"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                required
                disabled={!!editingPlan}
                className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 font-mono text-ink disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-ink-muted mb-1">Description</label>
            <textarea
              rows={2}
              placeholder="Short description of this tier's target institution profile..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 text-ink"
            />
          </div>

          {/* Pricing & Sort */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-ink-muted mb-1">Monthly Rate (INR)</label>
              <input
                type="number"
                min="0"
                value={formData.monthly}
                onChange={(e) => setFormData({ ...formData, monthly: e.target.value })}
                className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl font-mono text-ink outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-ink-muted mb-1">Yearly Rate (INR)</label>
              <input
                type="number"
                min="0"
                value={formData.yearly}
                onChange={(e) => setFormData({ ...formData, yearly: e.target.value })}
                className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl font-mono text-ink outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-ink-muted mb-1">Display Sort Order</label>
              <input
                type="number"
                value={formData.sortOrder}
                onChange={(e) => setFormData({ ...formData, sortOrder: e.target.value })}
                className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl font-mono text-ink outline-none"
              />
            </div>
          </div>

          {/* Quotas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-ink-muted mb-1">Max Students</label>
              <input
                type="number"
                value={formData.maxStudents}
                onChange={(e) => setFormData({ ...formData, maxStudents: e.target.value })}
                className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl font-mono text-ink outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-ink-muted mb-1">Max Faculty</label>
              <input
                type="number"
                value={formData.maxTeachers}
                onChange={(e) => setFormData({ ...formData, maxTeachers: e.target.value })}
                className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl font-mono text-ink outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-ink-muted mb-1">Max Admins</label>
              <input
                type="number"
                value={formData.maxAdmins}
                onChange={(e) => setFormData({ ...formData, maxAdmins: e.target.value })}
                className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl font-mono text-ink outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-ink-muted mb-1">Storage (MB)</label>
              <input
                type="number"
                value={formData.maxStorageMB}
                onChange={(e) => setFormData({ ...formData, maxStorageMB: e.target.value })}
                className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl font-mono text-ink outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="isPopular"
              checked={formData.isPopular}
              onChange={(e) => setFormData({ ...formData, isPopular: e.target.checked })}
              className="w-4 h-4 rounded text-primary border-line focus:ring-primary/20 accent-primary"
            />
            <label htmlFor="isPopular" className="text-xs font-semibold text-ink-muted">
              Highlight as "Recommended / Most Popular" Tier
            </label>
          </div>

          {/* Module Entitlements Section */}
          <div className="pt-4 border-t border-line space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm text-ink">Module Entitlements Matrix</span>
                  <span className="text-[10px] font-bold text-status-success-text bg-status-success-bg px-2 py-0.5 rounded-full">
                    {Object.values(formData.modules || {}).filter(Boolean).length} enabled
                  </span>
                </div>
                <p className="text-[11px] text-ink-soft">
                  Toggle capabilities or provision arbitrary new modules directly into this plan.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAddCustomModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-xs transition"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                <span>Add Custom Module</span>
              </button>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
              <div className="relative flex-1 w-full">
                <Search className="w-3.5 h-3.5 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search modules (e.g. gate, exam, payroll, cms)..."
                  value={moduleSearch}
                  onChange={(e) => setModuleSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-surface border border-line rounded-xl text-xs outline-none focus:ring-2 focus:ring-primary/20"
                />
                {moduleSearch && (
                  <button
                    type="button"
                    onClick={() => setModuleSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink-soft"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Category selector pills */}
              <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryTab("all")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                    selectedCategoryTab === "all"
                      ? "bg-primary text-white"
                      : "bg-surface-container text-ink-soft hover:bg-surface-container-high"
                  }`}
                >
                  All Categories
                </button>
                {allCategoriesWithCustom.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryTab(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                      selectedCategoryTab === cat.id
                        ? "bg-primary text-white"
                        : "bg-surface-container text-ink-soft hover:bg-surface-container-high"
                    }`}
                  >
                    {cat.title.split("&")[0].trim()}
                  </button>
                ))}
              </div>
            </div>

            {/* Categorized Modules List */}
            <div className="space-y-4 max-h-72 overflow-y-auto p-3 bg-surface-subtle/70 rounded-2xl border border-line">
              {filteredCategories.length === 0 ? (
                <div className="text-center py-8 text-ink-faint">
                  <p className="text-xs">No modules matching "{moduleSearch}"</p>
                </div>
              ) : (
                filteredCategories.map((category) => {
                  const allActiveInCategory = category.modules.every((m) => !!formData.modules[m.key]);

                  return (
                    <div key={category.id} className="bg-surface rounded-xl border border-line/90 p-3 shadow-2xs">
                      {/* Category Header */}
                      <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-line/60">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs text-ink">{category.title}</span>
                            <span className="text-[10px] text-ink-faint font-normal">
                              ({category.modules.filter((m) => !!formData.modules[m.key]).length}/{category.modules.length})
                            </span>
                          </div>
                          <span className="text-[10px] text-ink-faint block">{category.description}</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleCategory(category.modules, !allActiveInCategory)}
                            className="text-[10px] font-semibold text-primary hover:text-primary-dark hover:underline px-1.5 py-0.5 rounded"
                          >
                            {allActiveInCategory ? "Disable All" : "Enable All"}
                          </button>
                        </div>
                      </div>

                      {/* Module Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {category.modules.map((m) => {
                          const active = !!formData.modules[m.key];
                          return (
                            <div
                              key={m.key}
                              className={`flex items-center justify-between p-2 rounded-lg border text-left transition ${
                                active
                                  ? "bg-primary-soft/40 border-primary/30 text-primary-dark"
                                  : "bg-surface-subtle/60 border-line/80 text-ink-soft hover:bg-surface-container"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => toggleModule(m.key)}
                                className="flex-1 flex items-center gap-2 text-left min-w-0 pr-2"
                              >
                                <span
                                  className={`w-4 h-4 rounded shrink-0 flex items-center justify-center text-[10px] transition ${
                                    active ? "bg-primary text-white shadow-2xs" : "border border-line bg-surface"
                                  }`}
                                >
                                  {active && <Check className="w-3 h-3 stroke-[3]" />}
                                </span>
                                <div className="min-w-0">
                                  <span className="text-xs font-medium block truncate">{m.label}</span>
                                  <span className="text-[9px] font-mono text-ink-faint block truncate">{m.key}</span>
                                </div>
                              </button>

                              {/* Custom module remove action */}
                              {m.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCustomModule(m.key, m.label)}
                                  className="p-1 text-ink-faint hover:text-status-error-text hover:bg-status-error-bg rounded"
                                  title="Remove custom module from this tier"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex justify-end gap-2.5 pt-4 border-t border-line/60">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-ink-muted font-semibold rounded-xl transition text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-primary hover:bg-primary-dark text-white font-semibold rounded-xl shadow-sm transition text-xs"
            >
              {editingPlan ? "Update Tier & Flush Caches" : "Create Plan Tier"}
            </button>
          </div>
        </form>
      </Modal>

      {/* 4. Sub-Modal: Add Custom Module */}
      <Modal
        isOpen={showAddCustomModal}
        onClose={() => setShowAddCustomModal(false)}
        title="Provision Arbitrary Custom Module"
        size="md"
      >
        <form onSubmit={handleAddCustomModule} className="space-y-4 text-xs">
          <p className="text-ink-soft leading-relaxed text-xs">
            Add a new feature module key to this plan without updating codebase schema. The module key will be
            persisted into MongoDB and immediately accessible via <code className="font-mono bg-surface-container px-1 rounded">featureGuard</code> and tenant usage endpoints.
          </p>

          <div>
            <label className="block font-bold text-ink-muted mb-1">Module Key (camelCase / identifier) *</label>
            <input
              type="text"
              placeholder="e.g. canteenManagement, transportTracking"
              value={customInputKey}
              onChange={(e) => setCustomInputKey(e.target.value)}
              required
              className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl font-mono text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div>
            <label className="block font-bold text-ink-muted mb-1">Display Label *</label>
            <input
              type="text"
              placeholder="e.g. Smart Canteen & Meal Passes"
              value={customInputLabel}
              onChange={(e) => setCustomInputLabel(e.target.value)}
              required
              className="w-full px-3 py-2 bg-surface-subtle border border-line rounded-xl text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddCustomModal(false)}
              className="px-3.5 py-1.5 bg-surface-container hover:bg-surface-container-high text-ink-muted font-semibold rounded-xl text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-primary hover:bg-primary-dark text-white font-semibold rounded-xl text-xs shadow-xs"
            >
              Add Module
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Sub-Modal: Inspect All Active Modules of a Plan */}
      <Modal
        isOpen={!!viewingModulesPlan}
        onClose={() => setViewingModulesPlan(null)}
        title={`Entitled Modules: ${viewingModulesPlan?.name || ""} (${viewingModulesPlan?.code || ""})`}
        size="lg"
      >
        {viewingModulesPlan && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-line/60">
              <span className="text-ink-soft">
                All currently active modules for this tier:
              </span>
              <span className="font-bold text-status-success-text bg-status-success-bg border border-status-success-border px-2.5 py-0.5 rounded-full">
                {Object.values(viewingModulesPlan.modules || {}).filter(Boolean).length} modules enabled
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-1">
              {Object.entries(viewingModulesPlan.modules || {})
                .filter(([, active]) => !!active)
                .map(([key]) => (
                  <div
                    key={key}
                    className="p-2.5 bg-surface-subtle border border-line rounded-xl flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />
                    <div className="min-w-0">
                      <span className="font-semibold text-ink block truncate">
                        {getModuleLabel(key)}
                      </span>
                      <span className="font-mono text-[10px] text-ink-faint block truncate">{key}</span>
                    </div>
                  </div>
                ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setViewingModulesPlan(null)}
                className="px-4 py-1.5 bg-surface-container hover:bg-surface-container-high text-ink-muted font-semibold rounded-xl text-xs"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default PlanManager;