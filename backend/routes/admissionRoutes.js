const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const {
  submitApplication,
  getApplications,
  calculateMeritList,
  convertApplicantToStudent,
  autoOnboardMeritList,
  stageAdmissionBatch,
  getStagingBatches,
  getStagingBatchDetails,
  getStagedBatchDetails,
  executeStagedEnrollment,
} = require('../controllers/admissionController');

// Public route for student applicant intake
router.post('/apply', submitApplication);

// Protected routes for admissions administration
router.use(authenticateToken);

router.get('/', getApplications);
router.post('/calculate-merit', calculateMeritList);
router.post('/auto-onboard', autoOnboardMeritList);
router.post('/:id/admit', convertApplicantToStudent);

// Staged Admissions-to-Enrollment Pipeline
router.post('/stage-batch', stageAdmissionBatch);
router.get('/staging-batches', getStagingBatches);
router.get('/staging-batches/:id', getStagingBatchDetails);
router.post('/staging-batches/:id/execute-enrollment', executeStagedEnrollment);

module.exports = router;

