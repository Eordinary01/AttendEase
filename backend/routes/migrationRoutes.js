const express = require('express');
const router = express.Router();
const multer = require('multer');
const migrationService = require('../services/migrationService');
const { TARGET_FIELDS, PRESETS } = require('../utils/migration/mappers');
const { authenticateToken, adminAuth } = require('../middleware/auth');
const { tenantResolver } = require('../middleware/tenantResolver');
const logger = require('../utils/logger');

// Multer memory storage for CSV / Excel uploads (max 15MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isCsv = file.mimetype.includes('csv') || file.originalname.endsWith('.csv');
    const isExcel =
      file.mimetype.includes('excel') ||
      file.mimetype.includes('spreadsheetml') ||
      file.originalname.endsWith('.xlsx') ||
      file.originalname.endsWith('.xls');

    if (isCsv || isExcel) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV (.csv) and Excel (.xlsx, .xls) files are supported for migration.'));
    }
  },
});

router.use(authenticateToken);
router.use(adminAuth);
router.use(tenantResolver);
router.use(require('../middleware/featureGuard').featureGuard('erp_migration'));

/**
 * GET /api/migration/target-fields
 * List target fields and ERP presets
 */
router.get('/target-fields', (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      targetFields: TARGET_FIELDS,
      presets: PRESETS,
    },
  });
});

/**
 * POST /api/migration/upload
 * Parse uploaded file, detect source ERP, and return preview & proposed mappings
 */
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload a CSV or Excel file' });
    }

    const tenantId = req.tenantId || req.user.tenantId;
    const inspection = await migrationService.inspectFile(
      req.file.buffer,
      req.file.originalname,
      tenantId
    );

    return res.status(200).json({
      success: true,
      data: inspection,
    });
  } catch (error) {
    logger.error('Migration file inspection error:', { error: error.message });
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to inspect migration file',
    });
  }
});

/**
 * POST /api/migration/dry-run
 * Perform pre-import validation and conflict analysis without modifying database
 */
router.post('/dry-run', async (req, res) => {
  try {
    const { rows, mapping } = req.body;
    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No rows provided for dry-run validation' });
    }
    if (!mapping || typeof mapping !== 'object') {
      return res.status(400).json({ success: false, message: 'Field mapping is required' });
    }

    const tenantId = req.tenantId || req.user.tenantId;
    const result = await migrationService.dryRunValidation({ rows, mapping, tenantId });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    logger.error('Migration dry-run error:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: error.message || 'Dry-run validation failed',
    });
  }
});

/**
 * POST /api/migration/execute
 * Execute live migration and create student accounts in batches
 */
router.post('/execute', async (req, res) => {
  try {
    const { rows, mapping, source, fileName, defaultPassword } = req.body;
    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No student data rows provided' });
    }
    if (!mapping || typeof mapping !== 'object') {
      return res.status(400).json({ success: false, message: 'Field mapping dictionary is required' });
    }

    const tenantId = req.tenantId || req.user.tenantId;
    const userId = req.user._id || req.user.id;

    const result = await migrationService.executeMigration({
      rows,
      mapping,
      source,
      fileName,
      tenantId,
      userId,
      options: { defaultPassword },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Successfully imported ${result.importedCount} student accounts!`,
      data: result,
    });
  } catch (error) {
    logger.error('Migration execution error:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: error.message || 'Migration execution failed',
    });
  }
});

/**
 * POST /api/migration/rollback/:batchId
 * Rollback migration batch within 24 hours
 */
router.post('/rollback/:batchId', async (req, res) => {
  try {
    const { batchId } = req.params;
    const tenantId = req.tenantId || req.user.tenantId;

    const result = await migrationService.rollbackMigration(batchId, tenantId, req);

    return res.status(200).json({
      success: true,
      message: `Rollback completed. Reverted ${result.revertedCount} imported student accounts.`,
      data: result,
    });
  } catch (error) {
    logger.error('Migration rollback error:', { error: error.message });
    return res.status(400).json({
      success: false,
      message: error.message || 'Rollback failed',
    });
  }
});

/**
 * GET /api/migration/history
 * List past migration batches
 */
router.get('/history', async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const history = await migrationService.getMigrationHistory(tenantId);

    return res.status(200).json({
      success: true,
      data: history,
    });
  } catch (error) {
    logger.error('Migration history error:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve migration history',
    });
  }
});

module.exports = router;
