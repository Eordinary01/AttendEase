const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { featureGuard } = require('../middleware/featureGuard');
const storageService = require('../utils/storageService');
const {
  uploadMaterial,
  getMaterials,
  updateMaterial,
  deleteMaterial,
  createAssignment,
  getAssignments,
  updateAssignment,
  deleteAssignment,
  submitAssignment,
  gradeSubmission,
} = require('../controllers/lmsController');

router.use(authenticateToken);
router.use(featureGuard('lms'));

// Course Materials
router.post('/materials', storageService.upload.single('file'), uploadMaterial);
router.get('/materials', getMaterials);
router.put('/materials/:id', storageService.upload.single('file'), updateMaterial);
router.delete('/materials/:id', deleteMaterial);

// Assignments
router.post('/assignments', storageService.upload.single('file'), createAssignment);
router.get('/assignments', getAssignments);
router.put('/assignments/:id', storageService.upload.single('file'), updateAssignment);
router.delete('/assignments/:id', deleteAssignment);
router.post('/assignments/:id/submit', storageService.upload.single('file'), submitAssignment);
router.put('/assignments/:id/submissions/:submissionId/grade', gradeSubmission);

module.exports = router;
