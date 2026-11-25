const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { featureGuard } = require('../middleware/featureGuard');
const {
  generateMonthlyPayroll,
  getPayrollRecords,
  markPayrollPaid,
  getMySalarySlips,
  getTeacherCompensation,
  updateTeacherCompensation,
  getFacultyConductionAudit,
  importBiometricLogs,
} = require('../controllers/payrollController');

router.use(authenticateToken);
router.use(featureGuard('hr_management'));

router.post('/generate', generateMonthlyPayroll);
router.get('/', getPayrollRecords);
router.post('/:id/pay', markPayrollPaid);
router.get('/my-slips', getMySalarySlips);
router.get('/compensation/:teacherId', getTeacherCompensation);
router.put('/compensation/:teacherId', updateTeacherCompensation);
router.get('/conduction-audit/:teacherId', getFacultyConductionAudit);
router.post('/import-biometric-punches', importBiometricLogs);

module.exports = router;
