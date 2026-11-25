/**
 * Plan Limits Enforcement Middleware
 * Protects tenant plan quotas (e.g. Free Tier limit: 50 students, 5 teachers)
 * by verifying current seat usage before creating or importing new users.
 */

const User = require('../models/User');
const Tenant = require('../models/Tenant');
const logger = require('../utils/logger');

/**
 * Middleware factory to enforce maximum allowed users by role
 * @param {string} targetRole - 'student' | 'teacher'
 */
const enforcePlanUserLimits = (targetRole) => {
  return async (req, res, next) => {
    try {
      if (req.user?.role === 'super_admin') {
        return next(); // Super admin bypass
      }

      const tenantId = req.user?.tenantId || req.tenantId;
      if (!tenantId) {
        return next();
      }

      const { getCachedTenant, warmTenant } = require('../services/cacheWarmingService');
      let tenant = await getCachedTenant(tenantId);
      if (!tenant) {
        const warmed = await warmTenant(tenantId);
        tenant = warmed?.tenant || await Tenant.findById(tenantId).select('limits subscription').lean();
      }
      if (!tenant) {
        return next();
      }

      let maxLimit = null;
      if (targetRole === 'student') {
        maxLimit = tenant.limits?.maxStudents || 50;
      } else if (targetRole === 'teacher') {
        maxLimit = tenant.limits?.maxTeachers || 5;
      }

      if (maxLimit === null || maxLimit <= 0) {
        return next();
      }

      const currentCount = await User.countDocuments({
        tenantId,
        role: targetRole,
        isActive: true,
        isDeleted: false,
      });

      if (currentCount >= maxLimit) {
        logger.warn(`Tenant reached ${targetRole} plan quota`, {
          tenantId,
          role: targetRole,
          currentCount,
          maxLimit,
        });

        return res.status(403).json({
          success: false,
          code: 'PLAN_LIMIT_EXCEEDED',
          message: `Your subscription tier permits up to ${maxLimit} ${targetRole}s. Current active: ${currentCount}. Please upgrade your plan to onboard more users.`,
          data: {
            role: targetRole,
            limit: maxLimit,
            currentCount,
            plan: tenant.subscription?.plan || 'free',
          },
        });
      }

      next();
    } catch (err) {
      logger.error('Error in enforcePlanUserLimits middleware', { error: err.message });
      next(); // Fail open rather than completely breaking valid requests
    }
  };
};

module.exports = {
  enforcePlanUserLimits,
};
