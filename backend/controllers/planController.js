const Plan = require("../models/Plan");
const logger = require("../utils/logger");
const cache = require("../middleware/cache");

const invalidatePlanCaches = async () => {
  try {
    await cache.delPattern('plan:*');
    await cache.delPattern('upgrade-plan:*');
    await cache.delPattern('billing:plans:*');
    await cache.delPattern('tenant_usage:*');
    await cache.delPattern('tenant:*');
  } catch (err) {
    logger.warn('Failed to invalidate plan caches', { error: err.message });
  }
};

const createPlan = async (req, res) => {
  try {
    const { name, code, description, pricing, limits, features, modules, sortOrder, isPopular, isActive } = req.body;

    if (!name || !code) {
      return res.status(400).json({ success: false, message: "Name and code are required" });
    }

    const existing = await Plan.findOne({ code });
    if (existing) {
      return res.status(409).json({ success: false, message: "Plan with this code already exists" });
    }

    const cleanModules = typeof modules === "object" && modules !== null ? { ...modules } : {};
    if (cleanModules.attendance === undefined) cleanModules.attendance = true;

    const plan = await Plan.create({
      name, code: code.toLowerCase(), description,
      pricing: { monthly: pricing?.monthly || 0, yearly: pricing?.yearly || 0, currency: pricing?.currency || "INR" },
      limits: {
        maxStudents: limits?.maxStudents || 50, maxTeachers: limits?.maxTeachers || 5,
        maxAdmins: limits?.maxAdmins || 1, maxStorageMB: limits?.maxStorageMB || 100,
        maxAPIcallsPerDay: limits?.maxAPIcallsPerDay || 10000,
      },
      features: features || [],
      modules: cleanModules,
      sortOrder: sortOrder || 0,
      isPopular: isPopular || false,
      isActive: isActive !== undefined ? isActive : true,
    });

    await invalidatePlanCaches();

    return res.status(201).json({ success: true, data: plan });
  } catch (error) {
    logger.error("Error creating plan", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to create plan" });
  }
};

const updatePlan = async (req, res) => {
  try {
    const plan = await Plan.findById(req.params.id);
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found" });

    const { name, description, pricing, limits, features, modules, removeModules, sortOrder, isPopular, isActive } = req.body;

    if (name !== undefined) plan.name = name;
    if (description !== undefined) plan.description = description;
    if (pricing) {
      if (pricing.monthly !== undefined) plan.pricing.monthly = pricing.monthly;
      if (pricing.yearly !== undefined) plan.pricing.yearly = pricing.yearly;
      if (pricing.currency !== undefined) plan.pricing.currency = pricing.currency;
    }
    if (limits) {
      if (limits.maxStudents !== undefined) plan.limits.maxStudents = limits.maxStudents;
      if (limits.maxTeachers !== undefined) plan.limits.maxTeachers = limits.maxTeachers;
      if (limits.maxAdmins !== undefined) plan.limits.maxAdmins = limits.maxAdmins;
      if (limits.maxStorageMB !== undefined) plan.limits.maxStorageMB = limits.maxStorageMB;
      if (limits.maxAPIcallsPerDay !== undefined) plan.limits.maxAPIcallsPerDay = limits.maxAPIcallsPerDay;
    }
    if (features !== undefined) plan.features = features;

    if (modules && typeof modules === "object") {
      const current = plan.modules || {};
      const updated = { ...current };
      for (const [key, val] of Object.entries(modules)) {
        if (val === null || val === undefined) {
          delete updated[key];
        } else {
          updated[key] = Boolean(val);
        }
      }
      plan.modules = updated;
      plan.markModified("modules");
    }

    if (Array.isArray(removeModules)) {
      const updated = { ...(plan.modules || {}) };
      removeModules.forEach((mKey) => {
        delete updated[mKey];
      });
      plan.modules = updated;
      plan.markModified("modules");
    }

    if (sortOrder !== undefined) plan.sortOrder = sortOrder;
    if (isPopular !== undefined) plan.isPopular = isPopular;
    if (isActive !== undefined) plan.isActive = isActive;

    await plan.save();
    await invalidatePlanCaches();

    return res.status(200).json({ success: true, data: plan });
  } catch (error) {
    logger.error("Error updating plan", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to update plan" });
  }
};

const deletePlan = async (req, res) => {
  try {
    const plan = await Plan.findById(req.params.id);
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found" });

    plan.isActive = false;
    await plan.save();
    await invalidatePlanCaches();

    return res.status(200).json({ success: true, message: "Plan deactivated" });
  } catch (error) {
    logger.error("Error deleting plan", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to delete plan" });
  }
};

const getPlanById = async (req, res) => {
  try {
    const plan = await Plan.findById(req.params.id).lean();
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found" });
    return res.status(200).json({ success: true, data: plan });
  } catch (error) {
    logger.error("Error fetching plan", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch plan" });
  }
};

module.exports = { createPlan, updatePlan, deletePlan, getPlanById };
