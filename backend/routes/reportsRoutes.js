const express = require("express");
const router = express.Router();
const { authenticateToken, authorizeRoles } = require("../middleware/auth");
const { requirePermission } = require("../middleware/permission");
const { featureGuard } = require("../middleware/featureGuard");
const { query } = require("express-validator");
const {
  getAttendanceReport,
  exportAttendanceReport,
  getFeeReport,
  getStudentReport,
} = require("../controllers/reportsController");

const getReportValidator = [
  query('section')
    .optional()
    .isString()
    .trim()
    .withMessage('Section must be a string'),
  query('subjectId')
    .optional()
    .isMongoId()
    .withMessage('Invalid subject ID format'),
  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid ISO 8601 date')
    .toDate(),
  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be a valid ISO 8601 date')
    .toDate(),
];

// Attendance report (admin or teacher with reports:view) - supports format=json|xlsx|pdf
router.get(
  "/attendance",
  authenticateToken,
  authorizeRoles(["admin", "teacher"]),
  requirePermission("reports:view"),
  featureGuard("reports"),
  getReportValidator,
  getAttendanceReport
);

const { exportLimiter } = require("../middleware/endpointRateLimiter");

// Attendance export (admin or teacher with reports:export) - supports format=csv|xlsx|pdf
router.get(
  "/attendance/export",
  authenticateToken,
  exportLimiter,
  authorizeRoles(["admin", "teacher"]),
  requirePermission("reports:export"),
  featureGuard("reports"),
  getReportValidator,
  exportAttendanceReport
);

// Fee reports (admin with finance/reports view) - supports format=json|xlsx|pdf
router.get(
  "/fees",
  authenticateToken,
  authorizeRoles(["admin", "super_admin"]),
  requirePermission("reports:view"),
  getFeeReport
);

// Student directory reports (admin or teacher) - supports format=json|xlsx
router.get(
  "/students",
  authenticateToken,
  authorizeRoles(["admin", "teacher", "super_admin"]),
  requirePermission("reports:view"),
  getStudentReport
);

module.exports = router;
