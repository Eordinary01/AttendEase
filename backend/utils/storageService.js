const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const logger = require('./logger');
const {
  isCloudinaryConfigured,
  uploadToCloudinary,
  deleteFromCloudinary,
} = require('./cloudinary');

// Local storage directory setup for local development fallback
const UPLOADS_ROOT = path.join(__dirname, '..', 'uploads');
const LMS_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'lms');

const ensureLocalUploadsDir = () => {
  if (!fs.existsSync(LMS_UPLOADS_DIR)) {
    fs.mkdirSync(LMS_UPLOADS_DIR, { recursive: true });
  }
};

// Allowed MIME types: PDF, Word (DOC/DOCX), ZIP, Images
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

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.zip',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
]);

// Use memoryStorage when Cloudinary is configured or in serverless production
// so we never touch the read-only deployment filesystem.
const useMemoryStorage = isCloudinaryConfigured() || process.env.NODE_ENV === 'production';

const storage = useMemoryStorage
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (req, file, cb) => {
        ensureLocalUploadsDir();
        cb(null, LMS_UPLOADS_DIR);
      },
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname) || '';
        const safeName = `${uuidv4()}${ext.toLowerCase()}`;
        cb(null, safeName);
      },
    });

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ALLOWED_MIME_TYPES.includes(file.mimetype) && (!ext || ALLOWED_EXTENSIONS.has(ext))) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid file type (${file.mimetype}). Allowed types: PDF, Word (DOCX), ZIP, Images.`), false);
  }
};

const upload = multer({
  storage,
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB max (Vercel serverless routes cap at 4.5 MB)
  },
  fileFilter,
});

const extractCloudinaryInfo = (url) => {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/\/(image|raw|video)\/upload\/(?:v\d+\/)?(.+)$/);
  if (!match) return null;
  const resourceType = match[1];
  const withExt = decodeURIComponent(match[2].split('?')[0]);
  const withoutExt = withExt.replace(/\.[^/.]+$/, '');
  return { resourceType, withExt, withoutExt };
};

/**
 * Storage Service Abstraction Layer
 * Streams LMS files to Cloudinary in production/when configured,
 * and falls back to local disk in development.
 */
class StorageService {
  constructor() {
    this.upload = upload;
    this.isCloudEnabled = isCloudinaryConfigured() || !!process.env.AWS_S3_BUCKET;
  }

  /**
   * Persist an uploaded multer file to Cloudinary (or local disk fallback)
   * @param {object} file Multer file object
   * @param {string} tenantId Tenant scoping identifier
   * @returns {Promise<string|null>} Accessible URL or relative path
   */
  async storeFile(file, tenantId) {
    if (!file) return null;

    // Already persisted to local disk by multer.diskStorage
    if (file.filename && !file.buffer) {
      return `/uploads/lms/${file.filename}`;
    }

    if (Buffer.isBuffer(file.buffer)) {
      if (isCloudinaryConfigured()) {
        const safeTenant = String(tenantId || 'global').replace(/[^a-zA-Z0-9_-]/g, '_');
        const ext = path.extname(file.originalname || '').toLowerCase();
        const isRaw = ext === '.doc' || ext === '.docx' || ext === '.zip';
        const result = await uploadToCloudinary(file.buffer, {
          folder: `attendease/tenants/${safeTenant}/lms`,
          publicId: `${uuidv4()}${isRaw ? ext : ''}`,
          resourceType: isRaw ? 'raw' : 'auto',
          originalName: file.originalname,
        });
        return result.url;
      }

      if (process.env.NODE_ENV === 'production') {
        throw new Error('Cloud storage (Cloudinary) is not configured for production LMS uploads.');
      }

      ensureLocalUploadsDir();
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeName = `${uuidv4()}${ext}`;
      fs.writeFileSync(path.join(LMS_UPLOADS_DIR, safeName), file.buffer);
      return `/uploads/lms/${safeName}`;
    }

    return this.resolveFileUrl(file, tenantId);
  }

  /**
   * Synchronous URL resolver kept for backward compatibility
   * @param {object} file Multer file object
   * @param {string} tenantId Tenant scoping identifier
   * @returns {string|null}
   */
  resolveFileUrl(file, tenantId) {
    if (!file) return null;
    if (file.path && /^https?:\/\//i.test(file.path)) {
      return file.path;
    }
    if (process.env.AWS_S3_BUCKET) {
      const bucket = process.env.AWS_S3_BUCKET;
      const region = process.env.AWS_REGION || 'us-east-1';
      return `https://${bucket}.s3.${region}.amazonaws.com/tenants/${tenantId}/lms/${file.filename}`;
    }
    return `/uploads/lms/${file.filename}`;
  }

  /**
   * Delete uploaded file from Cloudinary or local disk
   * @param {string} fileUrl
   */
  async deleteFile(fileUrl) {
    if (!fileUrl) return;
    try {
      const cloudInfo = extractCloudinaryInfo(fileUrl);
      if (cloudInfo && isCloudinaryConfigured()) {
        const targetId = cloudInfo.resourceType === 'raw' ? cloudInfo.withExt : cloudInfo.withoutExt;
        await deleteFromCloudinary(targetId, cloudInfo.resourceType);
        return;
      }

      if (fileUrl.startsWith('/uploads/lms/')) {
        const filename = path.basename(fileUrl);
        const fullPath = path.join(LMS_UPLOADS_DIR, filename);
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      }
    } catch (err) {
      logger.error('Failed to delete LMS file:', { error: err.message, fileUrl });
    }
  }
}

module.exports = new StorageService();
