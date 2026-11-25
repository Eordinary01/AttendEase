const Tenant = require('../models/Tenant');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const logger = require('../utils/logger');

class WhiteLabelService {
  /**
   * Provision a new institutional campus under a reseller account
   */
  async createTenant(resellerId, data) {
    const {
      name,
      subdomain,
      adminEmail,
      adminName,
      adminPassword,
      customDomain,
      branding = {},
      plan = 'enterprise',
      maxStudents = 1000,
      maxTeachers = 50,
    } = data;

    if (!name || !subdomain || !adminEmail) {
      throw new Error('Institution name, subdomain, and administrator email are required.');
    }

    const cleanSubdomain = subdomain.toLowerCase().trim().replace(/[^a-z0-9-]/g, '');

    // Check subdomain uniqueness
    const existingTenant = await Tenant.findOne({ subdomain: cleanSubdomain });
    if (existingTenant) {
      throw new Error(`Subdomain "${cleanSubdomain}" is already claimed by another institution.`);
    }

    // Check admin email uniqueness
    const existingUser = await User.findOne({ email: adminEmail.toLowerCase().trim() });
    if (existingUser) {
      throw new Error(`User with email "${adminEmail}" already exists.`);
    }

    // Create the tenant
    const newTenant = await Tenant.create({
      name: name.trim(),
      subdomain: cleanSubdomain,
      customDomain: customDomain ? customDomain.toLowerCase().trim() : null,
      resellerId,
      createdBy: resellerId,
      branding: {
        institutionName: branding.institutionName || name.trim(),
        logo: branding.logo || null,
        primaryColor: branding.primaryColor || '#6366f1',
        secondaryColor: branding.secondaryColor || '#8b5cf6',
        accentColor: branding.accentColor || branding.primaryColor || '#6366f1',
        welcomeMessage: branding.welcomeMessage || `Welcome to ${name.trim()}`,
        favicon: branding.favicon || null,
      },
      subscription: {
        plan,
        status: 'active',
        startDate: new Date(),
        trialEndsAt: null,
      },
      limits: {
        maxStudents,
        maxTeachers,
        maxAdmins: 5,
        maxStorageMB: 10240,
      },
    });

    // Create Campus Administrator Account
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(adminPassword || 'AttendEase@2026', salt);

    const adminUser = await User.create({
      name: adminName || 'Campus Administrator',
      email: adminEmail.toLowerCase().trim(),
      password: passwordHash,
      role: 'admin',
      tenantId: newTenant._id,
      institutionName: newTenant.name,
      isActive: true,
    });

    logger.info('Reseller provisioned new tenant', {
      resellerId,
      tenantId: newTenant._id,
      subdomain: cleanSubdomain,
    });

    return {
      tenant: newTenant,
      admin: {
        id: adminUser._id,
        name: adminUser.name,
        email: adminUser.email,
        role: adminUser.role,
      },
    };
  }

  /**
   * List all institutions managed by a reseller
   */
  async getTenants(resellerId) {
    const tenants = await Tenant.find({ resellerId, deletedAt: null })
      .select('name subdomain customDomain sslEnabled branding subscription limits stats createdAt')
      .sort({ createdAt: -1 })
      .lean();

    return tenants;
  }

  /**
   * Update branding and custom domain for a reseller's tenant
   */
  async updateTenantBranding(resellerId, tenantId, brandingData, isSuperAdmin = false) {
    const query = isSuperAdmin ? { _id: tenantId } : { _id: tenantId, resellerId };
    const tenant = await Tenant.findOne(query);

    if (!tenant) {
      throw new Error('Tenant not found or access denied');
    }

    if (brandingData.customDomain !== undefined) {
      const cleanDomain = brandingData.customDomain
        ? brandingData.customDomain.toLowerCase().trim()
        : null;

      // Verify domain uniqueness if setting a domain
      if (cleanDomain && cleanDomain !== tenant.customDomain) {
        const domainInUse = await Tenant.findOne({ customDomain: cleanDomain, _id: { $ne: tenant._id } });
        if (domainInUse) {
          throw new Error(`Domain "${cleanDomain}" is already in use by another institution.`);
        }
      }
      tenant.customDomain = cleanDomain;
    }

    if (!tenant.branding) tenant.branding = {};

    const fields = ['logo', 'primaryColor', 'secondaryColor', 'accentColor', 'institutionName', 'welcomeMessage', 'favicon', 'bannerImage'];
    for (const f of fields) {
      if (brandingData[f] !== undefined) {
        tenant.branding[f] = brandingData[f];
      }
    }

    await tenant.save();

    logger.info('White-label branding updated', { tenantId: tenant._id, resellerId });
    return tenant;
  }

  /**
   * Aggregated reseller fleet metrics
   */
  async getResellerMetrics(resellerId) {
    const tenants = await Tenant.find({ resellerId, deletedAt: null }).lean();

    let totalStudents = 0;
    let totalFaculty = 0;
    let activeCampuses = 0;

    for (const t of tenants) {
      totalStudents += t.stats?.totalStudents || 0;
      totalFaculty += t.stats?.totalTeachers || 0;
      if (t.subscription?.status === 'active') {
        activeCampuses += 1;
      }
    }

    return {
      totalCampuses: tenants.length,
      activeCampuses,
      totalStudents,
      totalFaculty,
      resellerTier: 'Authorized Solutions Reseller (Partner Tier)',
      commissionRate: '25%',
    };
  }
}

module.exports = new WhiteLabelService();
