const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const identityController = require('../controllers/identityController');

// All identity management routes require authentication and tenant context
router.use(authenticateToken);

// Configuration & Provider Connectivity
router.get('/config', identityController.getIdentityConfig);
router.put('/config', identityController.updateIdentityConfig);
router.post('/provider/test', identityController.testProviderConnection);
router.post('/provider/credentials', identityController.saveProviderCredentials);

// Identity Accounts Management
router.get('/accounts', identityController.getAccounts);
router.get('/accounts/:id', identityController.getAccountDetails);
router.post('/accounts/:id/retry', identityController.retryAccountProvisioning);
router.post('/accounts/:id/suspend', identityController.suspendAccount);
router.post('/accounts/:id/reactivate', identityController.reactivateAccount);

// Preview & Bulk Operations
router.post('/preview', identityController.generateEmailPreview);
router.post('/bulk/preview', identityController.bulkProvisionPreview);
router.post('/bulk/execute', identityController.executeBulkProvisioning);

module.exports = router;

