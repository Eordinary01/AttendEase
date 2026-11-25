// routes/tenantRoutes.js
const express = require('express');
const router = express.Router();
const { authenticateToken, adminAuth } = require('../middleware/auth');
const { tenantResolver } = require('../middleware/tenantResolver');
const { cacheMiddleware } = require('../middleware/cache');
const upload = require('../middleware/multer');
const validate = require('../middleware/validate');
const {
  updateTenantSettings,
  completeSetupStep,
  getSetupStatus,
} = require('../validators/tenant');
const {
  getTenantInfo,
  updateTenantSettings: updateTenantSettingsCtrl,
  getTenantUsage,
  uploadBrandingImage,
  getSetupStatus: getSetupStatusCtrl,
  completeSetupStep: completeSetupStepCtrl,
  getDashboardStats,
  getPublicTenantPortal,
  updateLandingPageConfig,
  uploadCmsAsset,
  getTenantCmsAssets,
  deleteTenantCmsAsset,
} = require('../controllers/tenantController');

// Public route: accessible by prospective students, parents, and visitors
router.get('/public/portal/:subdomain', getPublicTenantPortal);

// All routes below require valid user authentication
router.use(authenticateToken);

// Tenant information routes
router.get('/info', cacheMiddleware('tenant', 300), getTenantInfo);
router.put('/settings', adminAuth, updateTenantSettings, updateTenantSettingsCtrl);
router.get('/usage', cacheMiddleware('tenant_usage', 120), getTenantUsage);
router.get('/dashboard-stats', adminAuth, getDashboardStats);

// Public website & CMS configuration
router.put('/landing-page-config', adminAuth, updateLandingPageConfig);
router.post('/cms/upload-asset', adminAuth, upload.single('asset'), uploadCmsAsset);
router.get('/cms/assets', adminAuth, getTenantCmsAssets);
router.delete('/cms/assets/:assetId', adminAuth, deleteTenantCmsAsset);

// Branding image upload
router.post('/branding/upload', adminAuth, upload.single('image'), uploadBrandingImage);

// Onboarding/Setup routes
router.get('/setup-status', adminAuth, getSetupStatus, getSetupStatusCtrl);
router.post('/setup/complete', adminAuth, completeSetupStep, completeSetupStepCtrl);

// Feature flags management
router.get('/features', adminAuth, async (req, res) => {
  try {
    const Tenant = require('../models/Tenant');
    const tenantId = req.user.tenantId || req.tenant?._id;
    const tenant = await Tenant.findById(tenantId).select('settings.featureFlags limits subscription');
    if (!tenant) return res.status(404).json({ success: false, message: 'Tenant not found' });
    const flags = Object.fromEntries(tenant.settings?.featureFlags || new Map());
    return res.status(200).json({
      success: true,
      data: {
        featureFlags: flags,
        plan: tenant.subscription?.plan,
        limits: tenant.limits
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/features', adminAuth, async (req, res) => {
  try {
    const Tenant = require('../models/Tenant');
    const { invalidateTenantCache } = require('../services/cacheWarmingService');
    const tenantId = req.user.tenantId || req.tenant?._id;
    const { flag, value, featureFlags } = req.body;
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ success: false, message: 'Tenant not found' });
    
    if (!tenant.settings) tenant.settings = {};
    if (!tenant.settings.featureFlags) tenant.settings.featureFlags = new Map();

    if (featureFlags && typeof featureFlags === 'object') {
      Object.entries(featureFlags).forEach(([k, v]) => {
        tenant.settings.featureFlags.set(k, Boolean(v));
      });
    } else if (flag !== undefined && value !== undefined) {
      tenant.settings.featureFlags.set(flag, Boolean(value));
    }

    await tenant.save();
    await invalidateTenantCache(tenantId);

    return res.status(200).json({
      success: true,
      message: 'Feature flags updated successfully',
      data: {
        featureFlags: Object.fromEntries(tenant.settings.featureFlags)
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Custom domain verification
router.post('/domain/verify', adminAuth, async (req, res) => {
  try {
    const { verifyCustomDomain } = require('../services/domainService');
    const tenantId = req.user.tenantId || req.tenant?._id;
    const { domain } = req.body;
    const result = await verifyCustomDomain(tenantId, domain);
    if (!result.verified) {
      return res.status(400).json({ success: false, ...result });
    }
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Campus Maintenance management
router.get('/maintenance', adminAuth, async (req, res) => {
  try {
    const Tenant = require('../models/Tenant');
    const tenantId = req.user.tenantId || req.tenant?._id;
    const tenant = await Tenant.findById(tenantId).select('name branding settings.maintenance').lean();
    return res.status(200).json({
      success: true,
      data: tenant?.settings?.maintenance || { isEnabled: false },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/maintenance', adminAuth, async (req, res) => {
  try {
    const Tenant = require('../models/Tenant');
    const Alert = require('../models/Alert');
    const { publishAlertCreated } = require('../events/publishers');
    const { invalidateMaintenanceCache } = require('../middleware/maintenanceCheck');
    const sseManager = require('../utils/sseManager');
    const logger = require('../utils/logger');
    const { isEnabled, startAt, endAt, title, message, notify = true } = req.body;
    const tenantId = req.user.tenantId || req.tenant?._id;
    const tenant = await Tenant.findById(tenantId);

    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    if (!tenant.settings) tenant.settings = {};
    if (!tenant.settings.maintenance) tenant.settings.maintenance = {};

    tenant.settings.maintenance.isEnabled = isEnabled !== undefined ? Boolean(isEnabled) : true;
    if (title) tenant.settings.maintenance.title = title.trim();
    if (message) tenant.settings.maintenance.message = message.trim();
    tenant.settings.maintenance.startAt = startAt ? new Date(startAt) : new Date();
    tenant.settings.maintenance.endAt = endAt ? new Date(endAt) : null;
    tenant.settings.maintenance.updatedBy = req.user._id;

    if (notify) {
      tenant.settings.maintenance.notifiedAt = new Date();
    }

    await tenant.save();
    invalidateMaintenanceCache(tenantId);

    const institutionName = tenant.branding?.institutionName || tenant.name || 'Campus';

    if (tenant.settings.maintenance.isEnabled) {
      const isAdvanceNotice =
        tenant.settings.maintenance.startAt &&
        new Date(tenant.settings.maintenance.startAt) > new Date();

      const alertTitle =
        title?.trim() ||
        (isAdvanceNotice
          ? `${institutionName} Upcoming Scheduled Maintenance`
          : `${institutionName} Scheduled Maintenance`);

      const alertMessage =
        message?.trim() ||
        (isAdvanceNotice
          ? `${institutionName} portal will undergo scheduled maintenance starting at ${new Date(
              tenant.settings.maintenance.startAt
            ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Please finish and save your work.`
          : `${institutionName} portal is currently undergoing scheduled maintenance. Classes and services will resume shortly.`);

      const alertExpiry = tenant.settings.maintenance.endAt
        ? new Date(tenant.settings.maintenance.endAt)
        : new Date(Date.now() + 24 * 60 * 60 * 1000);

      try {
        await Alert.updateMany(
          { tenantId, 'metadata.type': 'campus_maintenance', isActive: true },
          { $set: { isActive: false } }
        );

        const campusAlert = await Alert.create({
          title: alertTitle,
          message: alertMessage,
          type: 'system',
          priority: 'urgent',
          isActive: true,
          isPlatformAlert: false,
          tenantId,
          targetRoles: ['student', 'teacher'],
          createdBy: req.user._id,
          expiryDate: alertExpiry,
          metadata: {
            type: 'campus_maintenance',
            startAt: tenant.settings.maintenance.startAt,
            endAt: tenant.settings.maintenance.endAt,
            isAdvanceNotice,
          },
        });

        publishAlertCreated(tenantId, campusAlert, null);
      } catch (alertErr) {
        logger.error('Failed to create campus maintenance Alert:', { error: alertErr.message });
      }

      // Broadcast SSE alert to users of this tenant
      if (notify) {
        sseManager.publishLocal(tenantId, 'alert.maintenance', {
          title: alertTitle,
          message: alertMessage,
          institutionName,
          scope: 'tenant',
          startAt: tenant.settings.maintenance.startAt,
          endAt: tenant.settings.maintenance.endAt,
          isAdvanceNotice,
          type: 'campus_maintenance',
        });
      }
    } else {
      // Concluding maintenance: deactivate active alerts and publish restoration notice
      try {
        await Alert.updateMany(
          { tenantId, 'metadata.type': 'campus_maintenance', isActive: true },
          { $set: { isActive: false } }
        );

        const restorationAlert = await Alert.create({
          title: `${institutionName} Services Restored`,
          message: 'Campus maintenance has concluded. All student and faculty portals are fully operational.',
          type: 'system',
          priority: 'normal',
          isActive: true,
          isPlatformAlert: false,
          tenantId,
          targetRoles: ['student', 'teacher'],
          createdBy: req.user._id,
          expiryDate: new Date(Date.now() + 6 * 60 * 60 * 1000),
          metadata: {
            type: 'campus_maintenance_restoration',
          },
        });

        publishAlertCreated(tenantId, restorationAlert, null);
      } catch (alertErr) {
        logger.error('Failed to resolve campus maintenance alerts:', { error: alertErr.message });
      }

      sseManager.publishLocal(tenantId, 'alert.maintenance_ended', {
        message: `${institutionName} maintenance has concluded. All campus services are fully restored.`,
        scope: 'tenant',
        timestamp: new Date(),
      });
    }

    logger.info('Campus maintenance configured', {
      tenantId,
      isEnabled: tenant.settings.maintenance.isEnabled,
    });

    return res.status(200).json({
      success: true,
      message: tenant.settings.maintenance.isEnabled
        ? 'Campus maintenance mode activated successfully'
        : 'Campus maintenance concluded. Normal operations restored.',
      data: tenant.settings.maintenance,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/tenant/technical-lead
 * Get campus Lead Solutions Architect configuration, candidate users, and custom roles
 */
router.get('/technical-lead', adminAuth, async (req, res) => {
  try {
    const Tenant = require('../models/Tenant');
    const User = require('../models/User');
    const CustomRole = require('../models/CustomRole');

    const tenantId = req.user.tenantId || req.tenant?._id;
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant context required' });
    }

    const tenant = await Tenant.findById(tenantId).select('name settings.technicalLead');
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    const technicalLead = tenant.settings?.technicalLead ? { ...tenant.settings.technicalLead.toObject?.() || tenant.settings.technicalLead } : null;

    let leadUser = null;
    let customRole = null;
    if (technicalLead?.userId) {
      leadUser = await User.findById(technicalLead.userId).select('name email role phone profilePicture').lean();
    }
    if (technicalLead?.customRoleId) {
      customRole = await CustomRole.findById(technicalLead.customRoleId).select('name description permissions').lean();
    }

    // Query eligible staff candidates and tenant custom roles
    const [candidates, roles] = await Promise.all([
      User.find({
        tenantId,
        role: { $in: ['admin', 'teacher'] },
        isActive: { $ne: false },
      })
        .select('name email role phone')
        .sort({ name: 1 })
        .lean(),
      CustomRole.find({
        tenantId,
        isActive: true,
      })
        .select('name description permissions')
        .sort({ name: 1 })
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        technicalLead: technicalLead
          ? {
              ...technicalLead,
              user: leadUser,
              role: customRole,
            }
          : null,
        candidates,
        roles,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * PUT /api/tenant/technical-lead
 * Self-service assignment of campus Lead Solutions Architect / Technical Lead
 */
router.put('/technical-lead', adminAuth, async (req, res) => {
  try {
    const Tenant = require('../models/Tenant');
    const User = require('../models/User');
    const CustomRole = require('../models/CustomRole');
    const logger = require('../utils/logger');

    const tenantId = req.user.tenantId || req.tenant?._id;
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant context required' });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    const { userId, customRoleId, title, emergencyPhone, slackChannel, officeHours } = req.body;

    if (!tenant.settings) tenant.settings = {};

    if (!userId) {
      // Unassign lead
      tenant.settings.technicalLead = {
        userId: null,
        customRoleId: null,
        title: 'Lead Solutions Architect',
        emergencyPhone: '',
        slackChannel: '',
        officeHours: 'Mon - Fri, 9:00 AM - 6:00 PM IST',
        assignedAt: null,
        assignedBy: null,
      };
      await tenant.save();

      return res.status(200).json({
        success: true,
        message: 'Campus Lead Solutions Architect unassigned',
        data: tenant.settings.technicalLead,
      });
    }

    // Validate user belongs to tenant
    const targetUser = await User.findOne({ _id: userId, tenantId });
    if (!targetUser) {
      return res.status(400).json({
        success: false,
        message: 'Selected staff member does not belong to this campus.',
      });
    }

    // Validate role if specified
    if (customRoleId) {
      const targetRole = await CustomRole.findOne({ _id: customRoleId, tenantId });
      if (!targetRole) {
        return res.status(400).json({
          success: false,
          message: 'Selected custom role not found for this campus.',
        });
      }

      // Ensure user has this custom role assigned
      if (!targetUser.customRoles) targetUser.customRoles = [];
      const hasRole = targetUser.customRoles.some(
        (cr) => (cr.roleId || cr).toString() === customRoleId.toString()
      );
      if (!hasRole) {
        targetUser.customRoles.push({
          roleId: customRoleId,
          isPrimary: false,
        });
        await targetUser.save();
      }
    }

    tenant.settings.technicalLead = {
      userId: targetUser._id,
      customRoleId: customRoleId || null,
      title: (title || 'Lead Solutions Architect').trim(),
      emergencyPhone: (emergencyPhone || targetUser.phone || '').trim(),
      slackChannel: (slackChannel || '').trim(),
      officeHours: (officeHours || 'Mon - Fri, 9:00 AM - 6:00 PM IST').trim(),
      assignedAt: new Date(),
      assignedBy: req.user._id,
    };

    await tenant.save();

    logger.info('Campus technical lead designated', {
      tenantId,
      userId: targetUser._id,
      roleId: customRoleId,
    });

    return res.status(200).json({
      success: true,
      message: 'Campus Lead Solutions Architect configured successfully',
      data: tenant.settings.technicalLead,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/tenant/email-templates/test
 * Dispatches a test rendering of an email template to the admin's email address
 */
router.post('/email-templates/test', adminAuth, async (req, res) => {
  try {
    const { templateKey, subject, body } = req.body;
    const { sendMail } = require('../utils/emailService');
    const adminEmail = req.user.email;
    if (!adminEmail) {
      return res.status(400).json({ success: false, message: 'Admin email not found on current user record' });
    }

    const sampleTokens = {
      '{{studentName}}': 'Alexander Sharma',
      '{{rollNo}}': 'CS-2026-042',
      '{{streakLength}}': '3',
      '{{institutionName}}': req.tenant?.name || 'AttendEase Academy',
      '{{date}}': new Date().toLocaleDateString('en-GB'),
      '{{section}}': 'CS-A',
      '{{percentage}}': '68.5%',
      '{{fineAmount}}': '₹150',
    };

    let renderedSubject = subject || 'Test Notification Subject';
    let renderedBody = body || 'This is a sample test dispatch from your campus notification engine.';

    Object.entries(sampleTokens).forEach(([token, val]) => {
      renderedSubject = renderedSubject.split(token).join(val);
      renderedBody = renderedBody.split(token).join(val);
    });

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
        <div style="padding-bottom: 12px; margin-bottom: 16px; border-bottom: 2px solid #6366f1;">
          <span style="font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; color: #6366f1;">
            [SAMPLE TEST DISPATCH] ${req.tenant?.name || 'AttendEase'}
          </span>
          <h2 style="color: #0f172a; margin: 6px 0 0 0; font-size: 18px;">${renderedSubject}</h2>
        </div>
        <div style="color: #334155; font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${renderedBody}</div>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="font-size: 11px; color: #94a3b8; margin-bottom: 0;">This test was dispatched to ${adminEmail} from the AttendEase Template Customizer.</p>
      </div>
    `;

    await sendMail({
      to: adminEmail,
      subject: `[TEST PREVIEW] ${renderedSubject}`,
      html,
      skipVerificationCheck: true,
    });

    return res.status(200).json({
      success: true,
      message: `Test email successfully sent to ${adminEmail}`,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
