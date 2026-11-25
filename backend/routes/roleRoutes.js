const express = require("express");
const router = express.Router();
const { authenticateToken, adminAuth } = require("../middleware/auth");
const { featureGuard } = require("../middleware/featureGuard");
const { require2FA } = require("../middleware/require2FA");
const { cacheMiddleware } = require("../middleware/cache");
const validate = require("../middleware/validate");
const {
  createRole,
  updateRole,
  assignRole,
  unassignRole,
  getRoles,
} = require("../validators/role");
const {
  createRole: createRoleCtrl,
  getRoles: getRolesCtrl,
  getRoleById,
  updateRole: updateRoleCtrl,
  deleteRole,
  assignRole: assignRoleCtrl,
  unassignRole: unassignRoleCtrl,
  getTeacherRoles,
  getMyPermissions,
  getMyRoles,
} = require("../controllers/roleController");

const { auditMiddleware } = require("../middleware/auditLog");

router.use(authenticateToken);

// User-level permission & role inspection (allowed on all plans so base permissions load smoothly)
router.get("/my-permissions", cacheMiddleware('roles', 60), getMyPermissions);
router.get("/my-roles", cacheMiddleware('roles', 60), getMyRoles);

// Management & administrative assignment endpoints require Custom Roles plan feature
router.use(featureGuard("custom_roles"));

router.get("/teachers/:teacherId", adminAuth, getTeacherRoles);

router.post(
  "/assign",
  adminAuth,
  require2FA,
  assignRole,
  auditMiddleware("role.assign", "Role", (req) => req.body?.teacherId),
  assignRoleCtrl
);
router.delete(
  "/assign/:teacherId/:roleId",
  adminAuth,
  require2FA,
  unassignRole,
  auditMiddleware("role.unassign", "Role", (req) => req.params?.teacherId),
  unassignRoleCtrl
);

router.post(
  "/",
  adminAuth,
  require2FA,
  createRole,
  auditMiddleware("role.create", "Role"),
  createRoleCtrl
);
router.get("/", adminAuth, getRoles, getRolesCtrl);
router.get("/:id", adminAuth, getRoleById);
router.put(
  "/:id",
  adminAuth,
  require2FA,
  updateRole,
  auditMiddleware("role.update", "Role", (req) => req.params?.id),
  updateRoleCtrl
);
router.delete(
  "/:id",
  adminAuth,
  require2FA,
  auditMiddleware("role.delete", "Role", (req) => req.params?.id),
  deleteRole
);

module.exports = router;
