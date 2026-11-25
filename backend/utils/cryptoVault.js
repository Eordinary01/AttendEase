const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // Standard for AES-GCM

function getMasterKey(customKey) {
  const secret = customKey || process.env.IDENTITY_ENCRYPTION_KEY || process.env.JWT_SECRET || 'attendease_fallback_vault_key_2026';
  // Derive fixed 32-byte key using SHA-256
  return crypto.createHash('sha256').update(String(secret)).digest();
}

/**
 * Encrypts an object or string using AES-256-GCM.
 * Output format: "ivHex:tagHex:encryptedHex"
 */
function encryptCredentials(data, keyOverride = null) {
  if (data === null || data === undefined) return null;
  const key = getMasterKey(keyOverride);
  const iv = crypto.randomBytes(IV_LENGTH);

  const plaintext = typeof data === 'object' ? JSON.stringify(data) : String(data);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/**
 * Decrypts ciphertext encrypted with AES-256-GCM.
 */
function decryptCredentials(ciphertext, keyOverride = null) {
  if (!ciphertext || typeof ciphertext !== 'string') return null;

  const parts = ciphertext.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted credential payload format');
  }

  const [ivHex, tagHex, encryptedHex] = parts;
  const key = getMasterKey(keyOverride);
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(tagHex, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  try {
    return JSON.parse(decrypted);
  } catch {
    return decrypted;
  }
}

module.exports = {
  encryptCredentials,
  decryptCredentials,
};

