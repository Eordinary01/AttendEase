const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const jobController = require('../controllers/jobController');

router.use(authenticateToken);

router.get('/active', jobController.getActiveJobs);
router.get('/:jobId', jobController.getJobById);
router.post('/:jobId/cancel', jobController.cancelJob);

module.exports = router;
