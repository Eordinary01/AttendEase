/**
 * Upload Service
 * Generates pre-signed upload parameters for client-side direct uploads (Cloudinary)
 * and provides HMAC tokenized local storage fallback for dev/testing environments.
 */

const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { cloudinary, isCloudinaryConfigured, uploadToCloudinary } = require('../utils/cloudinary');
const { getPreset, toCloudinaryTransformation } = require('../utils/transformPresets');
const logger = require('../utils/logger');

const UPLOAD_SECRET = process.env.JWT_SECRET || 'attendease_upload_secret_key';

/**
 * Generate HMAC token for local upload verification
 */
const generateLocalToken = (payload) => {
  const data = JSON.stringify(payload);
  const hmac = crypto.createHmac('sha256', UPLOAD_SECRET).update(data).digest('hex');
  return Buffer.from(JSON.stringify({ data, hmac })).toString('base64');
};

/**
 * Verify HMAC token for local upload
 */
const verifyLocalToken = (token) => {
  try {
    if (!token) return null;
    const raw = Buffer.from(token, 'base64').toString('utf8');
    const { data, hmac } = JSON.parse(raw);
    const expectedHmac = crypto.createHmac('sha256', UPLOAD_SECRET).update(data).digest('hex');
    if (hmac !== expectedHmac) return null;

    const payload = JSON.parse(data);
    if (payload.exp && Date.now() > payload.exp) {
      return null; // Expired
    }
    return payload;
  } catch (err) {
    return null;
  }
};

/**
 * Generate signed upload parameters for direct client uploads
 *
 * @param {Object} options
 * @param {string} options.tenantId
 * @param {string} [options.folder='general']
 * @param {string} [options.preset] - E.g. 'avatar', 'receipt', 'thumbnail', 'banner'
 * @param {string} [options.resourceType='image'] - 'image' | 'raw' | 'auto'
 * @param {string} [options.userId]
 * @returns {Object} Signed upload parameters and destination URL
 */
const generateSignedUploadParams = (options = {}) => {
  const {
    tenantId = 'global',
    folder = 'general',
    preset = null,
    resourceType = 'image',
    userId = null,
  } = options;

  const safeTenant = String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeFolder = String(folder).replace(/[^a-zA-Z0-9_-]/g, '_');
  const targetFolder = `attendease/${safeTenant}/${safeFolder}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const presetConfig = getPreset(preset);

  // 1. Cloudinary Signed Mode
  if (isCloudinaryConfigured() && cloudinary) {
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

    const paramsToSign = {
      folder: targetFolder,
      public_id: publicId,
      timestamp,
    };

    if (presetConfig) {
      // Stringify transformation for signature consistency
      const transforms = toCloudinaryTransformation(presetConfig);
      if (transforms.length > 0) {
        const t = transforms[0];
        const parts = [];
        if (t.crop) parts.push(`c_${t.crop}`);
        if (t.width) parts.push(`w_${t.width}`);
        if (t.height) parts.push(`h_${t.height}`);
        if (t.gravity) parts.push(`g_${t.gravity}`);
        if (t.quality) parts.push(`q_${t.quality}`);
        paramsToSign.transformation = parts.join(',');
      }
    }

    let signature;
    if (typeof cloudinary.utils?.api_sign_request === 'function' && apiSecret) {
      signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);
    } else {
      // Fallback manual SHA-1 signature per Cloudinary spec
      const sortedKeys = Object.keys(paramsToSign).sort();
      const toSign = sortedKeys.map((k) => `${k}=${paramsToSign[k]}`).join('&') + apiSecret;
      signature = crypto.createHash('sha1').update(toSign).digest('hex');
    }

    return {
      uploadType: 'cloudinary',
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
      params: {
        ...paramsToSign,
        api_key: apiKey,
        signature,
      },
      publicId,
      folder: targetFolder,
      preset: presetConfig ? preset : null,
      expiresAt: new Date((timestamp + 3600) * 1000).toISOString(),
    };
  }

  // 2. Local Dev Fallback Token Mode
  const tokenPayload = {
    tenantId: safeTenant,
    folder: safeFolder,
    preset: presetConfig ? preset : null,
    resourceType,
    userId,
    publicId,
    exp: Date.now() + 15 * 60 * 1000, // 15 mins validity
  };

  const uploadToken = generateLocalToken(tokenPayload);

  return {
    uploadType: 'local',
    uploadUrl: '/api/upload/direct',
    token: uploadToken,
    publicId,
    folder: targetFolder,
    preset: presetConfig ? preset : null,
    maxBytes: 10 * 1024 * 1024, // 10MB
    expiresAt: new Date(tokenPayload.exp).toISOString(),
  };
};

/**
 * Handle direct file upload (delegates to Cloudinary or local disk with preset transforms)
 */
const handleDirectUpload = async (fileBuffer, options = {}) => {
  const {
    tenantId = 'global',
    folder = 'general',
    preset = null,
    originalName = 'upload.png',
  } = options;

  const presetConfig = getPreset(preset);
  const targetFolder = `attendease/${tenantId}/${folder}`;

  return await uploadToCloudinary(fileBuffer, {
    folder: targetFolder,
    transformation: presetConfig ? toCloudinaryTransformation(presetConfig) : undefined,
    originalName,
  });
};

module.exports = {
  generateSignedUploadParams,
  generateLocalToken,
  verifyLocalToken,
  handleDirectUpload,
};
