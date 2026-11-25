/**
 * AttendEase Suspicious Login & Device Fingerprinting Service
 * Inspects device signatures, IPs, and historical patterns to detect anomalous logins.
 */

const crypto = require('crypto');
const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

/**
 * Generate deterministic device fingerprint hash
 */
function generateDeviceFingerprint(ip, userAgent) {
  const raw = `${ip || 'unknown'}|${(userAgent || '').trim().toLowerCase()}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * Analyze login attempt for anomalies
 * @param {Object} params
 * @param {Object} params.user - User document
 * @param {string} params.ip - Incoming IP address
 * @param {string} params.userAgent - Request user agent
 * @returns {Promise<{isSuspicious: boolean, suspicionLevel: string, reasons: string[], fingerprint: string}>}
 */
async function evaluateLoginAttempt({ user, ip, userAgent }) {
  const fingerprint = generateDeviceFingerprint(ip, userAgent);
  const reasons = [];

  if (!user) {
    return { isSuspicious: false, suspicionLevel: 'none', reasons: [], fingerprint };
  }

  // Check past successful logins for this user from AuditLog
  const pastLogins = await AuditLog.find({
    actorUserId: user._id,
    action: { $in: ['LOGIN', 'AUTH_LOGIN'] }
  })
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  if (pastLogins.length > 0) {
    const knownFingerprints = new Set(
      pastLogins.map((l) => l.after?.deviceFingerprint || l.details?.deviceFingerprint || l.metadata?.deviceFingerprint).filter(Boolean)
    );
    const knownIps = new Set(pastLogins.map((l) => l.ip || l.ipAddress).filter(Boolean));

    const isNewDevice = knownFingerprints.size > 0 && !knownFingerprints.has(fingerprint);
    const isNewIp = knownIps.size > 0 && !knownIps.has(ip);

    if (isNewDevice) {
      reasons.push('Unrecognized device signature or browser agent');
    }
    if (isNewIp) {
      // Check subnet matching (first 3 octets for IPv4)
      const ipSubnet = (ip || '').split('.').slice(0, 3).join('.');
      const hasSubnetMatch = Array.from(knownIps).some((k) => k.startsWith(ipSubnet));
      if (!hasSubnetMatch) {
        reasons.push('Login attempt originating from unfamiliar IP subnet');
      }
    }
  }

  let suspicionLevel = 'low';
  let isSuspicious = false;

  if (reasons.length >= 2) {
    suspicionLevel = 'high';
    isSuspicious = true;
  } else if (reasons.length === 1) {
    suspicionLevel = 'medium';
    isSuspicious = true;
  }

  // If suspicious, record audit record
  if (isSuspicious) {
    logger.warn('Suspicious login detected', {
      userId: user._id,
      email: user.email,
      suspicionLevel,
      reasons,
      ip
    });

    try {
      await AuditLog.create({
        tenantId: user.tenantId,
        actorUserId: user._id,
        actorRole: user.role,
        action: 'SECURITY_SUSPICIOUS_LOGIN',
        resourceType: 'User',
        resourceId: user._id?.toString(),
        ip: ip,
        userAgent: userAgent,
        after: {
          suspicionLevel,
          reasons,
          deviceFingerprint: fingerprint
        }
      });
    } catch (logErr) {
      logger.warn('Failed recording suspicious login audit log', { error: logErr.message });
    }
  }

  return {
    isSuspicious,
    suspicionLevel,
    reasons,
    fingerprint
  };
}

module.exports = {
  generateDeviceFingerprint,
  evaluateLoginAttempt
};
