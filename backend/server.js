const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const authRoutes = require('./src/routes/authRoutes');
const jobRoutes = require('./src/routes/jobRoutes');
const stageRoutes = require('./src/routes/stageRoutes');
const escrowRoutes = require('./src/routes/escrowRoutes');
const mpesaRoutes = require('./src/routes/mpesaRoutes');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded live camera evidence images
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/stages', stageRoutes);
app.use('/api/escrow', escrowRoutes);
app.use('/api/mpesa', mpesaRoutes);

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'Fundi Escrow API running' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Fundi Escrow Backend running on http://localhost:${PORT}`);
});