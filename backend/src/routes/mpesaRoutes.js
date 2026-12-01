const express = require('express');
const router = express.Router();
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  initiateJobStkPush,
  simulateJobDeposit,
  initiateStkPush,
  simulateDeposit,
  mpesaCallback,
} = require('../controllers/mpesaController');

// Full job upfront escrow deposit (Client locks the full job budget into escrow)
router.post('/job/:jobId/stkpush', protect, authorizeRoles('client'), initiateJobStkPush);
router.post('/job/:jobId/simulate', protect, authorizeRoles('client'), simulateJobDeposit);

// Stage-level deposit endpoints
router.post('/stkpush/:stageId', protect, authorizeRoles('client'), initiateStkPush);
router.post('/simulate/:stageId', protect, authorizeRoles('client'), simulateDeposit);

// Safaricom Daraja webhook callback
router.post('/callback', mpesaCallback);

module.exports = router;