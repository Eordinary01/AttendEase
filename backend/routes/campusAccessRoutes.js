const express = require("express");
const router = express.Router();
const campusAccessController = require("../controllers/campusAccessController");
const { authenticateToken, adminAuth } = require("../middleware/auth");
const { requirePermission } = require("../middleware/permission");
const { tenantResolver } = require("../middleware/tenantResolver");
const { featureGuard } = require("../middleware/featureGuard");

// All routes require auth and tenant resolution
router.use(authenticateToken);
router.use(tenantResolver);

// ─── Student Dynamic Rolling Pass ───
// Students check their pass; if disabled by admin or plan, getMyPass returns enabled: false
router.get("/my-pass", campusAccessController.getMyPass);

// ─── Roster & Classroom Ingress Status ───
// Accessible by teachers and admins for real-time attendance cross-check
router.get(
  "/today-status",
  campusAccessController.getTodayStudentStatus
);

// ─── Gate-vs-Classroom Truancy Cross-Check ("On Campus, Missing Lecture") ───
router.get(
  "/truancy-alerts",
  campusAccessController.getTruancyAlerts
);

// ─── Turnstile Scanner, Logs & Gate Configuration (Plan Gated) ───
router.use(featureGuard("campus_access"));

// ─── Turnstile Scanner / Gate Terminal ───
// Accessible by users with 'campus_access:scan' permission, or admin / super_admin
router.post(
  "/scan",
  requirePermission("campus_access:scan"),
  campusAccessController.scanPass
);

// ─── Admin Access Audit Logs ───
router.get(
  "/logs",
  requirePermission("campus_access:manage"),
  campusAccessController.getAccessLogs
);

// ─── Photo ID Approval Queue (Admin & Section Mentors) ───
router.get(
  "/photo-approvals",
  (req, res, next) => {
    if (["admin", "super_admin", "teacher"].includes(req.user?.role)) {
      return next();
    }
    return res.status(403).json({ success: false, message: "Access restricted to mentors and administrators." });
  },
  campusAccessController.getPhotoApprovals
);

router.put(
  "/photo-approvals/:studentId",
  (req, res, next) => {
    if (["admin", "super_admin", "teacher"].includes(req.user?.role)) {
      return next();
    }
    return res.status(403).json({ success: false, message: "Access restricted to mentors and administrators." });
  },
  campusAccessController.reviewPhotoApproval
);

// ─── Truancy & 3-Day Absence Anomaly Engine ───
router.get(
  "/absence-anomalies",
  (req, res, next) => {
    if (["admin", "super_admin", "teacher"].includes(req.user?.role)) {
      return next();
    }
    return res.status(403).json({ success: false, message: "Access restricted to mentors and administrators." });
  },
  campusAccessController.getAbsenceAnomalies
);

router.post(
  "/absence-anomalies/alert-mentor",
  (req, res, next) => {
    if (["admin", "super_admin", "teacher"].includes(req.user?.role)) {
      return next();
    }
    return res.status(403).json({ success: false, message: "Access restricted to mentors and administrators." });
  },
  campusAccessController.alertMentor
);

router.post(
  "/absence-anomalies/notify-guardian",
  (req, res, next) => {
    if (["admin", "super_admin", "teacher"].includes(req.user?.role)) {
      return next();
    }
    return res.status(403).json({ success: false, message: "Access restricted to mentors and administrators." });
  },
  campusAccessController.notifyGuardian
);

router.post(
  "/absence-anomalies/log-intervention",
  (req, res, next) => {
    if (["admin", "super_admin", "teacher"].includes(req.user?.role)) {
      return next();
    }
    return res.status(403).json({ success: false, message: "Access restricted to mentors and administrators." });
  },
  campusAccessController.logIntervention
);

router.post(
  "/absence-anomalies/notify-guardians-bulk",
  (req, res, next) => {
    if (["admin", "super_admin", "teacher"].includes(req.user?.role)) {
      return next();
    }
    return res.status(403).json({ success: false, message: "Access restricted to mentors and administrators." });
  },
  campusAccessController.notifyGuardiansBulk
);

// ─── Tenant Admin Toggle & Settings ───
router.get(
  "/settings",
  campusAccessController.getSettings
);

router.put(
  "/settings",
  adminAuth,
  campusAccessController.updateSettings
);

module.exports = router;
