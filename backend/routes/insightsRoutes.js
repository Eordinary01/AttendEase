/**
 * AI-Powered Insights & Anomaly Detection Routes (L1)
 */

const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { detectAttendanceAnomalies } = require('../services/anomalyDetectionService');
const { getTenantFeeRisks } = require('../services/feeRiskService');

/**
 * GET /api/insights/attendance-anomalies
 * Detects statistical absentee spikes, proxy marking, and pattern breaks
 */
router.get(
  '/attendance-anomalies',
  authenticateToken,
  authorizeRoles(['admin', 'teacher', 'super_admin']),
  async (req, res) => {
    try {
      const tenantId = req.user.tenantId || req.tenant?._id;
      const days = parseInt(req.query.days, 10) || 30;

      const anomalies = await detectAttendanceAnomalies(tenantId, { days });

      return res.status(200).json({
        success: true,
        count: anomalies.length,
        data: anomalies
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

/**
 * GET /api/insights/fee-risk
 * Predicts students at high risk of fee default with recommended remediation actions
 */
router.get(
  '/fee-risk',
  authenticateToken,
  authorizeRoles(['admin', 'super_admin']),
  async (req, res) => {
    try {
      const tenantId = req.user.tenantId || req.tenant?._id;
      const riskRankings = await getTenantFeeRisks(tenantId);

      return res.status(200).json({
        success: true,
        count: riskRankings.length,
        data: riskRankings
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

module.exports = router;
