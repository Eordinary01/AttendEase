/**
 * Upload Routes
 * Provides endpoints for obtaining signed upload parameters and direct fallback upload processing.
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const { authenticateToken } = require('../middleware/auth');
const uploadService = require('../services/uploadService');
const { getAllPresets, getPreset } = require('../utils/transformPresets');
const logger = require('../utils/logger');

const router = express.Router();

// Memory storage for direct uploads so we can pipe directly into Cloudinary or disk fallback
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB maximum
  },
  fileFilter: (req, file, cb) => {
    const allowedMime = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
      'text/csv',
      'application/vnd.ms-excel',
    ];
    if (allowedMime.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}. Allowed: JPEG, PNG, WEBP, PDF, CSV`), false);
    }
  },
});

/**
 * GET /api/upload/presets
 * List all available transformation presets
 */
router.get('/presets', (req, res) => {
  return res.json({
    success: true,
    data: getAllPresets(),
  });
});

/**
 * POST /api/upload/sign
 * Generate signed upload parameters for direct client-to-cloud upload
 */
router.post('/sign', authenticateToken, (req, res) => {
  try {
    const { folder = 'general', preset = null, resourceType = 'image' } = req.body;
    const tenantId = req.user?.tenantId || 'global';
    const userId = req.user?._id || req.user?.id;

    if (preset && !getPreset(preset)) {
      return res.status(400).json({
        success: false,
        message: `Invalid preset '${preset}'. Available: avatar, receipt, thumbnail, banner`,
      });
    }

    const signedData = uploadService.generateSignedUploadParams({
      tenantId,
      userId,
      folder,
      preset,
      resourceType,
    });

    return res.json({
      success: true,
      data: signedData,
    });
  } catch (error) {
    logger.error('Error generating signed upload params', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to generate signed upload credentials',
    });
  }
});

/**
 * POST /api/upload/direct
 * Direct upload endpoint (fallback for dev environments or signed tokens)
 */
router.post(
  '/direct',
  authenticateToken,
  (req, res, next) => {
    memoryUpload.single('file')(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ success: false, message: 'File exceeds 10MB limit' });
        }
        return res.status(400).json({ success: false, message: err.message });
      } else if (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
      next();
    });
  },
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No file uploaded under key "file"',
        });
      }

      // Check for upload token if provided, else fall back to request context
      let tenantId = req.user?.tenantId || 'global';
      let folder = req.body.folder || 'general';
      let preset = req.body.preset || null;

      if (req.body.token) {
        const payload = uploadService.verifyLocalToken(req.body.token);
        if (!payload) {
          return res.status(403).json({
            success: false,
            message: 'Invalid or expired upload token',
          });
        }
        tenantId = payload.tenantId || tenantId;
        folder = payload.folder || folder;
        preset = payload.preset || preset;
      }

      const result = await uploadService.handleDirectUpload(req.file.buffer, {
        tenantId,
        folder,
        preset,
        originalName: req.file.originalname,
      });

      return res.status(201).json({
        success: true,
        message: 'File uploaded successfully',
        data: result,
      });
    } catch (error) {
      logger.error('Direct upload handling error', { error: error.message });
      return res.status(500).json({
        success: false,
        message: `Upload failed: ${error.message}`,
      });
    }
  }
);

module.exports = router;
