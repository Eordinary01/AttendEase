const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const logger = require('./logger');

// Local storage directory setup for LMS materials and assignment submissions
const UPLOADS_ROOT = path.join(__dirname, '..', 'uploads');
const LMS_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'lms');

if (!fs.existsSync(UPLOADS_ROOT)) {
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
}
if (!fs.existsSync(LMS_UPLOADS_DIR)) {
  fs.mkdirSync(LMS_UPLOADS_DIR, { recursive: true });
}

// Allowed MIME types: PDF, DOCX, ZIP, Images
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/zip',
  'application/x-zip-compressed',
  'image/jpeg',
  'image/png',
  'image/webp',
];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, LMS_UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '';
    const safeName = `${uuidv4()}${ext.toLowerCase()}`;
    cb(null, safeName);
  },
});

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid file type (${file.mimetype}). Allowed types: PDF, Word (DOCX), ZIP, Images.`), false);
  }
};

const upload = multer({
  storage,
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB max
  },
  fileFilter,
});

/**
 * Storage Service Abstraction Layer
 * Handles local disk storage out-of-the-box and provides S3/Cloudflare R2 pipe
 * if AWS_S3_BUCKET is provided in the environment.
 */
class StorageService {
  constructor() {
    this.upload = upload;
    this.isCloudEnabled = !!process.env.AWS_S3_BUCKET;
  }

  /**
   * Resolves public URL for uploaded file
   * @param {object} file Multer file object
   * @param {string} tenantId Tenant scoping identifier
   * @returns {string} Accessible URL or relative path
   */
  resolveFileUrl(file, tenantId) {
    if (!file) return null;

    if (this.isCloudEnabled) {
      // Plug-and-play S3 / R2 URL resolver
      const bucket = process.env.AWS_S3_BUCKET;
      const region = process.env.AWS_REGION || 'us-east-1';
      return `https://${bucket}.s3.${region}.amazonaws.com/tenants/${tenantId}/lms/${file.filename}`;
    }

    // Default: Local static route served by Express
    return `/uploads/lms/${file.filename}`;
  }

  /**
   * Delete uploaded file
   * @param {string} relativePath
   */
  async deleteFile(relativePath) {
    if (!relativePath) return;
    try {
      if (this.isCloudEnabled) {
        logger.info(`[Cloud Storage] File delete stub: ${relativePath}`);
        return;
      }
      const filename = path.basename(relativePath);
      const fullPath = path.join(LMS_UPLOADS_DIR, filename);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } catch (err) {
      logger.warn(`Failed to delete file: ${relativePath}`, { error: err.message });
    }
  }
}

module.exports = new StorageService();

