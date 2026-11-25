const express = require('express');
const router = express.Router();
const { authenticateToken, adminAuth } = require('../middleware/auth');
const {
  getNAACSummary,
  getNIRFData,
  getAccreditationAuditProof,
  updateAccreditationConfig,
  exportAccreditationReport,
} = require('../controllers/accreditationController');

// All accreditation routes require authentication
router.use(authenticateToken);

router.get('/naac/summary', getNAACSummary);
router.get('/nirf/dcf', getNIRFData);
router.get('/audit-proof', getAccreditationAuditProof);
router.put('/config', adminAuth, updateAccreditationConfig);
router.get('/export/:framework', exportAccreditationReport);

module.exports = router;
