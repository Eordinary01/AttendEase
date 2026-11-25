const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const {
  getPaginatedUsers,
  getMyEventAssignments,
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  assignEventRole,
  getEventRoles,
  removeEventRole,
  registerForEvent,
  getEventRoster,
  recordCheckIn,
  recordCheckOut,
  waiveStayRequirement,
  downloadCertificate,
  verifyCertificatePublic,
} = require('../controllers/eventController');

// Public certificate authenticity verification seal
router.get('/verify/:proofHash', verifyCertificatePublic);

// Authenticated event management routes
router.use(authenticateToken);
router.use(require('../middleware/featureGuard').featureGuard('campus_events'));

router.post('/', createEvent);
router.get('/', getEvents);
router.get('/my-assignments', getMyEventAssignments);
router.get('/users/paginated', getPaginatedUsers);
router.get('/:id', getEventById);
router.put('/:id', updateEvent);
router.delete('/:id', deleteEvent);

// Dynamic Role Delegation (Non-hardcoded roles)
router.post('/:id/roles', assignEventRole);
router.get('/:id/roles', getEventRoles);
router.delete('/:id/roles/:userId', removeEventRole);

// Registration & Roster
router.post('/:id/register', registerForEvent);
router.get('/:id/roster', getEventRoster);

// Two-way Gatekeeper Scan (Entry / Exit)
router.post('/:id/check-in', recordCheckIn);
router.post('/:id/check-out', recordCheckOut);
router.post('/:id/waive', waiveStayRequirement);

// Conditional Participation Certificate (Strict opt-in)
router.get('/:id/certificate', downloadCertificate);

module.exports = router;

