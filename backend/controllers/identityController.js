/**
 * AttendEase Institutional Identity & Accounts Controller
 */

const Tenant = require('../models/Tenant');
const User = require('../models/User');
const InstitutionalIdentity = require('../models/InstitutionalIdentity');
const IdentityProvisioningService = require('../services/identity/identityProvisioningService');
const { getIdentityProviderForTenant } = require('../services/identity/providers');
const { encryptCredentials } = require('../utils/cryptoVault');
const logger = require('../utils/logger');

// 1. Get Tenant Identity Configuration & Overview Stats
exports.getIdentityConfig = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const tenant = await Tenant.findById(tenantId).select('name subdomain identityConfig');

    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    const provider = getIdentityProviderForTenant(tenant);
    const capabilities = provider.getProviderCapabilities();

    // Aggregated stats
    const [totalIdentities, provisionedCount, pendingCount, failedCount, suspendedCount, simulatedCount] =
      await Promise.all([
        InstitutionalIdentity.countDocuments({ tenantId }),
        InstitutionalIdentity.countDocuments({ tenantId, provisioningStatus: 'provisioned' }),
        InstitutionalIdentity.countDocuments({ tenantId, provisioningStatus: 'pending' }),
        InstitutionalIdentity.countDocuments({ tenantId, provisioningStatus: 'failed' }),
        InstitutionalIdentity.countDocuments({ tenantId, provisioningStatus: 'suspended' }),
        InstitutionalIdentity.countDocuments({ tenantId, isSimulated: true }),
      ]);

    const cfg = tenant.identityConfig?.toObject ? tenant.identityConfig.toObject() : (tenant.identityConfig || {});
    // Never send encrypted credentials back to the client
    delete cfg.providerCredentialsEncrypted;

    return res.json({
      success: true,
      config: cfg,
      stats: {
        totalIdentities,
        provisionedCount,
        pendingCount,
        failedCount,
        suspendedCount,
        simulatedCount,
        liveCount: totalIdentities - simulatedCount,
      },
      capabilities,
      hasEncryptedCredentials: !!tenant.identityConfig?.providerCredentialsEncrypted,
    });
  } catch (err) {
    logger.error('getIdentityConfig error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve identity configuration' });
  }
};

// 2. Update Identity Configuration
exports.updateIdentityConfig = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const updates = req.body;

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    if (!tenant.identityConfig) {
      tenant.identityConfig = {};
    }

    const allowedFields = [
      'enabled',
      'identityMode',
      'provider',
      'primaryDomain',
      'authorizedDomains',
      'studentUsernamePattern',
      'facultyUsernamePattern',
      'staffUsernamePattern',
      'collisionStrategy',
      'studentProvisioning',
      'facultyProvisioning',
      'staffProvisioning',
      'graduationPolicy',
      'departurePolicy',
      'notifyPersonalEmailOnProvision',
      'simulationSettings',
    ];

    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        tenant.identityConfig[field] = updates[field];
      }
    }

    await tenant.save();

    return res.json({
      success: true,
      message: 'Institutional identity settings updated successfully',
      config: tenant.identityConfig,
    });
  } catch (err) {
    logger.error('updateIdentityConfig error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to update identity configuration' });
  }
};

// 3. Test Provider Connection / Health Check
exports.testProviderConnection = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    const startTime = Date.now();
    const provider = getIdentityProviderForTenant(tenant);
    const capabilities = provider.getProviderCapabilities();

    // Perform non-destructive probe
    const testEmail = `probe_${Date.now()}@${tenant.identityConfig?.primaryDomain || 'institution.edu'}`;
    const isAvailable = await provider.checkUsernameAvailability(testEmail);
    const latencyMs = Date.now() - startTime;

    return res.json({
      success: true,
      status: 'healthy',
      provider: tenant.identityConfig?.provider || 'simulated',
      identityMode: tenant.identityConfig?.identityMode || 'simulated',
      isSimulated: capabilities.isSimulated,
      capabilities,
      latencyMs,
      message: capabilities.isSimulated
        ? 'Simulated identity provider is active and operating normally (Development Mode).'
        : 'External directory provider connection verified successfully (Production Mode).',
    });
  } catch (err) {
    logger.error('testProviderConnection error:', { error: err.message });
    return res.status(400).json({
      success: false,
      status: 'error',
      message: err.message,
      code: err.code || 'PROVIDER_CONNECTION_FAILED',
    });
  }
};

// 4. Securely Store Provider Credentials (AES-256-GCM)
exports.saveProviderCredentials = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { credentials, provider, serviceAccountEmail, tenantDirectoryId } = req.body;

    if (!credentials) {
      return res.status(400).json({ success: false, message: 'Provider credentials payload is required' });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    const encrypted = encryptCredentials(credentials);

    if (!tenant.identityConfig) tenant.identityConfig = {};
    tenant.identityConfig.providerCredentialsEncrypted = encrypted;
    if (provider) tenant.identityConfig.provider = provider;
    if (!tenant.identityConfig.providerConfig) tenant.identityConfig.providerConfig = {};
    if (serviceAccountEmail) tenant.identityConfig.providerConfig.serviceAccountEmail = serviceAccountEmail;
    if (tenantDirectoryId) tenant.identityConfig.providerConfig.tenantDirectoryId = tenantDirectoryId;
    tenant.identityConfig.providerConfig.lastVerifiedAt = new Date();

    await tenant.save();

    return res.json({
      success: true,
      message: 'Directory credentials encrypted and saved successfully',
      hasEncryptedCredentials: true,
    });
  } catch (err) {
    logger.error('saveProviderCredentials error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to encrypt and store provider credentials' });
  }
};

// 5. List Institutional Identities
exports.getAccounts = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const query = { tenantId };

    if (req.query.status && req.query.status !== 'all') {
      query.provisioningStatus = req.query.status;
    }
    if (req.query.entityType && req.query.entityType !== 'all') {
      query.entityType = req.query.entityType;
    }
    if (req.query.isSimulated !== undefined && req.query.isSimulated !== 'all') {
      query.isSimulated = req.query.isSimulated === 'true';
    }

    const search = (req.query.search || req.query.q || '').trim();
    if (search) {
      const searchRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ collegeEmail: searchRegex }, { personalEmail: searchRegex }];
    }

    const [identities, total] = await Promise.all([
      InstitutionalIdentity.find(query)
        .populate('userId', 'name role rollNo section branch courseName')
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      InstitutionalIdentity.countDocuments(query),
    ]);

    return res.json({
      success: true,
      identities,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    logger.error('getAccounts error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve institutional accounts' });
  }
};

// 6. Get Account Details
exports.getAccountDetails = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;

    const identity = await InstitutionalIdentity.findOne({ _id: id, tenantId })
      .populate('userId', 'name email personalEmail collegeEmail role rollNo section courseName branch isActive')
      .populate('admissionApplicationId', 'applicationNumber applicantName qualifyingMarks status')
      .populate('enrollmentId', 'enrollmentNumber isRegistered section');

    if (!identity) {
      return res.status(404).json({ success: false, message: 'Institutional identity not found' });
    }

    return res.json({
      success: true,
      identity,
    });
  } catch (err) {
    logger.error('getAccountDetails error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve account details' });
  }
};

// 7. Manually Retry Provisioning
exports.retryAccountProvisioning = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;

    const updated = await IdentityProvisioningService.retryProvisioning({
      tenantId,
      identityId: id,
      operatorId: req.user._id,
    });

    return res.json({
      success: true,
      message: `Account provisioning retried successfully: ${updated.collegeEmail}`,
      identity: updated,
    });
  } catch (err) {
    logger.error('retryAccountProvisioning error:', { error: err.message });
    return res.status(400).json({ success: false, message: err.message });
  }
};

// 8. Suspend Account
exports.suspendAccount = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;
    const { reason = 'Administrative action' } = req.body;

    const updated = await IdentityProvisioningService.suspendAccount({
      tenantId,
      identityId: id,
      operatorId: req.user._id,
      reason,
    });

    return res.json({
      success: true,
      message: `Account ${updated.collegeEmail} suspended successfully`,
      identity: updated,
    });
  } catch (err) {
    logger.error('suspendAccount error:', { error: err.message });
    return res.status(400).json({ success: false, message: err.message });
  }
};

// 9. Reactivate Account
exports.reactivateAccount = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;

    const updated = await IdentityProvisioningService.reactivateAccount({
      tenantId,
      identityId: id,
      operatorId: req.user._id,
    });

    return res.json({
      success: true,
      message: `Account ${updated.collegeEmail} reactivated successfully`,
      identity: updated,
    });
  } catch (err) {
    logger.error('reactivateAccount error:', { error: err.message });
    return res.status(400).json({ success: false, message: err.message });
  }
};

// 10. Generate Email Preview
exports.generateEmailPreview = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { firstName, lastName, rollNo, admissionNumber, department, role } = req.body;

    const preview = await IdentityProvisioningService.generatePreviewEmail({
      tenantId,
      firstName,
      lastName,
      rollNo,
      admissionNumber,
      department,
      role,
    });

    return res.json({
      success: true,
      preview,
    });
  } catch (err) {
    logger.error('generateEmailPreview error:', { error: err.message });
    return res.status(400).json({ success: false, message: err.message });
  }
};

// 11. Bulk Provisioning Preview
exports.bulkProvisionPreview = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { role = 'student' } = req.body;

    // Find users who do not have an InstitutionalIdentity yet
    const existingIdentities = await InstitutionalIdentity.find({ tenantId }).select('userId');
    const existingUserIds = existingIdentities.map((i) => i.userId);

    const candidateUsers = await User.find({
      tenantId,
      role,
      isActive: true,
      _id: { $nin: existingUserIds },
    })
      .select('name firstName lastName email personalEmail rollNo section branch courseName')
      .limit(100)
      .lean();

    const previews = [];
    for (const u of candidateUsers) {
      try {
        const nameTokens = (u.name || '').trim().split(' ');
        const fName = u.firstName || nameTokens[0] || 'student';
        const lName = u.lastName || nameTokens.slice(1).join(' ') || '';
        const prev = await IdentityProvisioningService.generatePreviewEmail({
          tenantId,
          firstName: fName,
          lastName: lName,
          rollNo: u.rollNo,
          department: u.branch || u.courseName,
          role: u.role,
        });

        previews.push({
          userId: u._id,
          name: u.name,
          rollNo: u.rollNo,
          personalEmail: u.personalEmail || u.email,
          proposedEmail: prev.email,
          collided: prev.collided,
          status: 'ready',
        });
      } catch (e) {
        previews.push({
          userId: u._id,
          name: u.name,
          error: e.message,
          status: 'error',
        });
      }
    }

    return res.json({
      success: true,
      totalCandidates: candidateUsers.length,
      previews,
    });
  } catch (err) {
    logger.error('bulkProvisionPreview error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to generate bulk provisioning preview' });
  }
};

// 12. Execute Bulk Provisioning
exports.executeBulkProvisioning = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { userIds = [] } = req.body;

    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ success: false, message: 'User IDs array is required for bulk provisioning' });
    }

    const results = await IdentityProvisioningService.processBulkProvisioning({
      tenantId,
      userIds,
      operatorId: req.user._id,
    });

    return res.json({
      success: true,
      message: `Bulk provisioning completed: ${results.provisioned} succeeded, ${results.failed} failed, ${results.skipped} skipped.`,
      results,
    });
  } catch (err) {
    logger.error('executeBulkProvisioning error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to execute bulk provisioning' });
  }
};

