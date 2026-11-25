const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const sectionController = require('../controllers/sectionController');

router.use(authenticateToken);

router.get('/', sectionController.getSections);
router.post('/', sectionController.createSection);
router.post('/discover', sectionController.discoverLegacySections);
router.post('/discover-legacy', sectionController.discoverLegacySections);
router.put('/:id', sectionController.updateSection);
router.delete('/:id', sectionController.deleteSection);

module.exports = router;

