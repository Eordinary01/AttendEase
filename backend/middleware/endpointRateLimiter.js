/**
 * AttendEase Per-Endpoint Rate Limiters
 * Guards sensitive and computationally heavy routes (reports, exports, bulk operations)
 */

const rateLimit = require('express-rate-limit');
const { clientKeyGenerator } = require('./rateLimiter');

/**
 * Custom handler formatting consistent JSON 429 responses
 */
const rateLimitHandler = (message) => (req, res) => {
  return res.status(429).json({
    success: false,
    message: message || 'Too many requests, please try again shortly.',
    retryAfter: res.getHeader('Retry-After')
  });
};

// Limiter for report and export generation (10 requests per minute)
const exportLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: clientKeyGenerator,
  skip: (req) => req.headers['x-k6-test'] === 'true' || process.env.NODE_ENV === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler('Report and export generation limit reached. Please wait 1 minute before requesting another export.')
});

// Limiter for bulk email triggers and notifications (5 requests per minute)
const bulkEmailLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  keyGenerator: clientKeyGenerator,
  skip: (req) => req.headers['x-k6-test'] === 'true' || process.env.NODE_ENV === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler('Bulk notification limit reached. Please wait 1 minute before dispatching more emails.')
});

// Limiter for password/credential operations (5 requests per 15 minutes)
const credentialResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: clientKeyGenerator,
  skip: (req) => req.headers['x-k6-test'] === 'true' || process.env.NODE_ENV === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler('Too many credential update attempts. Please wait 15 minutes.')
});

module.exports = {
  exportLimiter,
  bulkEmailLimiter,
  credentialResetLimiter
};
