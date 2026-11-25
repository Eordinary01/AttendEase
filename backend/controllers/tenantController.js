// controllers/tenantController.js
const Tenant = require("../models/Tenant");
const User = require("../models/User");
const Plan = require("../models/Plan");
const Subject = require("../models/Subject");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const logger = require("../utils/logger");
const { getEffectiveModules, getEffectiveLimits } = require("../utils/planDefaults");
const { computeStorageUsedMB } = require("../utils/storageUsage");
const cache = require("../middleware/cache");

// // ==================== PUBLIC FUNCTIONS (No Auth Required) ====================

/**
 * REGISTER NEW TENANT (Institution)
 * Creates a new tenant and admin user
 * POST /api/tenant/register
 */
const registerTenant = async (req, res) => {
  try {
    console.log("📥 Registration request:", req.body);

    const {
      institutionName,
      email,
      password,
      phone,
      address,
      city,
      state,
      country,
      pincode,
      primaryColor,
      secondaryColor,
      welcomeMessage,
      plan: requestedPlan,
    } = req.body;

    // Validation
    if (!institutionName || !institutionName.trim()) {
      return res.status(400).json({
        success: false,
        message: "Institution name is required",
      });
    }

    if (!email || !email.trim()) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    if (
      !password ||
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Password must be at least 8 characters long and include uppercase, lowercase, number, and special character.",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Check for existing users with this email
    const existingUsers = await User.find({ email: normalizedEmail });
    if (existingUsers.length > 0) {
      let hasActiveTenant = false;
      let activeTenantName = "";

      for (const existingUser of existingUsers) {
        if (existingUser.role === "super_admin") {
          return res.status(400).json({
            success: false,
            message: "This email is reserved for a Super Admin account.",
          });
        }

        if (existingUser.tenantId) {
          const activeTenant = await Tenant.findById(existingUser.tenantId);
          if (activeTenant) {
            hasActiveTenant = true;
            activeTenantName = activeTenant.name;
            break;
          }
        }
      }

      if (hasActiveTenant) {
        return res.status(400).json({
          success: false,
          message: `An account with email '${normalizedEmail}' is already registered under '${activeTenantName}'. Please log in instead or use another email.`,
        });
      }

      // If user documents exist for this email but their associated tenants were deleted, clean up orphaned user records
      await User.deleteMany({ email: normalizedEmail });
    }

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Generate unique subdomain
      let subdomain = institutionName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .substring(0, 30);

      if (!subdomain) {
        subdomain = "institution";
      }

      let counter = 1;
      let originalSubdomain = subdomain;

      while (await Tenant.findOne({ subdomain })) {
        subdomain = `${originalSubdomain}${counter}`;
        counter++;
      }

      // Resolve trial plan
      const validPlans = ['free', 'basic', 'professional', 'enterprise'];
      const selectedPlanCode = (requestedPlan && validPlans.includes(requestedPlan.toLowerCase()))
        ? requestedPlan.toLowerCase()
        : 'enterprise';

      let targetPlan = await Plan.findOne({ code: selectedPlanCode });
      if (!targetPlan) {
        targetPlan = await Plan.findOne({ code: "free" });
      }
      if (!targetPlan) {
        throw new Error("Default plan not found. Please run seed:plans first.");
      }

      // Create tenant with 14-day trial of selected plan
      const tenant = new Tenant({
        name: institutionName.trim(),
        subdomain: subdomain,
        contact: {
          email: normalizedEmail,
          phone: phone || "",
          address: address || "",
          city: city || "",
          state: state || "",
          country: country || "India",
          pincode: pincode || "",
        },
        subscription: {
          plan: selectedPlanCode,
          status: 'trial',
          startDate: new Date(),
          trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
        limits: targetPlan.limits || {
          maxStudents: 500,
          maxTeachers: 50,
          maxAdmins: 5,
          maxSubjects: 100,
          maxStorageMB: 20480,
          maxAPIcallsPerDay: 50000,
        },
        branding: {
          institutionName: institutionName.trim(),
          primaryColor: primaryColor || "#005c55",
          secondaryColor: secondaryColor || "#1d4ed8",
          accentColor: primaryColor || "#005c55",
          welcomeMessage: welcomeMessage || "",
        },
        isActive: true,
        stats: {
          totalStudents: 0,
          totalTeachers: 0,
          totalAdmins: 1,
          totalSubjects: 0,
          storageUsedMB: 0,
        },
      });

      await tenant.save({ session });

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);

      // Create admin user for the tenant
      const admin = new User({
        name: "Administrator",
        email: normalizedEmail,
        password: hashedPassword,
        role: "admin",
        tenantId: tenant._id,
        emailVerified: true,
        profileComplete: false,
        createdByAdmin: true,
        isFirstLogin: true,
      });

      await admin.save({ session });

      tenant.createdBy = admin._id;
      await tenant.save({ session });

      await session.commitTransaction();

      // Generate JWT token
      const token = jwt.sign(
        {
          userId: admin._id,
          role: "admin",
          tenantId: tenant._id,
        },
        process.env.JWT_SECRET,
        { expiresIn: "7d" },
      );

      const { logActivity } = require("../utils/activityLogger");
      logActivity({
        tenantId: tenant._id,
        userId: admin._id,
        description: `New tenant registered: ${tenant.name} (${tenant.subdomain})`,
        endpoint: '/api/tenant/register',
        statusCode: 201,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      return res.status(201).json({
        success: true,
        message: "Institution registered successfully!",
        data: {
          tenant: {
            id: tenant._id,
            name: tenant.name,
            subdomain: tenant.subdomain,
            subscription: tenant.subscription,
          },
          user: {
            id: admin._id,
            name: admin.name,
            email: admin.email,
            role: admin.role,
          },
          token,
        },
      });
    } catch (error) {
      await session.abortTransaction();
      logger.error("Transaction error", { error: error.message });
      throw error;
    } finally {
      session.endSession();
    }
  } catch (error) {
    logger.error("Registration error", { error: error.message });
    return res.status(500).json({
      success: false,
      message: "Registration failed",
      error: error.message,
    });
  }
};

// ==================== PROTECTED FUNCTIONS (Require Authentication) ====================

const getTenantLiveStats = async (tenantId) => {
  const cacheKey = `stats:${tenantId}`;
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  const [studentsCount, teachersCount, adminsCount, subjectsCount, storageUsedMB] = await Promise.all([
    User.countDocuments({ tenantId, role: 'student', isActive: { $ne: false } }),
    User.countDocuments({ tenantId, role: 'teacher', isActive: { $ne: false } }),
    User.countDocuments({ tenantId, role: 'admin', isActive: { $ne: false } }),
    Subject.countDocuments({ tenantId, isActive: { $ne: false } }),
    computeStorageUsedMB(tenantId),
  ]);

  const stats = { studentsCount, teachersCount, adminsCount, subjectsCount, storageUsedMB };
  await cache.set(cacheKey, stats, 60);
  return stats;
};

const invalidateTenantStats = async (tenantId) => {
  if (!tenantId) return;
  try {
    await cache.del(`stats:${tenantId}`);
    await cache.delPattern(`tenant:${tenantId}:*`);
    await cache.delPattern(`tenant_usage:${tenantId}:*`);
  } catch (err) {
    logger.warn('Error invalidating tenant stats cache', { error: err.message });
  }
};

/**
 * GET TENANT INFO
 * Get detailed information about the tenant
 * GET /api/tenant/info
 */
const getTenantInfo = async (req, res) => {
  try {
    const tenantId = req.query?.tenantId || req.tenant?._id || req.tenant?.id || req.user?.tenantId;
    
    if (!tenantId) {
      return res.status(200).json({
        success: true,
        data: {
          tenant: null,
          plan: null
        }
      });
    }
    
    const tenant = await Tenant.findById(tenantId)
      .select('-limits -createdBy');
    
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }

    // Cached live stats (60s TTL) to prevent hammering MongoDB count queries
    const { studentsCount, teachersCount, adminsCount, subjectsCount, storageUsedMB } = await getTenantLiveStats(tenantId);

    const plan = await Plan.findOne({ code: tenant.subscription.plan })
      .select('name code description features modules pricing');

    return res.status(200).json({
      success: true,
      data: {
        tenant: {
          id: tenant._id,
          name: tenant.name,
          subdomain: tenant.subdomain,
          contact: tenant.contact,
          branding: tenant.branding,
          collegeMetadata: tenant.collegeMetadata || {
            institutionType: 'private',
            ugcCode: '',
            naacGrade: '',
            nirfEligible: false,
            aicteApproved: false,
          },
          settings: tenant.settings,
          feeSettings: tenant.feeSettings || {
            enableInstalments: true,
            defaultInstalments: 2,
            gracePeriodDays: 7,
            finePerDay: 50,
            maxFineCap: 2000,
            currency: 'INR',
            receiptPrefix: 'RCP',
          },
          emailTemplates: tenant.emailTemplates || {},
          subscription: tenant.subscription,
          limits: getEffectiveLimits(tenant.subscription?.plan, tenant.limits),
          createdAt: tenant.createdAt,
          stats: {
            students: studentsCount,
            teachers: teachersCount,
            admins: adminsCount,
            subjects: subjectsCount,
            storageUsed: storageUsedMB
          }
        },
        plan: plan ? {
          name: plan.name,
          code: plan.code,
          description: plan.description,
          features: plan.features,
          modules: require("../utils/planDefaults").getEffectiveModules(plan.code, plan.modules),
          pricing: plan.pricing
        } : {
          name: tenant.subscription?.plan ? tenant.subscription.plan.charAt(0).toUpperCase() + tenant.subscription.plan.slice(1) : "Free",
          code: tenant.subscription?.plan || "free",
          modules: require("../utils/planDefaults").getEffectiveModules(tenant.subscription?.plan),
        }
      }
    });

  } catch (error) {
    logger.error('Error fetching tenant info', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch tenant information',
      error: error.message
    });
  }
};

/**
 * UPDATE TENANT SETTINGS
 * Update tenant branding, settings, contact, and collegeMetadata
 * PUT /api/tenant/settings
 */
const updateTenantSettings = async (req, res) => {
  try {
    let tenantId = req.tenantId || req.user?.tenantId || req.body?.tenantId || req.query?.tenantId;
    if (!tenantId && req.user?.role === 'super_admin') {
      const firstTenant = await Tenant.findOne().select('_id');
      tenantId = firstTenant?._id;
    }

    const tenant = await Tenant.findById(tenantId);

    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: "Tenant not found",
      });
    }

    const { branding, settings, contact, collegeMetadata, feeSettings, emailTemplates } = req.body || {};

    const oldBranding = tenant.branding ? { ...tenant.branding } : {};
    const oldSettings = tenant.settings ? { ...tenant.settings } : {};
    const oldCollegeMetadata = tenant.collegeMetadata ? { ...tenant.collegeMetadata } : {};

    if (branding) {
      tenant.branding = {
        ...(tenant.branding?.toObject ? tenant.branding.toObject() : tenant.branding),
        ...branding,
      };
      tenant.markModified('branding');
    }

    if (settings) {
      tenant.settings = {
        ...(tenant.settings?.toObject ? tenant.settings.toObject() : tenant.settings),
        ...settings,
      };
      tenant.markModified('settings');
    }

    if (contact) {
      tenant.contact = {
        ...(tenant.contact?.toObject ? tenant.contact.toObject() : tenant.contact),
        ...contact,
      };
      tenant.markModified('contact');
    }

    if (collegeMetadata) {
      tenant.collegeMetadata = {
        ...(tenant.collegeMetadata?.toObject ? tenant.collegeMetadata.toObject() : tenant.collegeMetadata),
        ...collegeMetadata,
      };
      tenant.markModified('collegeMetadata');
    }

    if (feeSettings) {
      tenant.feeSettings = {
        ...(tenant.feeSettings?.toObject ? tenant.feeSettings.toObject() : tenant.feeSettings),
        ...feeSettings,
      };
      tenant.markModified('feeSettings');
    }

    if (emailTemplates) {
      tenant.emailTemplates = {
        ...(tenant.emailTemplates?.toObject ? tenant.emailTemplates.toObject() : (tenant.emailTemplates || {})),
        ...emailTemplates,
      };
      tenant.markModified('emailTemplates');
    }

    await tenant.save();

    // Invalidate tenant cache (old + new cacheMiddleware keys)
    await cache.del(`tenant:${tenant._id}`);
    if (tenant.subdomain) {
      await cache.del(`tenant:subdomain:${tenant.subdomain}`);
    }
    await cache.delPattern(`tenant:${tenantId}:*`).catch(() => {});
    await cache.delPattern(`tenant_usage:${tenantId}:*`).catch(() => {});

    const { logAudit } = require('../middleware/auditLogger');
    await logAudit(req, {
      action: 'TENANT_UPDATE',
      resourceType: 'Tenant',
      resourceId: tenant._id,
      before: { branding: oldBranding, settings: oldSettings, collegeMetadata: oldCollegeMetadata },
      after: { branding: tenant.branding, settings: tenant.settings, collegeMetadata: tenant.collegeMetadata },
    });

    return res.status(200).json({
      success: true,
      message: "Tenant settings updated successfully",
      data: {
        branding: tenant.branding,
        settings: tenant.settings,
        contact: tenant.contact,
        collegeMetadata: tenant.collegeMetadata,
      },
    });
  } catch (error) {
    logger.error("Error updating tenant settings", { error: error.message });
    return res.status(500).json({
      success: false,
      message: "Failed to update tenant settings",
      error: error.message,
    });
  }
};

/**
 * GET TENANT USAGE
 * Get current usage statistics against plan limits
 * GET /api/tenant/usage
 */

const getTenantUsage = async (req, res) => {
  try {
    const tenantId = req.tenantId;

    // Super admins / platform users have no tenant
    if (!tenantId) {
      return res.status(200).json({
        success: true,
        data: {
          tenant: null,
          plan: null,
          usage: {
            students: { current: 0, limit: 0, percentage: 0, remaining: 0 },
            teachers: { current: 0, limit: 0, percentage: 0, remaining: 0 },
            admins: { current: 0, limit: 0, percentage: 0, remaining: 0 },
            subjects: { current: 0, limit: 0, percentage: 0, remaining: 0 },
            storage: { current: 0, limit: 0, percentage: 0, remaining: 0 },
          },
          warnings: [],
          isOverLimit: false,
        },
      });
    }

    const tenant = await Tenant.findById(tenantId);

    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: "Tenant not found",
      });
    }

    const plan = await Plan.findOne({ code: tenant.subscription.plan });

    // Get live stats from 60s cache
    const { studentsCount, teachersCount, adminsCount, subjectsCount, storageUsedMB } =
      await getTenantLiveStats(tenantId);

    // Intentional In-Memory Enrichment:
    // Update in-memory tenant.stats with fresh live stats for response calculation without
    // issuing a database write on read (GET) requests. This document is not persisted here.
    tenant.stats = tenant.stats || {};
    tenant.stats.totalStudents = studentsCount;
    tenant.stats.totalTeachers = teachersCount;
    tenant.stats.totalAdmins = adminsCount;
    tenant.stats.totalSubjects = subjectsCount;
    tenant.stats.storageUsedMB = storageUsedMB;

    // ✅ Get effective plan limits
    const effectiveLimits = getEffectiveLimits(tenant.subscription?.plan, tenant.limits);

    // Calculate usage percentages
    const studentUsage = {
      current: studentsCount,
      limit: effectiveLimits.maxStudents || 50,
      percentage:
        effectiveLimits.maxStudents > 0
          ? (studentsCount / effectiveLimits.maxStudents) * 100
          : 0,
      remaining: Math.max(0, (effectiveLimits.maxStudents || 50) - studentsCount),
    };

    const teacherUsage = {
      current: teachersCount,
      limit: effectiveLimits.maxTeachers || 5,
      percentage:
        effectiveLimits.maxTeachers > 0
          ? (teachersCount / effectiveLimits.maxTeachers) * 100
          : 0,
      remaining: Math.max(0, (effectiveLimits.maxTeachers || 5) - teachersCount),
    };

    const adminUsage = {
      current: adminsCount,
      limit: effectiveLimits.maxAdmins || 1,
      percentage:
        effectiveLimits.maxAdmins > 0
          ? (adminsCount / effectiveLimits.maxAdmins) * 100
          : 0,
      remaining: Math.max(0, (effectiveLimits.maxAdmins || 1) - adminsCount),
    };

    const subjectUsage = {
      current: subjectsCount,
      limit: effectiveLimits.maxSubjects || 100,
      percentage:
        effectiveLimits.maxSubjects > 0
          ? (subjectsCount / effectiveLimits.maxSubjects) * 100
          : 0,
      remaining: Math.max(
        0,
        (effectiveLimits.maxSubjects || 100) - subjectsCount,
      ),
    };

    const storageUsage = {
      current: storageUsedMB,
      limit: effectiveLimits.maxStorageMB || 1024,
      percentage:
        effectiveLimits.maxStorageMB > 0
          ? (storageUsedMB / effectiveLimits.maxStorageMB) *
            100
          : 0,
      remaining: Math.max(
        0,
        (effectiveLimits.maxStorageMB || 1024) - storageUsedMB,
      ),
    };

    // Check if any limits are exceeded
    const warnings = [];
    if (studentsCount >= effectiveLimits.maxStudents) {
      warnings.push({
        type: "student",
        message: `Student limit reached (${studentsCount}/${effectiveLimits.maxStudents}). Please upgrade your plan.`,
      });
    }
    if (teachersCount >= effectiveLimits.maxTeachers) {
      warnings.push({
        type: "teacher",
        message: `Teacher limit reached (${teachersCount}/${effectiveLimits.maxTeachers}). Please upgrade your plan.`,
      });
    }
    if (subjectsCount >= (effectiveLimits.maxSubjects || 100)) {
      warnings.push({
        type: "subject",
        message: `Subject limit reached (${subjectsCount}/${effectiveLimits.maxSubjects || 100}). Please upgrade your plan.`,
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        tenant: {
          id: tenant._id,
          name: tenant.name,
          subdomain: tenant.subdomain,
          subscription: {
            plan: tenant.subscription.plan,
            status: tenant.subscription.status,
            trialEndsAt: tenant.subscription.status === 'trial' ? tenant.subscription.trialEndsAt : null,
            billingCycle: tenant.subscription.billingCycle,
          },
        },
        plan: {
          name: plan?.name || (tenant.subscription?.plan ? tenant.subscription.plan.charAt(0).toUpperCase() + tenant.subscription.plan.slice(1) : "Free"),
          code: plan?.code || tenant.subscription?.plan || "free",
          features: plan?.features || [],
          modules: require("../utils/planDefaults").getEffectiveModules(plan?.code || tenant.subscription?.plan, plan?.modules),
        },
        usage: {
          students: studentUsage,
          teachers: teacherUsage,
          admins: adminUsage,
          subjects: subjectUsage,
          storage: storageUsage,
        },
        warnings,
        isOverLimit: warnings.length > 0,
      },
    });
  } catch (error) {
    logger.error("Error fetching tenant usage", { error: error.message });
    return res.status(500).json({
      success: false,
      message: "Failed to fetch tenant usage",
      error: error.message,
    });
  }
};

/**
 * GET SETUP STATUS
 * Get onboarding progress for the tenant
 * GET /api/tenant/setup-status
 */
const getSetupStatus = async (req, res) => {
  try {
    const tenantId = req.tenantId;

    const [teachersCount, studentsCount, subjectsCount] = await Promise.all([
      User.countDocuments({ tenantId, role: "teacher", isActive: true }),
      User.countDocuments({ tenantId, role: "student", isActive: true }),
      Subject.countDocuments({ tenantId, isActive: true }),
    ]);

    const admin = await User.findOne({ tenantId, role: "admin" });

    const steps = {
      profile: {
        name: "Complete Profile",
        description: "Set up your institution profile",
        completed: admin?.profileComplete || false,
        required: true,
      },
      teachers: {
        name: "Add Teachers",
        description: "Create teacher accounts",
        completed: teachersCount > 0,
        required: false,
        current: teachersCount,
        target: 1,
      },
      subjects: {
        name: "Add Subjects",
        description: "Create subjects for your institution",
        completed: subjectsCount > 0,
        required: true,
        current: subjectsCount,
        target: 1,
      },
      students: {
        name: "Upload Students",
        description: "Upload student enrollments",
        completed: studentsCount > 0,
        required: true,
        current: studentsCount,
        target: 1,
      },
    };

    const completedSteps = Object.values(steps).filter(
      (step) => step.completed,
    ).length;
    const totalRequiredSteps = Object.values(steps).filter(
      (step) => step.required,
    ).length;
    const allCompleted = completedSteps >= totalRequiredSteps;
    const percentage = Math.round(
      (completedSteps / Object.keys(steps).length) * 100,
    );

    // Get next step suggestion
    let nextStep = null;
    for (const [key, step] of Object.entries(steps)) {
      if (!step.completed && step.required) {
        nextStep = {
          id: key,
          name: step.name,
          description: step.description,
        };
        break;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        steps,
        allCompleted,
        percentage,
        nextStep,
        tenant: {
          name: req.tenant.name,
          subdomain: req.tenant.subdomain,
          subscription: req.tenant.subscription,
        },
      },
    });
  } catch (error) {
    logger.error("Error fetching setup status", { error: error.message });
    return res.status(500).json({
      success: false,
      message: "Failed to fetch setup status",
      error: error.message,
    });
  }
};

/**
 * COMPLETE SETUP STEP
 * Mark a specific setup step as completed
 * POST /api/tenant/setup/complete
 */
const completeSetupStep = async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { step } = req.body;

    if (!step) {
      return res.status(400).json({
        success: false,
        message: "Step name is required",
      });
    }

    const tenant = await Tenant.findById(tenantId);

    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: "Tenant not found",
      });
    }

    if (!tenant.setupProgress) {
      tenant.setupProgress = {};
    }

    tenant.setupProgress[step] = {
      completed: true,
      completedAt: new Date(),
    };

    await tenant.save();

    // If profile is completed, update admin profileComplete flag
    if (step === "profile") {
      const admin = await User.findOne({ tenantId, role: "admin" });
      if (admin && !admin.profileComplete) {
        admin.profileComplete = true;
        await admin.save();
      }
    }

    return res.status(200).json({
      success: true,
      message: `Step '${step}' marked as completed`,
      data: {
        step,
        completedAt: tenant.setupProgress[step].completedAt,
      },
    });
  } catch (error) {
    logger.error("Error completing setup step", { error: error.message });
    return res.status(500).json({
      success: false,
      message: "Failed to update setup status",
      error: error.message,
    });
  }
};

/**
 * GET DASHBOARD STATS
 * Get dashboard statistics for the tenant admin
 * GET /api/tenant/dashboard-stats
 */
const getDashboardStats = async (req, res) => {
  try {
    const tenantId = req.tenantId;
    
    const [studentsCount, teachersCount, adminsCount, subjectsCount, todayAttendance, pendingTickets] = await Promise.all([
      User.countDocuments({ tenantId, role: 'student', isActive: true }),
      User.countDocuments({ tenantId, role: 'teacher', isActive: true }),
      User.countDocuments({ tenantId, role: 'admin', isActive: true }),
      Subject.countDocuments({ tenantId, isActive: true }),
      // Today's attendance count
      require('../models/Attendance').countDocuments({
        tenantId,
        date: {
          $gte: new Date(new Date().setHours(0, 0, 0, 0)),
          $lt: new Date(new Date().setHours(23, 59, 59, 999))
        }
      }),
      // Pending tickets count
      require('../models/Ticket').countDocuments({
        tenantId,
        status: 'open'
      })
    ]);

    // Update tenant stats
    await Tenant.findByIdAndUpdate(tenantId, {
      'stats.totalStudents': studentsCount,
      'stats.totalTeachers': teachersCount,
      'stats.totalAdmins': adminsCount,
      'stats.totalSubjects': subjectsCount
    });

    // Get recent activities (parallelized)
    const [recentEnrollments, recentTickets] = await Promise.all([
      require('../models/Enrollment').find({ tenantId })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('firstName lastName enrollmentNumber createdAt'),
      require('../models/Ticket').find({ tenantId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('studentId', 'name')
        .select('studentId reason status createdAt')
    ]);

    const recentActivities = [];

    recentEnrollments.forEach(en => {
      recentActivities.push({
        type: 'enrollment',
        message: `New student enrolled: ${en.firstName} ${en.lastName} (${en.enrollmentNumber})`,
        time: en.createdAt,
        icon: 'UserPlus'
      });
    });

    recentTickets.forEach(ticket => {
      recentActivities.push({
        type: 'ticket',
        message: `New ticket from ${ticket.studentId?.name || 'Student'}: ${ticket.reason}`,
        time: ticket.createdAt,
        status: ticket.status,
        icon: 'Ticket'
      });
    });

    // Sort activities by time
    recentActivities.sort((a, b) => new Date(b.time) - new Date(a.time));
    const topActivities = recentActivities.slice(0, 10);

    return res.status(200).json({
      success: true,
      data: {
        counts: {
          students: studentsCount,
          teachers: teachersCount,
          admins: adminsCount,
          subjects: subjectsCount,
          todayAttendance,
          pendingTickets
        },
        recentActivities: topActivities,
        stats: {
          totalStudents: studentsCount,
          totalTeachers: teachersCount,
          totalAdmins: adminsCount,
          totalSubjects: subjectsCount
        }
      }
    });

  } catch (error) {
    logger.error('Error fetching dashboard stats', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard statistics',
      error: error.message
    });
  }
};

const path = require('path');
const fs = require('fs');

const { uploadToCloudinary } = require('../utils/cloudinary');

const uploadBrandingImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    const tenantId = req.tenantId || req.user?.tenantId;
    const imageTypeMap = {
      favicon: "favicon",
      logo: "logo",
      banner: "bannerImage",
      bannerImage: "bannerImage",
      wallpaper: "loginBackground",
      loginBackground: "loginBackground",
      watermark: "watermarkImage",
      watermarkImage: "watermarkImage",
    };
    const requestedType = (req.body.type || "logo").trim();
    const imageType = imageTypeMap[requestedType] || requestedType || "logo";

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({ success: false, message: "Tenant not found" });
    }

    const uploadResult = await uploadToCloudinary(
      req.file.buffer || req.file.path,
      {
        folder: `attendease/branding/${tenantId}`,
        publicId: `${imageType}_${Date.now()}`,
        resourceType: 'image',
        originalName: req.file.originalname,
      }
    );

    const imageUrl = uploadResult.url;

    if (!tenant.branding) tenant.branding = {};
    tenant.branding[imageType] = imageUrl;
    await tenant.save();

    // Invalidate tenant cache (old + new cacheMiddleware keys)
    await cache.del(`tenant:${tenant._id}`);
    if (tenant.subdomain) {
      await cache.del(`tenant:subdomain:${tenant.subdomain}`);
    }
    await cache.delPattern(`tenant:${tenantId}:*`).catch(() => {});
    await cache.delPattern(`tenant_usage:${tenantId}:*`).catch(() => {});

    return res.status(200).json({
      success: true,
      message: `${imageType} uploaded successfully`,
      data: {
        imageUrl,
        imageType,
        [imageType]: imageUrl,
        branding: tenant.branding,
      },
    });
  } catch (error) {
    logger.error("Error uploading branding image", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to upload image" });
  }
};

/**
 * GET PUBLIC TENANT PORTAL
 * Public endpoint to fetch institution branding, landing CMS info, active programs,
 * and admission notices without requiring login.
 * GET /api/tenant/public/portal/:subdomain
 */
const getPublicTenantPortal = async (req, res) => {
  try {
    const { subdomain } = req.params;
    if (!subdomain) {
      return res.status(400).json({ success: false, message: 'Subdomain is required' });
    }

    const tenant = await Tenant.findOne({
      $or: [
        { subdomain: subdomain.toLowerCase() },
        { domain: subdomain.toLowerCase() },
      ],
      'subscription.status': { $in: ['active', 'trial'] },
    }).select('name subdomain branding contact collegeMetadata landingPageConfig subscription.status');

    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Institution portal not found or inactive' });
    }

    const programs = (tenant.landingPageConfig?.programsOffered?.length > 0)
      ? tenant.landingPageConfig.programsOffered
      : [
          { title: 'B.Tech in Computer Science & Engineering', degree: 'Undergraduate', duration: '4 Years', seats: 120, eligibility: '10+2 with Physics & Math' },
          { title: 'B.Tech in Information Technology', degree: 'Undergraduate', duration: '4 Years', seats: 60, eligibility: '10+2 with Physics & Math' },
          { title: 'Master of Business Administration (MBA)', degree: 'Postgraduate', duration: '2 Years', seats: 60, eligibility: 'Graduation with 50%+' },
        ];

    const highlights = (tenant.landingPageConfig?.highlights?.length > 0)
      ? tenant.landingPageConfig.highlights
      : [
          { icon: 'Award', title: 'NAAC Accredited', description: 'Recognized institution with Grade ' + (tenant.collegeMetadata?.naacGrade || 'A+') },
          { icon: 'BookOpen', title: 'Smart Digital Library', description: 'Access to 10,000+ volumes, e-journals, and instant QR copy checkout' },
          { icon: 'Users', title: 'High Placement Track Record', description: 'Industry tie-ups with leading technology and corporate partners' },
          { icon: 'Cpu', title: 'Advanced Research Labs', description: 'Equipped with modern computing, IoT, and prototyping facilities' },
        ];

    return res.status(200).json({
      success: true,
      portal: {
        id: tenant._id,
        name: tenant.branding?.institutionName || tenant.name,
        subdomain: tenant.subdomain,
        branding: tenant.branding || {},
        collegeMetadata: tenant.collegeMetadata || {},
        contact: tenant.contact || {},
        cms: {
          enabled: tenant.landingPageConfig?.enabled !== false,
          themeColors: tenant.landingPageConfig?.themeColors || {
            primary: tenant.branding?.primaryColor || '#0f766e',
            secondary: '#047857',
            accent: '#2563eb',
            heroTheme: 'navy',
          },
          sectionVisibility: tenant.landingPageConfig?.sectionVisibility || {
            hero: true,
            stats: true,
            about: true,
            programs: true,
            highlights: true,
            admissions: true,
            contact: true,
          },
          customBadge: tenant.landingPageConfig?.customBadge || 'Admissions Open for Academic Year 2026-27',
          navbarConfig: tenant.landingPageConfig?.navbarConfig || {
            brandTitleOverride: '',
            brandSubtitleOverride: '',
            showNaacBadge: true,
            ctaButtonText: 'Apply Online',
            loginButtonText: 'Sign In',
          },
          aboutConfig: tenant.landingPageConfig?.aboutConfig || {
            badgeText: 'About Our Institution',
            title: 'Inspiring Academic Excellence, Innovation & Character',
            paragraphs: [
              tenant.landingPageConfig?.aboutHtml || (tenant.name + ' is a premier educational institution committed to comprehensive student growth, cutting-edge pedagogy, and academic rigor.'),
              'Our campus integrates state-of-the-art laboratory infrastructure, dynamic industry partnerships, and forward-looking research hubs designed to nurture ethical leadership and high-impact scholarship.'
            ],
            checklist: [
              { text: 'NAAC Accredited & Autonomous Curriculum Standards', icon: 'Award' },
              { text: '100% Outcome-Based Experiential Learning Labs', icon: 'Cpu' },
              { text: 'Holistic Student Mentorship & Career Placement Cell', icon: 'Users' },
              { text: 'Smart RFID & Face-Biometric Integrated Campus Infrastructure', icon: 'ShieldCheck' }
            ],
          },
          customFieldsConfig: tenant.landingPageConfig?.customFieldsConfig || [],
          layoutConfig: tenant.landingPageConfig?.layoutConfig || {
            navbarHeight: 'compact',
            heroLayout: 'editorial',
            heroPadding: 'standard',
            contentWidth: 'standard',
            sectionSpacing: 'standard',
          },
          heroTitle: tenant.landingPageConfig?.heroTitle || ('Welcome to ' + (tenant.branding?.institutionName || tenant.name)),
          heroSubtitle: tenant.landingPageConfig?.heroSubtitle || 'Empowering the next generation of engineers, leaders, and innovators through world-class academic excellence.',
          aboutHtml: tenant.landingPageConfig?.aboutHtml || (tenant.name + ' is a premier educational institution committed to comprehensive student growth, cutting-edge pedagogy, and academic rigor.'),
          admissionsOpen: tenant.landingPageConfig?.admissionsOpen !== false,
          admissionsNotice: tenant.landingPageConfig?.admissionsNotice || 'Applications for the upcoming academic session are now open. Apply online through our official intake portal.',
          programsOffered: programs,
          highlights: highlights,
          galleryImages: tenant.landingPageConfig?.galleryImages || [],
          contactPhone: tenant.landingPageConfig?.contactPhone || tenant.contact?.phone || '',
          contactEmail: tenant.landingPageConfig?.contactEmail || tenant.contact?.email || '',
          campusAddress: tenant.landingPageConfig?.campusAddress || tenant.contact?.address || '',
          sectionOrder: tenant.landingPageConfig?.sectionOrder || [],
          sectionStyles: tenant.landingPageConfig?.sectionStyles || {},
          institutionalStanding: tenant.landingPageConfig?.institutionalStanding || {},
          customSections: tenant.landingPageConfig?.customSections || [],
          complianceBadges: tenant.landingPageConfig?.complianceBadges || [
            'UGC Autonomous 12(B)',
            'AICTE Tier-1 Accreditations',
            '100% Outcome-Based CBCS',
          ],
          programsTitle: tenant.landingPageConfig?.programsTitle || '',
          programsSubtitle: tenant.landingPageConfig?.programsSubtitle || '',
          highlightsTitle: tenant.landingPageConfig?.highlightsTitle || '',
          highlightsSubtitle: tenant.landingPageConfig?.highlightsSubtitle || '',
          colloquiumsTitle: tenant.landingPageConfig?.colloquiumsTitle || '',
          colloquiumsSubtitle: tenant.landingPageConfig?.colloquiumsSubtitle || '',
          admissionsTitle: tenant.landingPageConfig?.admissionsTitle || '',
          contactTitle: tenant.landingPageConfig?.contactTitle || '',
          contactSubtitle: tenant.landingPageConfig?.contactSubtitle || '',
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching public tenant portal', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch institution portal', error: error.message });
  }
};

/**
 * UPDATE LANDING PAGE CONFIG
 * Admin endpoint to customize institution landing page CMS
 * PUT /api/tenant/landing-page-config
 */
const updateLandingPageConfig = async (req, res) => {
  try {
    // 1. Resolve raw tenant identifier from request body, auth user, tenant resolver, headers, or query
    let rawTenantId =
      req.body?.tenantId ||
      req.body?._id ||
      req.tenantId ||
      req.user?.tenantId ||
      req.tenant?._id ||
      req.query?.tenantId ||
      req.headers['x-tenant-id'];

    if (rawTenantId && typeof rawTenantId === 'object' && rawTenantId._id) {
      rawTenantId = rawTenantId._id;
    }

    let tenant = null;

    // 2. Lookup by ObjectId if 24-character hex
    if (
      rawTenantId &&
      typeof rawTenantId.toString === 'function' &&
      mongoose.Types.ObjectId.isValid(rawTenantId.toString()) &&
      rawTenantId.toString().length === 24
    ) {
      tenant = await Tenant.findById(rawTenantId);
    }

    // 3. Fallback: lookup by subdomain or domain slug
    if (!tenant) {
      const candidateSubdomain =
        (typeof rawTenantId === 'string' && !mongoose.Types.ObjectId.isValid(rawTenantId) ? rawTenantId : null) ||
        req.body?.subdomain ||
        req.query?.subdomain ||
        req.headers['x-tenant-subdomain'];

      if (candidateSubdomain) {
        tenant = await Tenant.findOne({
          $or: [
            { subdomain: candidateSubdomain.toLowerCase().trim() },
            { domain: candidateSubdomain.toLowerCase().trim() },
          ],
        });
      }
    }

    // 4. Fallback for super_admin
    if (!tenant && req.user?.role === 'super_admin') {
      tenant = await Tenant.findOne();
    }

    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found. Please provide a valid tenant identifier or subdomain.',
      });
    }

    const tenantId = tenant._id;
    const {
      enabled,
      themeColors,
      sectionVisibility,
      customBadge,
      layoutConfig,
      navbarConfig,
      aboutConfig,
      customFieldsConfig,
      heroTitle,
      heroSubtitle,
      aboutHtml,
      admissionsOpen,
      admissionsNotice,
      programsOffered,
      highlights,
      galleryImages,
      contactPhone,
      sectionOrder,
      sectionStyles,
      institutionalStanding,
      customSections,
      contactEmail,
      campusAddress,
      programsTitle,
      programsSubtitle,
      highlightsTitle,
      highlightsSubtitle,
      colloquiumsTitle,
      colloquiumsSubtitle,
      admissionsTitle,
      contactTitle,
      contactSubtitle,
      complianceBadges,
    } = req.body;

    if (!tenant.landingPageConfig) {
      tenant.landingPageConfig = {};
    }

    if (enabled !== undefined) tenant.landingPageConfig.enabled = Boolean(enabled);
    if (themeColors && typeof themeColors === 'object') {
      tenant.landingPageConfig.themeColors = {
        ...tenant.landingPageConfig.themeColors,
        ...themeColors,
      };
    }
    if (sectionVisibility && typeof sectionVisibility === 'object') {
      tenant.landingPageConfig.sectionVisibility = {
        ...tenant.landingPageConfig.sectionVisibility,
        ...sectionVisibility,
      };
    }
    if (customBadge !== undefined) tenant.landingPageConfig.customBadge = customBadge;
    if (navbarConfig && typeof navbarConfig === 'object') {
      tenant.landingPageConfig.navbarConfig = {
        ...(tenant.landingPageConfig.navbarConfig || {}),
        ...navbarConfig,
      };
    }
    if (aboutConfig && typeof aboutConfig === 'object') {
      const cleanAbout = { ...aboutConfig };
      if (!cleanAbout.deanCard || typeof cleanAbout.deanCard !== 'object') {
        cleanAbout.deanCard = {
          title: 'Academic Leadership',
          subtitle: 'Office of the Provost & Dean',
          quote: 'Our educational philosophy marries uncompromising mathematical and engineering rigor with practical societal impact, cultivating graduates who lead with competence and conscience.',
          author: 'Board of Academic Governors',
          footnote: 'EST. 1994',
        };
      } else {
        const cleanDean = {};
        for (const [dk, dv] of Object.entries(cleanAbout.deanCard)) {
          if (dv !== undefined) cleanDean[dk] = dv;
        }
        cleanAbout.deanCard = cleanDean;
      }
      tenant.landingPageConfig.aboutConfig = {
        ...(tenant.landingPageConfig.aboutConfig || {}),
        ...cleanAbout,
      };
    }
    if (Array.isArray(customFieldsConfig)) {
      tenant.landingPageConfig.customFieldsConfig = customFieldsConfig;
    }
    if (layoutConfig && typeof layoutConfig === 'object') {
      tenant.landingPageConfig.layoutConfig = {
        ...tenant.landingPageConfig.layoutConfig,
        ...layoutConfig,
      };
    }
    if (heroTitle !== undefined) tenant.landingPageConfig.heroTitle = heroTitle;
    if (heroSubtitle !== undefined) tenant.landingPageConfig.heroSubtitle = heroSubtitle;
    if (aboutHtml !== undefined) tenant.landingPageConfig.aboutHtml = aboutHtml;
    if (admissionsOpen !== undefined) tenant.landingPageConfig.admissionsOpen = Boolean(admissionsOpen);
    if (admissionsNotice !== undefined) tenant.landingPageConfig.admissionsNotice = admissionsNotice;
    if (Array.isArray(programsOffered)) tenant.landingPageConfig.programsOffered = programsOffered;
    if (Array.isArray(highlights)) tenant.landingPageConfig.highlights = highlights;
    if (Array.isArray(galleryImages)) tenant.landingPageConfig.galleryImages = galleryImages;
    if (contactPhone !== undefined) tenant.landingPageConfig.contactPhone = contactPhone;
    if (contactEmail !== undefined) tenant.landingPageConfig.contactEmail = contactEmail;
    if (campusAddress !== undefined) tenant.landingPageConfig.campusAddress = campusAddress;
    if (Array.isArray(sectionOrder)) tenant.landingPageConfig.sectionOrder = sectionOrder;
    if (sectionStyles && typeof sectionStyles === 'object') {
      tenant.landingPageConfig.sectionStyles = {
        ...(tenant.landingPageConfig.sectionStyles || {}),
        ...sectionStyles,
      };
    }
    if (institutionalStanding && typeof institutionalStanding === 'object') {
      tenant.landingPageConfig.institutionalStanding = {
        ...(tenant.landingPageConfig.institutionalStanding || {}),
        ...institutionalStanding,
      };
    }
    if (Array.isArray(customSections)) {
      tenant.landingPageConfig.customSections = customSections;
    }
    if (programsTitle !== undefined) tenant.landingPageConfig.programsTitle = programsTitle;
    if (programsSubtitle !== undefined) tenant.landingPageConfig.programsSubtitle = programsSubtitle;
    if (highlightsTitle !== undefined) tenant.landingPageConfig.highlightsTitle = highlightsTitle;
    if (highlightsSubtitle !== undefined) tenant.landingPageConfig.highlightsSubtitle = highlightsSubtitle;
    if (colloquiumsTitle !== undefined) tenant.landingPageConfig.colloquiumsTitle = colloquiumsTitle;
    if (colloquiumsSubtitle !== undefined) tenant.landingPageConfig.colloquiumsSubtitle = colloquiumsSubtitle;
    if (admissionsTitle !== undefined) tenant.landingPageConfig.admissionsTitle = admissionsTitle;
    if (contactTitle !== undefined) tenant.landingPageConfig.contactTitle = contactTitle;
    if (contactSubtitle !== undefined) tenant.landingPageConfig.contactSubtitle = contactSubtitle;
    if (Array.isArray(complianceBadges)) tenant.landingPageConfig.complianceBadges = complianceBadges;

    await tenant.save();
    await cache.del('tenant:' + tenantId).catch(() => {});
    await cache.del('tenant:subdomain:' + tenant.subdomain).catch(() => {});

    return res.status(200).json({
      success: true,
      message: 'Institution public landing page configuration updated successfully',
      landingPageConfig: tenant.landingPageConfig,
    });
  } catch (error) {
    logger.error('Error updating landing page config', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to update landing page config', error: error.message });
  }
};

/**
 * UPLOAD CMS ASSET (BACKGROUND IMAGES, LOGOS, ILLUSTRATIONS)
 * POST /api/tenant/cms/upload-asset
 * Tracked strictly under the tenant's plan storage quota
 */
const uploadCmsAsset = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    // Resolve tenant safely
    let rawTenantId =
      req.body?.tenantId ||
      req.tenantId ||
      req.user?.tenantId ||
      req.tenant?._id ||
      req.headers['x-tenant-id'];

    if (rawTenantId && typeof rawTenantId === 'object' && rawTenantId._id) {
      rawTenantId = rawTenantId._id;
    }

    let tenant = null;
    if (
      rawTenantId &&
      typeof rawTenantId.toString === 'function' &&
      mongoose.Types.ObjectId.isValid(rawTenantId.toString()) &&
      rawTenantId.toString().length === 24
    ) {
      tenant = await Tenant.findById(rawTenantId);
    }

    if (!tenant) {
      const candidateSubdomain =
        (typeof rawTenantId === 'string' && !mongoose.Types.ObjectId.isValid(rawTenantId) ? rawTenantId : null) ||
        req.body?.subdomain ||
        req.headers['x-tenant-subdomain'];

      if (candidateSubdomain) {
        tenant = await Tenant.findOne({
          $or: [
            { subdomain: candidateSubdomain.toLowerCase().trim() },
            { domain: candidateSubdomain.toLowerCase().trim() },
          ],
        });
      }
    }

    if (!tenant && req.user?.role === 'super_admin') {
      tenant = await Tenant.findOne();
    }

    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found for asset upload' });
    }

    const tenantId = tenant._id.toString();
    const fileSizeMB = (req.file.size || 0) / (1024 * 1024);
    const currentUsedMB = tenant.stats?.storageUsedMB || 0;
    const maxStorageMB = tenant.limits?.maxStorageMB || 1024;

    // Strict quota enforcement
    if (currentUsedMB + fileSizeMB > maxStorageMB) {
      // Clean up uploaded file if local
      if (req.file.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (e) {}
      }
      return res.status(400).json({
        success: false,
        message: `Storage quota exceeded for your institution plan. Limit: ${maxStorageMB} MB, Current Usage: ${currentUsedMB.toFixed(1)} MB. Please delete existing assets to upload new ones.`,
        quotaExceeded: true,
        currentUsedMB,
        maxStorageMB,
      });
    }

    let imageUrl = '';
    const baseUrl = process.env.BACKEND_URL || `${req.protocol}://${req.get('host')}`;
    if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY) {
      try {
        const uploadResult = await uploadToCloudinary(
          req.file.buffer || req.file.path,
          {
            folder: `attendease/cms/${tenantId}`,
            publicId: `cms_${Date.now()}`,
            resourceType: 'image',
            originalName: req.file.originalname,
          }
        );
        imageUrl = uploadResult.url;
      } catch (cloudErr) {
        logger.warn('Cloudinary upload fallback to static path', { error: cloudErr.message });
        imageUrl = `${baseUrl}/uploads/${req.file.filename}`;
      }
    } else {
      imageUrl = `${baseUrl}/uploads/${req.file.filename}`;
    }

    const assetItem = {
      assetId: `asset_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      url: imageUrl,
      filename: req.file.filename || req.file.originalname,
      sizeBytes: req.file.size || 0,
      mimetype: req.file.mimetype || 'image/jpeg',
      uploadedAt: new Date(),
    };

    if (!tenant.landingPageConfig) tenant.landingPageConfig = {};
    if (!Array.isArray(tenant.landingPageConfig.cmsAssets)) tenant.landingPageConfig.cmsAssets = [];

    tenant.landingPageConfig.cmsAssets.unshift(assetItem);
    tenant.stats.storageUsedMB = Math.round((currentUsedMB + fileSizeMB) * 100) / 100;
    await tenant.save();

    return res.status(200).json({
      success: true,
      url: imageUrl,
      asset: assetItem,
      filename: assetItem.filename,
      storageUsedMB: tenant.stats.storageUsedMB,
      maxStorageMB,
    });
  } catch (error) {
    logger.error('Error uploading CMS asset', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to upload asset', error: error.message });
  }
};

/**
 * GET TENANT CMS ASSETS
 * GET /api/tenant/cms/assets
 * Strictly scoped to the authenticated tenant
 */
const getTenantCmsAssets = async (req, res) => {
  try {
    let rawTenantId =
      req.tenantId ||
      req.user?.tenantId ||
      req.tenant?._id ||
      req.query?.tenantId ||
      req.headers['x-tenant-id'];

    let tenant = null;
    if (
      rawTenantId &&
      typeof rawTenantId.toString === 'function' &&
      mongoose.Types.ObjectId.isValid(rawTenantId.toString()) &&
      rawTenantId.toString().length === 24
    ) {
      tenant = await Tenant.findById(rawTenantId);
    }

    if (!tenant && req.query?.subdomain) {
      tenant = await Tenant.findOne({ subdomain: req.query.subdomain.toLowerCase() });
    }

    if (!tenant && req.user?.role === 'super_admin') {
      tenant = await Tenant.findOne();
    }

    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    const assets = tenant.landingPageConfig?.cmsAssets || [];
    return res.status(200).json({
      success: true,
      assets,
      storageUsedMB: tenant.stats?.storageUsedMB || 0,
      maxStorageMB: tenant.limits?.maxStorageMB || 1024,
    });
  } catch (error) {
    logger.error('Error fetching CMS assets', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to load assets', error: error.message });
  }
};

/**
 * DELETE TENANT CMS ASSET
 * DELETE /api/tenant/cms/assets/:assetId
 * Strictly scoped to the authenticated tenant
 */
const deleteTenantCmsAsset = async (req, res) => {
  try {
    const { assetId } = req.params;
    if (!assetId) {
      return res.status(400).json({ success: false, message: 'Asset ID is required' });
    }

    let rawTenantId =
      req.tenantId ||
      req.user?.tenantId ||
      req.tenant?._id ||
      req.headers['x-tenant-id'];

    let tenant = null;
    if (
      rawTenantId &&
      typeof rawTenantId.toString === 'function' &&
      mongoose.Types.ObjectId.isValid(rawTenantId.toString()) &&
      rawTenantId.toString().length === 24
    ) {
      tenant = await Tenant.findById(rawTenantId);
    }

    if (!tenant && req.headers['x-tenant-subdomain']) {
      tenant = await Tenant.findOne({ subdomain: req.headers['x-tenant-subdomain'].toLowerCase() });
    }

    if (!tenant && req.user?.role === 'super_admin') {
      tenant = await Tenant.findOne();
    }

    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    const assets = tenant.landingPageConfig?.cmsAssets || [];
    const targetAssetIndex = assets.findIndex((a) => a.assetId === assetId || a._id?.toString() === assetId);

    if (targetAssetIndex === -1) {
      return res.status(404).json({ success: false, message: 'Asset not found in your institution library' });
    }

    const [deletedAsset] = assets.splice(targetAssetIndex, 1);
    const assetMB = (deletedAsset?.sizeBytes || 0) / (1024 * 1024);

    // Delete local file if applicable
    if (deletedAsset?.url && deletedAsset.url.startsWith('/uploads/')) {
      const localFilePath = path.join(__dirname, '..', deletedAsset.url);
      if (fs.existsSync(localFilePath)) {
        try { fs.unlinkSync(localFilePath); } catch (e) {}
      }
    }

    tenant.landingPageConfig.cmsAssets = assets;
    tenant.stats.storageUsedMB = Math.max(0, Math.round(((tenant.stats?.storageUsedMB || 0) - assetMB) * 100) / 100);
    await tenant.save();

    return res.status(200).json({
      success: true,
      message: 'Asset deleted and storage reclaimed successfully',
      storageUsedMB: tenant.stats.storageUsedMB,
      maxStorageMB: tenant.limits?.maxStorageMB || 1024,
    });
  } catch (error) {
    logger.error('Error deleting CMS asset', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to delete asset', error: error.message });
  }
};

module.exports = {
  uploadCmsAsset,
  getTenantCmsAssets,
  deleteTenantCmsAsset,
  // Public functions
  registerTenant,
  getPublicTenantPortal,

  // Protected functions
  getTenantInfo,
  updateTenantSettings,
  updateLandingPageConfig,
  getTenantUsage,
  uploadBrandingImage,
  getSetupStatus,
  completeSetupStep,
  getDashboardStats,
  invalidateTenantStats,
  getTenantLiveStats,
};
