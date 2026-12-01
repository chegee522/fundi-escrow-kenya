const express = require('express');
const router = express.Router();
const { handleUssdSession } = require('../controllers/ussdController');

// Public webhook endpoint for Africa's Talking USSD gateway
router.post('/', handleUssdSession);

module.exports = router;