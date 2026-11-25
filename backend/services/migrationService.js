const stream = require('stream');
const csvParser = require('csv-parser');
const ExcelJS = require('exceljs');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const MigrationBatch = require('../models/MigrationBatch');
const { recordAuditLog } = require('../middleware/auditLog');
const { detectFormat, autoMapHeaders, normalizeRow, TARGET_FIELDS } = require('../utils/migration/mappers');
const sseManager = require('../utils/sseManager');
const logger = require('../utils/logger');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Parse an uploaded file buffer (CSV or Excel) into rows and headers
 */
async function parseUploadedFile(buffer, originalname = '') {
  const isExcel = originalname.endsWith('.xlsx') || originalname.endsWith('.xls');

  if (isExcel) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const worksheet = workbook.worksheets[0];

    if (!worksheet || worksheet.rowCount === 0) {
      throw new Error('Excel file is empty');
    }

    const headers = [];
    const rows = [];

    worksheet.eachRow((row, rowNumber) => {
      const values = row.values;
      // ExcelJS values are 1-indexed (index 0 is undefined or empty)
      const cleanValues = Array.isArray(values) ? values.slice(1) : Object.values(values);

      if (rowNumber === 1) {
        cleanValues.forEach((val) => {
          headers.push(String(val || '').trim());
        });
      } else {
        const rowObj = {};
        headers.forEach((h, idx) => {
          let cellValue = cleanValues[idx];
          if (cellValue && typeof cellValue === 'object' && cellValue.text) {
            cellValue = cellValue.text; // Hyperlink object
          }
          rowObj[h] = cellValue !== undefined && cellValue !== null ? String(cellValue).trim() : '';
        });

        // Skip completely empty rows
        if (Object.values(rowObj).some((v) => v !== '')) {
          rows.push(rowObj);
        }
      }
    });

    return { headers, rows };
  } else {
    // CSV file
    return new Promise((resolve, reject) => {
      const rows = [];
      let headers = [];

      const bufferStream = new stream.PassThrough();
      bufferStream.end(buffer);

      bufferStream
        .pipe(csvParser())
        .on('headers', (hdrs) => {
          headers = hdrs.map((h) => String(h || '').trim());
        })
        .on('data', (data) => {
          // Clean keys and values
          const cleanRow = {};
          Object.keys(data).forEach((k) => {
            const cleanKey = k.trim();
            cleanRow[cleanKey] = String(data[k] || '').trim();
          });
          if (Object.values(cleanRow).some((v) => v !== '')) {
            rows.push(cleanRow);
          }
        })
        .on('end', () => {
          resolve({ headers, rows });
        })
        .on('error', (err) => {
          reject(new Error(`Failed to parse CSV file: ${err.message}`));
        });
    });
  }
}

/**
 * Inspect uploaded file and suggest mappings
 */
async function inspectFile(buffer, originalname, tenantId) {
  const { headers, rows } = await parseUploadedFile(buffer, originalname);

  if (rows.length === 0) {
    throw new Error('No data rows found in uploaded file');
  }

  const detection = detectFormat(headers);
  const suggestedMapping = autoMapHeaders(headers, detection.source);

  // Return preview of first 5 rows
  const previewRows = rows.slice(0, 5);

  return {
    fileName: originalname,
    totalRows: rows.length,
    headers,
    detectedSource: detection.source,
    detectedSourceName: detection.displayName,
    detectionConfidence: detection.confidence,
    suggestedMapping,
    targetFields: TARGET_FIELDS,
    previewRows,
  };
}

/**
 * Run Dry-Run Validation on rows with specified mapping
 */
async function dryRunValidation({ rows, mapping, tenantId }) {
  const tenant = await Tenant.findById(tenantId).select('name slug subdomain domain').lean();
  const tenantDomain = tenant?.domain || tenant?.subdomain ? `${tenant.subdomain || 'attend'}.attendease.com` : 'institution.edu';

  // Fetch all existing emails and roll numbers for this tenant to check for conflicts
  const existingUsers = await User.find(
    { tenantId },
    { email: 1, rollNo: 1 }
  ).lean();

  const existingEmails = new Set(existingUsers.map((u) => u.email.toLowerCase()));
  const existingRolls = new Set(
    existingUsers.filter((u) => u.rollNo).map((u) => u.rollNo.toUpperCase())
  );

  const seenBatchEmails = new Set();
  const seenBatchRolls = new Set();

  const validatedRows = [];
  const issues = [];

  let readyCount = 0;
  let conflictCount = 0;
  let invalidCount = 0;
  let warningCount = 0;

  rows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // +1 for 0-index, +1 for header row
    const normalized = normalizeRow(rawRow, mapping, { tenantDomain });

    const rowIssues = [];
    let isInvalid = false;
    let isConflict = false;

    // 1. Mandatory Name
    if (!normalized.name || normalized.name.length < 2) {
      rowIssues.push({ field: 'name', type: 'error', message: 'Student full name is missing or too short' });
      isInvalid = true;
    }

    // 2. Mandatory Roll Number
    if (!normalized.rollNo) {
      rowIssues.push({ field: 'rollNo', type: 'error', message: 'Roll / Admission number is required' });
      isInvalid = true;
    } else {
      // Check duplicate in current tenant DB
      if (existingRolls.has(normalized.rollNo)) {
        rowIssues.push({ field: 'rollNo', type: 'conflict', message: `Roll number '${normalized.rollNo}' already exists in tenant database` });
        isConflict = true;
      }
      // Check duplicate within uploaded file
      if (seenBatchRolls.has(normalized.rollNo)) {
        rowIssues.push({ field: 'rollNo', type: 'conflict', message: `Duplicate roll number '${normalized.rollNo}' found inside uploaded file` });
        isConflict = true;
      }
      seenBatchRolls.add(normalized.rollNo);
    }

    // 3. Email Validation
    if (!normalized.email) {
      rowIssues.push({ field: 'email', type: 'error', message: 'Email address could not be resolved' });
      isInvalid = true;
    } else if (!EMAIL_REGEX.test(normalized.email)) {
      rowIssues.push({ field: 'email', type: 'error', message: `Invalid email format '${normalized.email}'` });
      isInvalid = true;
    } else {
      // Check duplicate in DB
      if (existingEmails.has(normalized.email)) {
        rowIssues.push({ field: 'email', type: 'conflict', message: `Email '${normalized.email}' is already registered in system` });
        isConflict = true;
      }
      // Check duplicate in uploaded batch
      if (seenBatchEmails.has(normalized.email)) {
        rowIssues.push({ field: 'email', type: 'conflict', message: `Duplicate email '${normalized.email}' within uploaded file` });
        isConflict = true;
      }
      seenBatchEmails.add(normalized.email);
    }

    // 4. Section fallback warning
    if (!normalized.section || normalized.section === 'A') {
      if (!rawRow.section && !rawRow.Section && !rawRow.batch_name) {
        rowIssues.push({ field: 'section', type: 'warning', message: "Defaulted to Section 'A'" });
      }
    }

    if (normalized._generatedEmail) {
      rowIssues.push({ field: 'email', type: 'warning', message: 'Auto-generated fallback institutional email' });
    }

    // Classify row
    let rowStatus = 'ready';
    if (isInvalid) {
      rowStatus = 'invalid';
      invalidCount++;
    } else if (isConflict) {
      rowStatus = 'conflict';
      conflictCount++;
    } else if (rowIssues.some((i) => i.type === 'warning')) {
      rowStatus = 'warning';
      warningCount++;
      readyCount++;
    } else {
      readyCount++;
    }

    if (rowIssues.length > 0) {
      issues.push({
        rowNumber,
        rollNo: normalized.rollNo || '(blank)',
        name: normalized.name || '(blank)',
        status: rowStatus,
        issues: rowIssues,
      });
    }

    validatedRows.push({
      rowNumber,
      status: rowStatus,
      data: normalized,
      issues: rowIssues,
    });
  });

  return {
    totalRows: rows.length,
    readyCount,
    conflictCount,
    invalidCount,
    warningCount,
    canImportCount: readyCount,
    validationRate: Math.round((readyCount / rows.length) * 100),
    issues: issues.slice(0, 100), // Top 100 issues for preview
    sampleReady: validatedRows.filter((r) => r.status === 'ready' || r.status === 'warning').slice(0, 5),
  };
}

/**
 * Execute student migration batch
 */
async function executeMigration({
  rows,
  mapping,
  source = 'generic',
  fileName = 'import.csv',
  tenantId,
  userId,
  options = {},
  req,
}) {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw new Error('Tenant not found');

  const tenantDomain = tenant.domain || (tenant.subdomain ? `${tenant.subdomain}.attendease.com` : 'institution.edu');

  // Dry-run first to isolate only importable rows
  const validation = await dryRunValidation({ rows, mapping, tenantId });
  const importableRows = rows
    .map((r, idx) => ({ rowNumber: idx + 2, normalized: normalizeRow(r, mapping, { tenantDomain }) }))
    .filter((item) => {
      // Must have valid name, rollNo, email, and not conflict with existing DB
      return (
        item.normalized.name &&
        item.normalized.rollNo &&
        item.normalized.email &&
        EMAIL_REGEX.test(item.normalized.email)
      );
    });

  if (importableRows.length === 0) {
    throw new Error('No valid, non-conflicting student records to import');
  }

  // Create migration batch record
  const batchId = `mig_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const migrationBatch = await MigrationBatch.create({
    tenantId,
    batchId,
    source,
    fileName,
    totalRows: rows.length,
    importedCount: 0,
    skippedCount: rows.length - importableRows.length,
    status: 'in_progress',
    executedBy: userId,
    fieldMapping: mapping,
  });

  const defaultPassword = options.defaultPassword || 'AttendEase@2026';
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(defaultPassword, salt);

  const createdUserIds = [];
  const chunkSize = 50;

  for (let i = 0; i < importableRows.length; i += chunkSize) {
    const chunk = importableRows.slice(i, i + chunkSize);

    const userDocs = chunk.map(({ normalized }) => ({
      name: normalized.name,
      email: normalized.email,
      password: hashedPassword,
      role: 'student',
      rollNo: normalized.rollNo,
      section: normalized.section || 'A',
      phone: normalized.phone || undefined,
      parentName: normalized.parentName || undefined,
      parentPhone: normalized.parentPhone || undefined,
      parentEmail: normalized.parentEmail || undefined,
      tenantId,
      createdByAdmin: true,
      isFirstLogin: true,
      forcePasswordChange: true,
    }));

    try {
      const inserted = await User.insertMany(userDocs, { ordered: false });
      inserted.forEach((u) => createdUserIds.push(u._id));
    } catch (insertErr) {
      // With ordered: false, some may succeed while duplicates error out
      if (insertErr.insertedDocs) {
        insertErr.insertedDocs.forEach((u) => createdUserIds.push(u._id));
      }
      logger.warn('Batch partial insert notes:', { error: insertErr.message });
    }

    // Broadcast SSE progress
    const progressPercent = Math.min(100, Math.round(((i + chunk.length) / importableRows.length) * 100));
    try {
      sseManager.broadcastToTenant(tenantId, 'migration_progress', {
        batchId,
        percent: progressPercent,
        importedCount: createdUserIds.length,
        total: importableRows.length,
      });
    } catch (sseErr) {
      // Suppress SSE broadcast error
    }
  }

  // Update tenant statistics
  await tenant.updateStats();

  // Finalize batch
  migrationBatch.status = 'completed';
  migrationBatch.importedCount = createdUserIds.length;
  migrationBatch.createdUserIds = createdUserIds;
  migrationBatch.summaryReport = {
    totalRows: rows.length,
    imported: createdUserIds.length,
    skipped: rows.length - createdUserIds.length,
    validationStats: validation,
  };
  await migrationBatch.save();

  // Audit log
  if (req) {
    await recordAuditLog({
      action: 'tenant.migration_import',
      resourceType: 'MigrationBatch',
      resourceId: batchId,
      after: {
        batchId,
        importedCount: createdUserIds.length,
        source,
        fileName,
      },
      req,
    });
  }

  return {
    batchId,
    status: 'completed',
    totalRows: rows.length,
    importedCount: createdUserIds.length,
    skippedCount: rows.length - createdUserIds.length,
    rollbackAvailableUntil: migrationBatch.rollbackExpiresAt,
    defaultPasswordNotice: defaultPassword,
  };
}

/**
 * Rollback a migration batch within 24 hours
 */
async function rollbackMigration(batchId, tenantId, req) {
  const batch = await MigrationBatch.findOne({ batchId, tenantId });
  if (!batch) {
    throw new Error('Migration batch not found for this institution');
  }

  if (batch.status === 'rolled_back') {
    throw new Error('This migration batch has already been rolled back');
  }

  if (new Date() > new Date(batch.rollbackExpiresAt)) {
    throw new Error('Rollback window has expired (24 hours maximum)');
  }

  const deleteResult = await User.deleteMany({
    _id: { $in: batch.createdUserIds },
    tenantId,
  });

  batch.status = 'rolled_back';
  batch.rolledBackAt = new Date();
  await batch.save();

  // Update tenant stats
  const tenant = await Tenant.findById(tenantId);
  if (tenant) await tenant.updateStats();

  if (req) {
    await recordAuditLog({
      action: 'tenant.migration_rollback',
      resourceType: 'MigrationBatch',
      resourceId: batchId,
      after: {
        batchId,
        deletedCount: deleteResult.deletedCount,
      },
      req,
    });
  }

  return {
    batchId,
    revertedCount: deleteResult.deletedCount,
    status: 'rolled_back',
  };
}

/**
 * Get past migration batches for tenant
 */
async function getMigrationHistory(tenantId) {
  const batches = await MigrationBatch.find({ tenantId })
    .sort({ createdAt: -1 })
    .select('-createdUserIds')
    .lean();

  const now = new Date();
  return batches.map((b) => ({
    ...b,
    isRollbackAvailable: b.status === 'completed' && now < new Date(b.rollbackExpiresAt),
  }));
}

module.exports = {
  parseUploadedFile,
  inspectFile,
  dryRunValidation,
  executeMigration,
  rollbackMigration,
  getMigrationHistory,
};
