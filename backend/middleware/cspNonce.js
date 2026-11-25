/**
 * AttendEase Dynamic Content-Security-Policy (CSP) Nonce Middleware
 * Generates unique cryptographic nonces per request for inline script security.
 */

const crypto = require('crypto');

function cspNonceMiddleware(req, res, next) {
  // Generate 128-bit cryptographically secure random nonce
  const nonce = crypto.randomBytes(16).toString('base64');
  res.locals.cspNonce = nonce;
  res.setHeader('X-CSP-Nonce', nonce);

  // Apply strict CSP header with per-request nonce
  const cspDirectives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net 'unsafe-eval'`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://res.cloudinary.com https://*.cloudinary.com",
    "connect-src 'self' ws: wss: http://localhost:* https://*.cloudinary.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ];

  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
  next();
}

module.exports = {
  cspNonceMiddleware
};
