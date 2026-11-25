const express = require('express');
const router = express.Router();
const MaintenanceSettings = require('../models/MaintenanceSettings');
const Tenant = require('../models/Tenant');
const Alert = require('../models/Alert');
const { authenticateToken, superAdminAuth, adminAuth } = require('../middleware/auth');
const { tenantResolver } = require('../middleware/tenantResolver');
const { invalidateMaintenanceCache } = require('../middleware/maintenanceCheck');
const { publishAlertCreated } = require('../events/publishers');
const sseManager = require('../utils/sseManager');
const logger = require('../utils/logger');

/**
 * GET /api/maintenance/status
 * Public endpoint to check active maintenance status (global + optional tenant context)
 */
router.get('/status', async (req, res) => {
  try {
    const globalSettings = await MaintenanceSettings.getSettings();
    const now = new Date();

    const globalActive =
      globalSettings.isEnabled &&
      (!globalSettings.startAt || new Date(globalSettings.startAt) <= now) &&
      (!globalSettings.endAt || new Date(globalSettings.endAt) > now);

    const globalScheduled =
      globalSettings.isEnabled &&
      Boolean(globalSettings.startAt) &&
      new Date(globalSettings.startAt) > now;

    let tenantMaintenance = null;
    let tenantActive = false;
    let tenantScheduled = false;

    const subdomain = req.query.subdomain || req.headers['x-tenant-subdomain'];
    let tenantId = req.query.tenantId || req.headers['x-tenant-id'];

    if (!tenantId && req.headers.authorization?.startsWith('Bearer ')) {
      try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(req.headers.authorization.slice(7), process.env.JWT_SECRET);
        if (decoded?.tenantId) {
          tenantId = decoded.tenantId;
        }
      } catch (e) {
        // Silently ignore invalid or expired tokens in public status endpoint
      }
    }

    if (subdomain || tenantId) {
      const query = tenantId ? { _id: tenantId } : { subdomain: subdomain.toLowerCase() };
      const tenant = await Tenant.findOne(query).select('name branding settings.maintenance').lean();
      if (tenant?.settings?.maintenance) {
        const tm = tenant.settings.maintenance;
        tenantActive =
          tm.isEnabled &&
          (!tm.startAt || new Date(tm.startAt) <= now) &&
          (!tm.endAt || new Date(tm.endAt) > now);
        tenantScheduled =
          tm.isEnabled &&
          Boolean(tm.startAt) &&
          new Date(tm.startAt) > now;
        tenantMaintenance = {
          ...tm,
          institutionName: tenant.branding?.institutionName || tenant.name,
        };
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        isMaintenanceActive: globalActive || tenantActive,
        isMaintenanceScheduled: globalScheduled || tenantScheduled,
        global: {
          scope: 'global',
          isEnabled: globalSettings.isEnabled,
          isActive: globalActive,
          isScheduled: globalScheduled,
          title: globalSettings.title,
          message: globalSettings.message,
          startAt: globalSettings.startAt,
          endAt: globalSettings.endAt,
          hasBypassToken: !!globalSettings.bypassToken,
        },
        tenant: tenantMaintenance
          ? {
              scope: 'tenant',
              isEnabled: tenantMaintenance.isEnabled,
              isActive: tenantActive,
              isScheduled: tenantScheduled,
              title: tenantMaintenance.title || `${tenantMaintenance.institutionName} Scheduled Maintenance`,
              institutionName: tenantMaintenance.institutionName,
              message: tenantMaintenance.message,
              startAt: tenantMaintenance.startAt,
              endAt: tenantMaintenance.endAt,
            }
          : null,
      },
    });
  } catch (error) {
    logger.error('Error fetching maintenance status:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve maintenance status',
      error: error.message,
    });
  }
});

/**
 * GET /api/admin/maintenance/settings or /api/maintenance/settings
 * SuperAdmin: View complete global maintenance settings
 */
router.get(['/settings', '/admin/settings'], authenticateToken, superAdminAuth, async (req, res) => {
  try {
    const settings = await MaintenanceSettings.getSettings();
    return res.status(200).json({
      success: true,
      data: settings,
    });
  } catch (error) {
    logger.error('Error reading maintenance settings:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/admin/maintenance/start or /api/maintenance/start
 * SuperAdmin: Schedule or trigger global platform maintenance
 */
router.post(['/start', '/admin/start'], authenticateToken, superAdminAuth, async (req, res) => {
  try {
    const {
      title,
      message,
      startAt,
      endAt,
      allowedIPs,
      bypassToken,
      notify = true,
    } = req.body;

    let settings = await MaintenanceSettings.getSettings();

    settings.isEnabled = true;
    if (title !== undefined) settings.title = title.trim();
    if (message !== undefined) settings.message = message.trim();
    settings.startAt = startAt ? new Date(startAt) : new Date();
    settings.endAt = endAt ? new Date(endAt) : null;
    if (Array.isArray(allowedIPs)) settings.allowedIPs = allowedIPs;
    if (bypassToken !== undefined) settings.bypassToken = bypassToken ? bypassToken.trim() : null;
    settings.updatedBy = req.user._id;

    if (notify) {
      settings.notifiedAt = new Date();
    }

    await settings.save();
    invalidateMaintenanceCache();

    const isAdvanceNotice = settings.startAt && new Date(settings.startAt) > new Date();

    // 1. Create or update persistent System Platform Alert
    try {
      await Alert.updateMany(
        { isPlatformAlert: true, 'metadata.type': 'maintenance', isActive: true },
        { $set: { isActive: false } }
      );

      const alertExpiry = settings.endAt ? new Date(settings.endAt) : new Date(Date.now() + 24 * 60 * 60 * 1000);
      const maintenanceAlert = await Alert.create({
        title: settings.title || (isAdvanceNotice ? 'Upcoming Platform Maintenance' : 'Scheduled System Maintenance'),
        message: settings.message || (isAdvanceNotice
          ? `AttendEase will undergo scheduled maintenance starting at ${new Date(settings.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Please finish and save your work.`
          : 'AttendEase platform is currently undergoing system maintenance. All services will resume shortly.'),
        type: 'system',
        priority: 'urgent',
        isActive: true,
        isPlatformAlert: true,
        targetRoles: ['admin', 'teacher', 'student'],
        createdBy: req.user._id,
        expiryDate: alertExpiry,
        metadata: {
          type: 'maintenance',
          startAt: settings.startAt,
          endAt: settings.endAt,
          isAdvanceNotice,
        },
      });

      // Broadcast alert.created event to all connected sessions
      publishAlertCreated(null, maintenanceAlert, null);
    } catch (alertErr) {
      logger.error('Failed to create persistent maintenance Alert record:', { error: alertErr.message });
    }

    // 2. Broadcast direct SSE alert to all connected sessions
    sseManager.publishLocal(null, 'alert.maintenance', {
      title: settings.title,
      message: settings.message,
      startAt: settings.startAt,
      endAt: settings.endAt,
      isAdvanceNotice,
      type: 'maintenance_warning',
    });

    logger.info('Global maintenance mode enabled by SuperAdmin', {
      user: req.user.email,
      startAt: settings.startAt,
      endAt: settings.endAt,
    });

    return res.status(200).json({
      success: true,
      message: 'Global maintenance mode activated successfully',
      data: settings,
    });
  } catch (error) {
    logger.error('Error starting maintenance mode:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/admin/maintenance/end or /api/maintenance/end
 * SuperAdmin: End global platform maintenance immediately
 */
router.post(['/end', '/admin/end'], authenticateToken, superAdminAuth, async (req, res) => {
  try {
    let settings = await MaintenanceSettings.getSettings();

    settings.isEnabled = false;
    settings.updatedBy = req.user._id;
    await settings.save();
    invalidateMaintenanceCache();

    // 1. Mark previous active maintenance alerts as resolved
    try {
      await Alert.updateMany(
        { isPlatformAlert: true, 'metadata.type': 'maintenance', isActive: true },
        { $set: { isActive: false } }
      );

      // Create restoration alert
      const restorationAlert = await Alert.create({
        title: 'Platform Services Restored',
        message: 'Platform maintenance has concluded successfully. All services, portals, and features are fully operational.',
        type: 'system',
        priority: 'normal',
        isActive: true,
        isPlatformAlert: true,
        targetRoles: ['admin', 'teacher', 'student'],
        createdBy: req.user._id,
        expiryDate: new Date(Date.now() + 6 * 60 * 60 * 1000),
        metadata: {
          type: 'maintenance_restoration',
        },
      });

      publishAlertCreated(null, restorationAlert, null);
    } catch (alertErr) {
      logger.error('Failed to update maintenance Alert records upon end:', { error: alertErr.message });
    }

    // 2. Broadcast SSE unlock event to all clients
    sseManager.publishLocal(null, 'alert.maintenance_ended', {
      message: 'Platform maintenance has concluded. All services are restored.',
      timestamp: new Date(),
    });

    logger.info('Global maintenance mode concluded by SuperAdmin', { user: req.user.email });

    return res.status(200).json({
      success: true,
      message: 'Maintenance mode concluded. Platform services unlocked.',
      data: settings,
    });
  } catch (error) {
    logger.error('Error ending maintenance mode:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/admin/maintenance/notify or /api/maintenance/notify
 * SuperAdmin: Broadcast scheduled maintenance announcement to all tenants
 */
router.post(['/notify', '/admin/notify'], authenticateToken, superAdminAuth, async (req, res) => {
  try {
    const settings = await MaintenanceSettings.getSettings();
    const sentCount = sseManager.publishLocal(null, 'alert.maintenance', {
      title: req.body.title || settings.title,
      message: req.body.message || settings.message,
      startAt: settings.startAt,
      endAt: settings.endAt,
      type: 'maintenance_announcement',
    });

    settings.notifiedAt = new Date();
    await settings.save();

    return res.status(200).json({
      success: true,
      message: `Maintenance notification broadcasted to ${sentCount} active client sessions.`,
      sentCount,
    });
  } catch (error) {
    logger.error('Error broadcasting maintenance notification:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/tenant/maintenance or /api/maintenance/tenant
 * Campus Admin: View campus-specific maintenance configuration
 */
router.get(['/tenant', '/tenant/maintenance', '/maintenance'], authenticateToken, adminAuth, tenantResolver, async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId || (req.tenant && req.tenant._id);
    const tenant = await Tenant.findById(tenantId).select('name settings.maintenance').lean();
    return res.status(200).json({
      success: true,
      data: tenant?.settings?.maintenance || { isEnabled: false },
    });
  } catch (error) {
    logger.error('Error getting tenant maintenance:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/tenant/maintenance or /api/maintenance/tenant
 * Campus Admin: Schedule or toggle campus-specific maintenance window
 */
router.post(['/tenant', '/tenant/maintenance', '/maintenance'], authenticateToken, adminAuth, tenantResolver, async (req, res) => {
  try {
    const { isEnabled, startAt, endAt, title, message, notify = true } = req.body;
    const tenant = await Tenant.findById(req.tenantId);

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
    invalidateMaintenanceCache();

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
          { tenantId: req.tenantId, 'metadata.type': 'campus_maintenance', isActive: true },
          { $set: { isActive: false } }
        );

        const campusAlert = await Alert.create({
          title: alertTitle,
          message: alertMessage,
          type: 'system',
          priority: 'urgent',
          isActive: true,
          isPlatformAlert: false,
          tenantId: req.tenantId,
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

        publishAlertCreated(req.tenantId, campusAlert, null);
      } catch (alertErr) {
        logger.error('Failed to create campus maintenance Alert:', { error: alertErr.message });
      }

      // Broadcast SSE alert to users of this tenant
      sseManager.publishLocal(req.tenantId, 'alert.maintenance', {
        title: alertTitle,
        message: alertMessage,
        institutionName,
        scope: 'tenant',
        startAt: tenant.settings.maintenance.startAt,
        endAt: tenant.settings.maintenance.endAt,
        isAdvanceNotice,
        type: 'campus_maintenance',
      });
    } else {
      // Concluding maintenance: deactivate active alerts and publish restoration notice
      try {
        await Alert.updateMany(
          { tenantId: req.tenantId, 'metadata.type': 'campus_maintenance', isActive: true },
          { $set: { isActive: false } }
        );

        const restorationAlert = await Alert.create({
          title: `${institutionName} Services Restored`,
          message: 'Campus maintenance has concluded. All student and faculty portals are fully operational.',
          type: 'system',
          priority: 'normal',
          isActive: true,
          isPlatformAlert: false,
          tenantId: req.tenantId,
          targetRoles: ['student', 'teacher'],
          createdBy: req.user._id,
          expiryDate: new Date(Date.now() + 6 * 60 * 60 * 1000),
          metadata: {
            type: 'campus_maintenance_restoration',
          },
        });

        publishAlertCreated(req.tenantId, restorationAlert, null);
      } catch (alertErr) {
        logger.error('Failed to resolve campus maintenance alerts:', { error: alertErr.message });
      }

      // Broadcast SSE unlock event to users of this tenant
      sseManager.publishLocal(req.tenantId, 'alert.maintenance_ended', {
        message: 'Campus maintenance has concluded. All services are restored.',
        scope: 'tenant',
        timestamp: new Date(),
      });
    }

    logger.info('Campus maintenance configured', {
      tenantId: req.tenantId,
      isEnabled: tenant.settings.maintenance.isEnabled,
    });

    return res.status(200).json({
      success: true,
      message: tenant.settings.maintenance.isEnabled
        ? 'Campus maintenance mode activated successfully'
        : 'Campus maintenance concluded. Services restored.',
      data: tenant.settings.maintenance,
    });
  } catch (error) {
    logger.error('Error updating tenant maintenance:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
