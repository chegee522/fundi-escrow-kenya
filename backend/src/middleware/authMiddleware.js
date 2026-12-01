const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorized, missing token.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const decodedId = decoded.user_id || decoded.id || decoded.userId || decoded.sub;

    const userRes = await pool.query(
      'SELECT user_id, full_name, phone_number, LOWER(TRIM(role)) AS role FROM users WHERE user_id = $1',
      [decodedId]
    );

    if (userRes.rows.length === 0) {
      return res.status(401).json({ message: 'User account not found.' });
    }

    req.user = {
      ...userRes.rows[0],
      id: userRes.rows[0].user_id,
    };

    next();
  } catch (error) {
    console.error('Auth middleware error:', error.message);
    return res.status(401).json({ message: `Not authorized: ${error.message}` });
  }
};

const authorizeRoles = (...roles) => {
  const normalizedAllowed = roles.map((r) => String(r).trim().toLowerCase());
  return (req, res, next) => {
    const currentRole = String(req.user?.role || '').trim().toLowerCase();
    if (!normalizedAllowed.includes(currentRole)) {
      return res.status(403).json({
        message: `Access denied. Only ${normalizedAllowed.join(' or ')} accounts can perform this action (detected role: '${currentRole || 'none'}').`,
      });
    }
    next();
  };
};

module.exports = { protect, authorizeRoles };
