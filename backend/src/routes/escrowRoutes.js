const express = require('express');
const router = express.Router();
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  fundStage,
  approveStage,
  rejectStage,
  raiseDispute,
  getDisputedStages,
  resolveDispute,
} = require('../controllers/escrowController');

// Client milestone escrow actions
router.post('/fund/:stageId', protect, authorizeRoles('client'), fundStage);
router.post('/approve/:stageId', protect, authorizeRoles('client'), approveStage);
router.post('/reject/:stageId', protect, authorizeRoles('client'), rejectStage);

// Client, Fundi, or Admin dispute escalation
router.post('/dispute/:stageId', protect, authorizeRoles('client', 'fundi', 'admin'), raiseDispute);

// Admin dispute oversight & arbitration
router.get('/disputes', protect, authorizeRoles('admin'), getDisputedStages);
router.post('/resolve/:stageId', protect, authorizeRoles('admin'), resolveDispute);

module.exports = router;