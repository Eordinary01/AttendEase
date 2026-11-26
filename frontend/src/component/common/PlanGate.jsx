import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Crown, Lock } from "lucide-react";
import api from "../../utils/api";
import PricingModal from "./PricingModal";
import UniversalSpinner from "./ui/UniversalSpinner";
import { useUpgradeModal } from "../../utils/billing";

let cachedPlanData = null;
let cacheTimestamp = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export const clearCachedPlanGate = () => {
  cachedPlanData = null;
  cacheTimestamp = 0;
};

const moduleLabels = {
  attendance: "Attendance Management",
  biometricAttendance: "AI Biometric Face Attendance",
  faceAttendance: "AI Biometric Face Attendance",
  examManagement: "Exam Management",
  examStructure: "Exam Structure Configuration",
  examSeating: "Exam Seating & Hall Tickets",
  financeManagement: "Fee Management",
  libraryManagement: "Library Management",
  hrManagement: "HR Management",
  parentPortal: "Parent Portal",
  analytics: "Analytics",
  customBranding: "Custom Branding",
  dataExport: "Data Export",
  bulkOperations: "Bulk Operations",
  academicStructure: "Academic Structure",
  whiteLabel: "White Label",
  apiAccess: "API Access",
  timetable: "Timetable Management",
  timetableManagement: "Timetable Management",
  customRoles: "Custom Roles & RBAC",
  roleManagement: "Custom Roles & RBAC",
  prioritySupport: "Priority Support",
  dedicatedSupport: "Dedicated Support",
  campusAccess: "Campus Turnstile & Gate Terminal",
  campusEvents: "Campus Events Management",
  lms: "Course Hub (LMS)",
  portalCMS: "Public Portal & CMS Builder",
  erpMigration: "ERP Migration Wizard",
  slaMonitoring: "SLA & Reliability Ledger",
};

const PlanGate = ({ requiredModule, children }) => {
  const [planModules, setPlanModules] = useState(null);
  const [loading, setLoading] = useState(true);
  const { modalProps, openUpgrade, setPlanCode } = useUpgradeModal();

  const role = localStorage.getItem("role");

  useEffect(() => {
    checkAccess();
    const handleReset = () => {
      cachedPlanData = null;
      cacheTimestamp = 0;
      checkAccess();
    };
    window.addEventListener("attendease:auth-changed", handleReset);
    window.addEventListener("attendease:plan-updated", handleReset);
    return () => {
      window.removeEventListener("attendease:auth-changed", handleReset);
      window.removeEventListener("attendease:plan-updated", handleReset);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkAccess = async () => {
    try {
      const now = Date.now();
      if (cachedPlanData && (now - cacheTimestamp) < CACHE_TTL) {
        setPlanModules(cachedPlanData.modules);
        setPlanCode(cachedPlanData.planCode);
        return;
      }

      const res = await api.get("/tenant/usage");
      if (res.data.success) {
        const modules = res.data.data?.plan?.modules || {};
        const planCode = res.data.data?.tenant?.subscription?.plan || null;
        if (planCode) localStorage.setItem("tenantPlan", planCode);
        setPlanModules(modules);
        setPlanCode(planCode);
        cachedPlanData = { modules, planCode };
        cacheTimestamp = now;
      }
    } catch (err) {
      setPlanModules({});
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50/50 flex items-center justify-center">
        <UniversalSpinner size="lg" label="Checking subscription access..." />
      </div>
    );
  }

  if (role === "super_admin") {
    return children;
  }

  const isModuleActive = (modules, mod) => {
    if (!modules || !mod) return true;
    if (modules[mod] === true) return true;
    const snakeKey = mod.replace(/([A-Z])/g, "_$1").toLowerCase();
    const camelKey = mod.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    if (modules[snakeKey] === true || modules[camelKey] === true) return true;
    if ((mod === "biometricAttendance" || mod === "faceAttendance") && (modules.biometricAttendance || modules.biometric_attendance || modules.faceAttendance || modules.face_attendance)) return true;
    return Boolean(modules[mod]);
  };

  if (planModules && !isModuleActive(planModules, requiredModule)) {
    const label = moduleLabels[requiredModule] || requiredModule;
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="min-h-screen bg-gray-50/50 flex items-center justify-center"
      >
        <div className="max-w-md mx-auto px-6 py-12 text-center">
          <div className="w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-6">
            <Lock className="w-10 h-10 text-gray-400" />
          </div>
          <h2 className="text-2xl font-bold text-ink mb-3">{label}</h2>
          <p className="text-ink-muted mb-6">
            This feature is not included in your current plan. Upgrade to unlock it.
          </p>
          <button
            onClick={() =>
              openUpgrade({
                resourceType: requiredModule,
                message: `Upgrade to unlock ${label}.`,
              })
            }
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-on-primary rounded-xl hover:bg-primary-hover transition text-sm font-medium shadow-md shadow-primary/20 cursor-pointer"
          >
            <Crown className="w-5 h-5" /> Upgrade to Unlock
          </button>
          <PricingModal
            {...modalProps}
            onPlanChanged={() => {
              cachedPlanData = null;
              cacheTimestamp = 0;
              checkAccess();
            }}
          />
        </div>
      </motion.div>
    );
  }

  return children;
};

export default PlanGate;
