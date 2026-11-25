const logger = require('../utils/logger');

/**
 * Reseller Authentication Middleware
 * Enforces RBAC permissions for White-Label Resellers and SuperAdmins
 */
const resellerAuth = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }

  const role = req.user.role;

  if (role === 'reseller' || role === 'super_admin') {
    req.resellerId = req.user._id;
    return next();
  }

  logger.warn('Unauthorized access attempt to reseller route', {
    userId: req.user._id,
    role: req.user.role,
  });

  return res.status(403).json({
    success: false,
    message: 'Access denied: Reseller or SuperAdmin authorization required.',
  });
};

module.exports = { resellerAuth };
