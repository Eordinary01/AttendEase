const express = require("express");
const router = express.Router();
const { authenticateToken, authorizeRoles } = require("../middleware/auth");
const { requirePermission } = require("../middleware/permission");
const {
  createStudent,
  updateStudent,
  getStudentDetailed,
  overrideVerification,
  resendVerification,
} = require("../controllers/studentController");
const { getAllStudents } = require("../controllers/userController");

// Get all students (admin + teacher; teachers see their assigned sections)
router.get("/", authenticateToken, authorizeRoles(["admin", "teacher", "super_admin"]), getAllStudents);

// Get 360° detailed profile for modal window
router.get("/:id/detailed", authenticateToken, authorizeRoles(["admin", "teacher", "super_admin"]), getStudentDetailed);

// Create student (admin or teacher with students:write)
router.post("/", authenticateToken, authorizeRoles(["admin", "teacher"]), requirePermission("students:write"), createStudent);

// Update student (admin or teacher with students:write)
router.put("/:id", authenticateToken, authorizeRoles(["admin", "teacher"]), requirePermission("students:write"), updateStudent);

// Admin Email Verification Override (toggle student or guardian verified state)
router.patch("/:id/override-verification", authenticateToken, authorizeRoles(["admin", "super_admin"]), requirePermission("students:write"), overrideVerification);

// Resend Email Verification to Student or Guardian
router.post("/:id/resend-verification", authenticateToken, authorizeRoles(["admin", "teacher", "super_admin"]), resendVerification);

module.exports = router;
