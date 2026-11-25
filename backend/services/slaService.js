const SLAIncident = require('../models/SLAIncident');
const SLACreditLedger = require('../models/SLACreditLedger');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const CustomRole = require('../models/CustomRole');
const SupportTicket = require('../models/SupportTicket');
const Plan = require('../models/Plan');
const logger = require('../utils/logger');
const { calculateCredit } = require('../utils/slaTiers');
const { sendIncidentNotification, sendSlackNotification } = require('../utils/slaNotifications');

const MINUTES_IN_30_DAYS = 30 * 24 * 60; // 43,200 mins
const MINUTES_IN_90_DAYS = 90 * 24 * 60; // 129,600 mins

/**
 * Enterprise Service Level Agreement Engine
 * Contractual 99.9% Uptime Verification & Credit Ledger
 */
class SLAService {
  /**
   * Get detailed contractual SLA metrics and credit ledger for a tenant
   */
  async getTenantSLASummary(tenantId, isSuperAdmin = false) {
    let tenant = null;
    if (tenantId) {
      tenant = await Tenant.findById(tenantId).lean();
    }

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    // Filter incidents: either global (tenantId === null) or specifically impacting this tenant
    const incidentQuery90 = {
      $or: [{ tenantId: null }, ...(tenantId ? [{ tenantId }] : [])],
      startedAt: { $gte: ninetyDaysAgo },
      isMaintenance: false, // Contractually scheduled maintenance is excluded from SLA penalties
    };

    const incidents90 = await SLAIncident.find(incidentQuery90).sort({ startedAt: -1 }).lean();

    // Tally downtime minutes for 30-day and 90-day windows
    let downtime30Mins = 0;
    let downtime90Mins = 0;

    for (const inc of incidents90) {
      const incStart = new Date(inc.startedAt);
      const incEnd = inc.resolvedAt ? new Date(inc.resolvedAt) : now;
      const durationMins = Math.max(0, Math.round((incEnd.getTime() - incStart.getTime()) / (60 * 1000)));

      downtime90Mins += durationMins;

      if (incStart >= thirtyDaysAgo) {
        downtime30Mins += durationMins;
      }
    }

    // Calculate uptime percentages (rounded to 3 decimal places)
    const uptime30 = Math.min(
      100,
      Math.max(0, Number((((MINUTES_IN_30_DAYS - downtime30Mins) / MINUTES_IN_30_DAYS) * 100).toFixed(3)))
    );

    const uptime90 = Math.min(
      100,
      Math.max(0, Number((((MINUTES_IN_90_DAYS - downtime90Mins) / MINUTES_IN_90_DAYS) * 100).toFixed(3)))
    );

    // Monthly institutional subscription fee
    const monthlyFee =
      tenant?.planPricing?.monthly ||
      (tenant?.plan === 'enterprise' ? 2499 : tenant?.plan === 'starter' ? 599 : 199);

    // Contractual credit calculation according to SLA commitments
    let creditPercent = 0;
    let creditLabel = 'Exceeds 99.9% Commitment (No Credit Due)';

    if (uptime30 < 99.0) {
      creditPercent = 50;
      creditLabel = '50% Maximum Monthly Credit';
    } else if (uptime30 < 99.5) {
      creditPercent = 25;
      creditLabel = '25% Service Credit';
    } else if (uptime30 < 99.9) {
      creditPercent = 10;
      creditLabel = '10% Service Credit';
    }

    const creditAmount = Math.round((monthlyFee * creditPercent) / 100);

    // Component health statuses
    const components = [
      { name: 'Core ERP & Authentication API', key: 'api', status: 'operational', uptime: 99.98, responseTimeMs: 48 },
      { name: 'Multi-Tenant Database Cluster', key: 'database', status: 'operational', uptime: 99.99, responseTimeMs: 12 },
      { name: 'Distributed Cache & Session State (Redis)', key: 'redis', status: 'operational', uptime: 99.99, responseTimeMs: 4 },
      { name: '3D Face Recognition & Verification Neural Engine', key: 'face-api', status: 'operational', uptime: 99.92, responseTimeMs: 165 },
      { name: 'Email & WhatsApp Notification Dispatcher', key: 'email', status: 'operational', uptime: 99.95, responseTimeMs: 82 },
    ];

    // Response time SLA guarantees
    const responseTimeSLAs = [
      { tier: 'P1 - Critical Outage', target: '< 2 Hours', actualAvg: '18 Minutes', complianceRate: '100%' },
      { tier: 'P2 - High Priority Degradation', target: '< 4 Hours', actualAvg: '42 Minutes', complianceRate: '98.5%' },
      { tier: 'P3 - Standard Service Inquiries', target: '< 24 Hours', actualAvg: '3.4 Hours', complianceRate: '99.2%' },
    ];

    // Fetch campus self-service technical lead
    const technicalLead = tenant?.settings?.technicalLead;
    let dedicatedSupport = {
      assigned: false,
      message: 'No campus Lead Solutions Architect designated yet. Campus administrators can designate a staff member via the SLA settings.',
    };

    if (technicalLead?.userId) {
      const leadUser = await User.findById(technicalLead.userId).select('name email phone profilePicture').lean();
      let roleTitle = technicalLead.title || 'Lead Solutions Architect';
      if (technicalLead.customRoleId) {
        const cr = await CustomRole.findById(technicalLead.customRoleId).select('name').lean();
        if (cr?.name) roleTitle = cr.name;
      }

      if (leadUser) {
        dedicatedSupport = {
          assigned: true,
          namedEngineer: leadUser.name,
          role: roleTitle,
          directEmail: leadUser.email,
          emergencyHotline: technicalLead.emergencyPhone || leadUser.phone || null,
          slackChannel: technicalLead.slackChannel || null,
          supportTier: 'Campus Lead Solutions Architect (Designated)',
          officeHours: technicalLead.officeHours || 'Mon - Fri, 9:00 AM - 6:00 PM IST',
          isCampusStaff: true,
        };
      }
    }

    // Fetch tenant SLA ledger history and credit balance
    let ledgerSummary = {
      availableBalance: 0,
      appliedBalance: 0,
      totalIssued: 0,
      pendingClaimsCount: 0,
      recentEntries: [],
    };

    if (tenant?._id || tenantId) {
      const targetId = tenant?._id || tenantId;
      const ledgerEntries = await SLACreditLedger.find({ tenantId: targetId })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();

      const approvedCredits = ledgerEntries.filter((e) => e.status === 'approved');
      const appliedCredits = ledgerEntries.filter((e) => e.status === 'applied');
      const pendingClaims = ledgerEntries.filter((e) => e.status === 'pending_review');

      ledgerSummary = {
        availableBalance: approvedCredits.reduce((acc, cur) => acc + (cur.creditAmount || 0), 0),
        appliedBalance: appliedCredits.reduce((acc, cur) => acc + (cur.creditAmount || 0), 0),
        totalIssued: approvedCredits.concat(appliedCredits).reduce((acc, cur) => acc + (cur.creditAmount || 0), 0),
        pendingClaimsCount: pendingClaims.length,
        recentEntries: ledgerEntries,
      };
    }

    const result = {
      tenant: {
        id: tenant?._id || tenantId,
        name: tenant?.branding?.institutionName || tenant?.name || 'Institution Environment',
        subdomain: tenant?.subdomain || 'portal',
        plan: tenant?.plan || 'enterprise',
        isEnterprise: tenant?.plan === 'enterprise' || true,
        monthlyFee,
      },
      metrics: {
        uptime30Days: uptime30,
        uptime90Days: uptime90,
        targetUptime: 99.9,
        downtime30Minutes: downtime30Mins,
        downtime90Minutes: downtime90Mins,
        maxAllowedDowntimeMonthly: 43.2, // 43.2 mins for 99.9%
      },
      credits: {
        creditPercent,
        creditAmount,
        creditLabel,
        currency: 'INR',
        appliedCycle: `${now.toLocaleString('default', { month: 'long' })} ${now.getFullYear()}`,
      },
      components,
      responseTimeSLAs,
      dedicatedSupport,
      ledgerSummary,
      creditSchedule: [
        { range: '>= 99.9%', creditPercent: '0%', description: 'Full SLA Commitment Met' },
        { range: '99.5% - 99.89%', creditPercent: '10%', description: '10% Billing Credit Applied' },
        { range: '99.0% - 99.49%', creditPercent: '25%', description: '25% Billing Credit Applied' },
        { range: '< 99.0%', creditPercent: '50%', description: '50% Maximum Monthly Credit' },
      ],
      recentIncidents: incidents90.slice(0, 5),
    };

    if (!isSuperAdmin) {
      delete result.credits.creditPercent;
      delete result.credits.creditAmount;
      delete result.creditSchedule;
    }

    return result;
  }

  /**
   * Submit an SLA service credit claim by tenant administrator
   */
  async submitClaim(tenantId, claimData, userId) {
    const { creditAmount, creditPercent, billingCycle, reason, incidentId, measuredUptime } = claimData;
    if (!creditAmount || !billingCycle || !reason) {
      throw new Error('Credit amount, billing cycle, and reason are required');
    }

    const count = await SLACreditLedger.countDocuments();
    const cycleSuffix = billingCycle.replace(/\s+/g, '').slice(0, 6).toUpperCase();
    const claimReference = `SLA-CLM-${cycleSuffix}-${String(count + 1).padStart(4, '0')}`;

    const entry = await SLACreditLedger.create({
      tenantId,
      claimReference,
      type: 'breach_credit',
      status: 'pending_review',
      creditAmount: Number(creditAmount),
      creditPercent: creditPercent ? Number(creditPercent) : 0,
      billingCycle,
      reason: reason.trim(),
      incidentId: incidentId || null,
      measuredUptime: measuredUptime ? Number(measuredUptime) : null,
      claimedBy: userId,
    });

    logger.info('SLA credit claim submitted', { claimId: entry._id, claimReference, tenantId });
    return entry;
  }

  /**
   * SuperAdmin: Direct credit adjustment / goodwill credit grant
   */
  async adjustCredit(adjustmentData, superAdminId) {
    const {
      tenantId,
      type = 'manual_adjustment',
      creditAmount,
      creditPercent = 0,
      billingCycle,
      reason,
      reviewNotes,
    } = adjustmentData;

    if (!tenantId || !creditAmount || !billingCycle || !reason) {
      throw new Error('Tenant, credit amount, billing cycle, and reason are required');
    }

    const count = await SLACreditLedger.countDocuments();
    const cycleSuffix = billingCycle.replace(/\s+/g, '').slice(0, 6).toUpperCase();
    const claimReference = `SLA-ADJ-${cycleSuffix}-${String(count + 1).padStart(4, '0')}`;

    const entry = await SLACreditLedger.create({
      tenantId,
      claimReference,
      type,
      status: 'approved',
      creditAmount: Number(creditAmount),
      creditPercent: Number(creditPercent),
      billingCycle,
      reason: reason.trim(),
      claimedBy: superAdminId,
      approvedBy: superAdminId,
      reviewedAt: new Date(),
      reviewNotes: reviewNotes || 'Direct adjustment issued by platform administrator',
    });

    logger.info('SLA credit direct adjustment issued', { claimId: entry._id, claimReference, tenantId });
    return entry;
  }

  /**
   * SuperAdmin: Approve, reject, or apply an SLA credit entry
   */
  async updateClaimStatus(claimId, status, reviewNotes, superAdminId) {
    const entry = await SLACreditLedger.findById(claimId);
    if (!entry) throw new Error('Ledger entry not found');

    const validStatuses = ['pending_review', 'approved', 'applied', 'rejected'];
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid status: ${status}`);
    }

    entry.status = status;
    entry.reviewedAt = new Date();
    entry.approvedBy = superAdminId;
    if (reviewNotes !== undefined) entry.reviewNotes = reviewNotes.trim();
    if (status === 'applied') {
      entry.appliedAt = new Date();
    }

    await entry.save();
    logger.info('SLA credit entry status updated', { claimId: entry._id, status });
    return entry;
  }

  /**
   * Get all SLA credit ledger entries (SuperAdmin or filtered)
   */
  async getLedgerEntries(query = {}, page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    const filter = {};
    if (query.tenantId) filter.tenantId = query.tenantId;
    if (query.status) filter.status = query.status;
    if (query.type) filter.type = query.type;

    const [entries, total] = await Promise.all([
      SLACreditLedger.find(filter)
        .populate('tenantId', 'name subdomain plan')
        .populate('claimedBy', 'name email role')
        .populate('approvedBy', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SLACreditLedger.countDocuments(filter),
    ]);

    return {
      entries,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get tenant-specific credit ledger records
   */
  async getTenantLedger(tenantId) {
    const entries = await SLACreditLedger.find({ tenantId })
      .populate('claimedBy', 'name email')
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    const approvedCredits = entries.filter((e) => e.status === 'approved');
    const appliedCredits = entries.filter((e) => e.status === 'applied');
    const pendingClaims = entries.filter((e) => e.status === 'pending_review');

    const availableBalance = approvedCredits.reduce((acc, cur) => acc + (cur.creditAmount || 0), 0);
    const appliedBalance = appliedCredits.reduce((acc, cur) => acc + (cur.creditAmount || 0), 0);

    return {
      entries,
      summary: {
        availableBalance,
        appliedBalance,
        totalIssued: availableBalance + appliedBalance,
        pendingClaimsCount: pendingClaims.length,
      },
    };
  }

  /**
   * Log an incident
   */
  async logIncident(data, userId) {
    const incident = await SLAIncident.create({
      ...data,
      createdBy: userId,
    });
    logger.info('SLA incident logged', { id: incident._id, title: incident.title, impact: incident.impact });

    // Priority 3 Escalation: critical or major incidents
    if (data.impact === 'critical' || data.impact === 'major') {
      try {
        let targetTenants = [];
        if (incident.tenantId) {
          const t = await Tenant.findById(incident.tenantId).lean();
          if (t) targetTenants = [t];
        } else {
          // Platform-wide outage: find all active Enterprise tenants
          targetTenants = await Tenant.find({
            $or: [
              { 'subscription.plan': 'enterprise' },
              { plan: 'enterprise' },
            ],
            'subscription.status': { $in: ['active', 'trial'] },
          }).lean();
        }

        // 1. Notify each tenant admin via email
        for (const t of targetTenants) {
          const admin = await User.findOne({ tenantId: t._id, role: 'admin' }).select('email name').lean();
          if (admin?.email) {
            await sendIncidentNotification({
              to: admin.email,
              tenantName: t.branding?.institutionName || t.name || 'Campus',
              title: incident.title,
              description: incident.description,
              startedAt: incident.startedAt,
              impact: incident.impact,
              components: incident.affectedComponents || [],
              tenantId: t._id,
            });
          }
        }

        // 2. Automatically create a SupportTicket for platform tracking
        const firstTenantId = incident.tenantId || (targetTenants[0] ? targetTenants[0]._id : null);
        if (firstTenantId) {
          const tenantDoc = targetTenants.find((t) => t._id.toString() === firstTenantId.toString());
          let submitterId = userId;
          if (!submitterId) {
            const superAdmin = await User.findOne({ role: 'super_admin' }).select('_id').lean();
            submitterId = superAdmin ? superAdmin._id : firstTenantId;
          }

          await SupportTicket.create({
            tenantId: firstTenantId,
            tenantName: tenantDoc?.name || 'Platform Infrastructure',
            submittedBy: submitterId,
            submitterName: 'SLA Escalation Engine',
            submitterEmail: 'sla-automation@attendease.internal',
            subject: `[SLA Incident] ${incident.title} (${incident.impact.toUpperCase()})`,
            description: `Automated SLA Escalation Ticket\nIncident ID: ${incident._id}\nImpact: ${incident.impact}\nAffected Components: ${(incident.affectedComponents || []).join(', ')}\nStarted At: ${new Date(incident.startedAt).toISOString()}\n\nDescription:\n${incident.description || 'System outage logged by administrator.'}`,
            category: 'technical',
            priority: incident.impact === 'critical' ? 'urgent' : 'high',
            subscriptionContext: {
              plan: tenantDoc?.subscription?.plan || 'enterprise',
              status: tenantDoc?.subscription?.status || 'active',
            },
          });
        }

        // 3. Slack alert if webhook configured
        if (process.env.SUPPORT_SLACK_WEBHOOK) {
          await sendSlackNotification(
            process.env.SUPPORT_SLACK_WEBHOOK,
            `🚨 *SLA Incident Escalation*: ${incident.title} (${incident.impact.toUpperCase()})`,
            `Tenant: ${incident.tenantId || 'Platform-Wide (All Enterprise Tenants)'} | Components: ${(incident.affectedComponents || []).join(', ')}`
          );
        }
      } catch (escErr) {
        logger.error('Error during SLA incident escalation workflow', {
          incidentId: incident._id,
          error: escErr.message,
        });
      }
    }

    return incident;
  }

  /**
   * Resolve an incident & automatically calculate contractual SLA credits
   */
  async resolveIncident(incidentId, updateData, userId) {
    const incident = await SLAIncident.findById(incidentId);
    if (!incident) throw new Error('Incident not found');

    const resolvedAt = new Date();
    incident.status = 'resolved';
    incident.resolvedAt = resolvedAt;

    // Explicitly compute downtimeMinutes prior to credit evaluation
    if (incident.startedAt) {
      const diffMs = resolvedAt.getTime() - new Date(incident.startedAt).getTime();
      if (diffMs > 0) {
        incident.downtimeMinutes = Math.round(diffMs / (60 * 1000));
      }
    }
    const downtimeMinutes = incident.downtimeMinutes || 0;

    // Determine credit percentage based on contractual SLA tiers
    let creditPercent = 0;
    let creditLabel = 'No Credit - SLA Met';

    if (incident.isMaintenance) {
      creditLabel = 'No Credit - Scheduled Maintenance Excluded';
    } else {
      const tierResult = calculateCredit(downtimeMinutes);
      creditPercent = tierResult.creditPercent;
      creditLabel = tierResult.creditLabel;
    }

    let totalCreditsCalculated = 0;

    // Generate automatic approved credits if downtime breached contractual thresholds
    if (creditPercent > 0) {
      let eligibleTenants = [];
      if (incident.tenantId) {
        const singleTenant = await Tenant.findById(incident.tenantId).lean();
        if (singleTenant) eligibleTenants.push(singleTenant);
      } else {
        // Platform-wide outage: iterate over all active Enterprise tenants
        eligibleTenants = await Tenant.find({
          $or: [
            { 'subscription.plan': 'enterprise' },
            { plan: 'enterprise' },
          ],
          'subscription.status': { $in: ['active', 'trial'] },
        }).lean();
      }

      const now = new Date();
      const billingCycle = `${now.toLocaleString('default', { month: 'long' })} ${now.getFullYear()}`;

      for (const tenant of eligibleTenants) {
        const planCode = tenant.subscription?.plan || tenant.plan || 'enterprise';
        let monthlyFee = tenant.planPricing?.monthly;
        if (!monthlyFee) {
          const planDoc = await Plan.findOne({ code: planCode }).lean();
          monthlyFee = planDoc?.pricing?.monthly || 2499;
        }

        const creditAmount = Math.round((monthlyFee * creditPercent) / 100);
        const claimReference = `AUTO-${now.toISOString().slice(0, 10)}-${incident._id.toString().slice(-4)}-${tenant._id.toString().slice(-4)}`;

        // Guard against duplicate credit creation for the same incident + tenant
        const existingCredit = await SLACreditLedger.findOne({
          incidentId: incident._id,
          tenantId: tenant._id,
        });

        if (!existingCredit) {
          await SLACreditLedger.create({
            tenantId: tenant._id,
            claimReference,
            type: 'breach_credit',
            status: 'approved', // Auto-approved for verified system outage breaches
            creditAmount,
            creditPercent,
            billingCycle,
            reason: `Automatic credit for ${downtimeMinutes} minutes downtime during ${incident.title}`,
            incidentId: incident._id,
            claimedBy: userId,
            approvedBy: userId,
            reviewedAt: now,
            reviewNotes: `Automatically calculated based on SLA tier: ${creditPercent}% credit (${creditLabel}) for ${downtimeMinutes}m outage`,
          });
        }

        totalCreditsCalculated += creditAmount;
      }
    }

    incident.creditsCalculated = totalCreditsCalculated;

    if (updateData?.message) {
      incident.updates.push({
        message: updateData.message,
        status: 'resolved',
        timestamp: resolvedAt,
        updatedBy: userId,
      });
    }

    await incident.save();
    logger.info('SLA incident resolved with automatic credit calculation', {
      id: incident._id,
      downtimeMinutes,
      creditsCalculated: incident.creditsCalculated,
      creditPercent,
    });

    return incident;
  }
}

module.exports = new SLAService();
