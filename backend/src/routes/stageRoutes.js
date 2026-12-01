const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { submitStageWork } = require('../controllers/stageController');

const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg') || '.jpg';
    cb(null, `proof_${Date.now()}_${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({ storage });

// Fundi uploads live camera proof + GPS coordinates for an escrowed stage
router.post(
  '/:stageId/submit-work',
  protect,
  authorizeRoles('fundi'),
  upload.single('proof_image'),
  submitStageWork
);

module.exports = router;