const express = require('express');
const router = express.Router();
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  createJob,
  getJobs,
  getJobById,
  acceptJob,
  terminateJob,
} = require('../controllers/jobController');

router.post('/', protect, authorizeRoles('client'), createJob);
router.get('/', protect, getJobs);
router.get('/:jobId', protect, getJobById);
router.post('/:jobId/accept', protect, authorizeRoles('fundi'), acceptJob);
router.post('/:jobId/terminate', protect, authorizeRoles('client', 'admin'), terminateJob);

module.exports = router;
