const SLACreditLedger = require('../models/SLACreditLedger');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const logger = require('../utils/logger');
const { sendCreditNotification } = require('../utils/slaNotifications');

/**
 * Monthly SLA Credit Application Service
 * Applies approved breach credits to tenant invoices for the active billing cycle.
 */
async function applyMonthlyCredits(options = {}) {
  const now = new Date();
  const currentMonthYear = `${now.toLocaleString('default', { month: 'long' })} ${now.getFullYear()}`;
  const targetCycle = options.billingCycle || currentMonthYear;

  logger.info('[SLA Credit Applier] Commencing monthly credit application sweep', {
    targetCycle,
    timestamp: now.toISOString(),
  });

  // Query approved, unapplied credits.
  // Match either exact cycle string or allow all unapplied approved credits if specified
  const query = {
    status: 'approved',
    appliedAt: null,
  };

  if (options.billingCycle) {
    query.billingCycle = options.billingCycle;
  }

  const credits = await SLACreditLedger.find(query).populate('tenantId', 'name subdomain subscription');

  if (!credits || credits.length === 0) {
    logger.info('[SLA Credit Applier] No pending approved credits found for application', { targetCycle });
    return { applied: 0, totalCredit: 0, affectedTenants: 0, billingCycle: targetCycle };
  }

  // Group credits by tenantId
  const creditsByTenant = {};
  for (const credit of credits) {
    if (!credit.tenantId) continue;
    const tid = credit.tenantId._id ? credit.tenantId._id.toString() : credit.tenantId.toString();
    if (!creditsByTenant[tid]) {
      creditsByTenant[tid] = {
        tenantDoc: credit.tenantId,
        entries: [],
      };
    }
    creditsByTenant[tid].entries.push(credit);
  }

  let totalAppliedCount = 0;
  let totalCreditSum = 0;
  const appliedAt = new Date();

  for (const [tenantId, group] of Object.entries(creditsByTenant)) {
    const entryIds = group.entries.map((e) => e._id);
    const tenantCreditTotal = group.entries.reduce((sum, e) => sum + (Number(e.creditAmount) || 0), 0);

    // Transition ledger entries to 'applied'
    await SLACreditLedger.updateMany(
      { _id: { $in: entryIds } },
      {
        $set: {
          status: 'applied',
          appliedAt,
        },
      }
    );

    totalAppliedCount += entryIds.length;
    totalCreditSum += tenantCreditTotal;

    logger.info(`[SLA Credit Applier] Applied ₹${tenantCreditTotal} across ${entryIds.length} credit(s) to tenant ${tenantId}`, {
      billingCycle: targetCycle,
    });

    // Notify tenant administrator
    try {
      let tenantName = 'Institution';
      if (group.tenantDoc && group.tenantDoc.name) {
        tenantName = group.tenantDoc.name;
      } else {
        const t = await Tenant.findById(tenantId).select('name').lean();
        if (t?.name) tenantName = t.name;
      }

      const adminUser = await User.findOne({ tenantId, role: 'admin' }).select('email name').lean();
      if (adminUser?.email) {
        await sendCreditNotification({
          to: adminUser.email,
          tenantName,
          creditAmount: tenantCreditTotal,
          billingCycle: targetCycle,
          tenantId,
        });
      }
    } catch (notifErr) {
      logger.warn('[SLA Credit Applier] Failed to send notification email to tenant admin', {
        tenantId,
        error: notifErr.message,
      });
    }
  }

  logger.info('[SLA Credit Applier] Monthly credit application sweep complete', {
    totalCreditsApplied: totalAppliedCount,
    totalCreditAmount: totalCreditSum,
    tenantsCount: Object.keys(creditsByTenant).length,
  });

  return {
    applied: totalAppliedCount,
    totalCredit: totalCreditSum,
    affectedTenants: Object.keys(creditsByTenant).length,
    billingCycle: targetCycle,
  };
}

module.exports = {
  applyMonthlyCredits,
};
