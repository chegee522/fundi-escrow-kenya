const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

// Helper: Normalize Kenyan phone numbers to +2547XXXXXXXX or +2541XXXXXXXX
const formatKenyanPhone = (phone) => {
  const cleaned = String(phone).trim().replace(/\s+/g, '');
  if (cleaned.startsWith('+254')) return cleaned;
  if (cleaned.startsWith('254')) return `+${cleaned}`;
  if (cleaned.startsWith('07') || cleaned.startsWith('01')) return `+254${cleaned.slice(1)}`;
  return cleaned;
};

// POST /api/auth/register
const registerUser = async (req, res) => {
  try {
    const { full_name, phone_number, password, role, skill_category, national_id } = req.body;

    if (!full_name || !phone_number || !password || !role) {
      return res.status(400).json({ message: 'Full name, phone number, password, and role are required.' });
    }

    if (!['client', 'fundi'].includes(role)) {
      return res.status(400).json({ message: 'Role must be either client or fundi.' });
    }

    const formattedPhone = formatKenyanPhone(phone_number);

    // Check if phone number already exists
    const existingUser = await pool.query('SELECT user_id FROM users WHERE phone_number = $1', [formattedPhone]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ message: 'A user with this phone number already exists.' });
    }

    // Hash password before saving
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const newUser = await pool.query(
      `INSERT INTO users (full_name, phone_number, password_hash, role, skill_category, national_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING user_id, full_name, phone_number, role, skill_category, is_verified, created_at`,
      [full_name, formattedPhone, passwordHash, role, role === 'fundi' ? skill_category || null : null, national_id || null]
    );

    const user = newUser.rows[0];
    const token = jwt.sign(
      { user_id: user.user_id, role: user.role, phone_number: user.phone_number },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'Registration successful',
      token,
      user,
    });
  } catch (error) {
    console.error('Register error:', error.message);
    res.status(500).json({ message: 'Server error during registration', error: error.message });
  }
};

// POST /api/auth/login
const loginUser = async (req, res) => {
  try {
    const { phone_number, password } = req.body;

    if (!phone_number || !password) {
      return res.status(400).json({ message: 'Phone number and password are required.' });
    }

    const formattedPhone = formatKenyanPhone(phone_number);

    const result = await pool.query('SELECT * FROM users WHERE phone_number = $1', [formattedPhone]);
    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Invalid phone number or password.' });
    }

    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid phone number or password.' });
    }

    const token = jwt.sign(
      { user_id: user.user_id, role: user.role, phone_number: user.phone_number },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        user_id: user.user_id,
        full_name: user.full_name,
        phone_number: user.phone_number,
        role: user.role,
        skill_category: user.skill_category,
        is_verified: user.is_verified,
      },
    });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ message: 'Server error during login', error: error.message });
  }
};

// GET /api/auth/me (Get current logged-in user profile)
const getMe = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT user_id, full_name, phone_number, role, skill_category, national_id, is_verified, created_at FROM users WHERE user_id = $1',
      [req.user.user_id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.status(200).json({ user: result.rows[0] });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch profile', error: error.message });
  }
};

module.exports = { registerUser, loginUser, getMe };