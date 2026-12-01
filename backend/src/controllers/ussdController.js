const pool = require('../config/db');

// POST /api/ussd (Africa's Talking USSD Webhook)
const handleUssdSession = async (req, res) => {
  res.set('Content-Type', 'text/plain');

  try {
    const { phoneNumber = '', text = '' } = req.body;

    
// Normalize incoming phoneNumber to +2547XXXXXXXX or +2541XXXXXXXX to match users table
    const cleanPhone = String(phoneNumber).trim().replace(/\s+/g, '');
    const normalizedPhone = cleanPhone.startsWith('+254')
      ? cleanPhone
      : cleanPhone.startsWith('254')
      ? `+${cleanPhone}`
      : cleanPhone.startsWith('07') || cleanPhone.startsWith('01')
      ? `+254${cleanPhone.slice(1)}`
      : cleanPhone;

    const userRes = await pool.query(
      'SELECT user_id, full_name, role FROM users WHERE phone_number = $1',
      [normalizedPhone]
    );
    if (userRes.rows.length === 0) {
      return res.send(
        'END Welcome to Fundi Escrow.\nYour phone number is not registered. Please sign up on the mobile app first.'
      );
    }

    const user = userRes.rows[0];
    const inputs = text === '' ? [] : text.split('*');

    // Level 0: Main Menu
    if (inputs.length === 0) {
      return res.send(
        `CON Habari ${user.full_name} (${user.role.toUpperCase()})\n` +
          `1. View My Active Jobs\n` +
          `2. Check Escrow Balance\n` +
          `0. Exit`
      );
    }

    // Option 1: View Active Jobs
    if (inputs[0] === '1') {
      const jobsRes = await pool.query(
        `SELECT title, status, escrow_balance
         FROM jobs
         WHERE (client_id = $1 OR fundi_id = $1) AND status != 'completed'
         ORDER BY created_at DESC
         LIMIT 3`,
        [user.user_id]
      );

      if (jobsRes.rows.length === 0) {
        return res.send('END You have no active jobs at the moment.');
      }

      const lines = jobsRes.rows.map(
        (j, idx) => `${idx + 1}. ${j.title} [${j.status}] - KES ${Number(j.escrow_balance).toLocaleString()}`
      );
      return res.send(`END Active Jobs:\n${lines.join('\n')}`);
    }

    // Option 2: Total Locked Escrow Balance
    if (inputs[0] === '2') {
      const balRes = await pool.query(
        `SELECT COALESCE(SUM(escrow_balance), 0) AS total_escrow
         FROM jobs
         WHERE (client_id = $1 OR fundi_id = $1) AND status IN ('in_progress', 'disputed')`,
        [user.user_id]
      );

      const total = Number(balRes.rows[0].total_escrow).toLocaleString();
      return res.send(`END Total Locked Escrow Balance: KES ${total}`);
    }

    // Option 0: Exit
    if (inputs[0] === '0') {
      return res.send('END Thank you for using Fundi Escrow.');
    }

    return res.send('END Invalid selection. Please dial again.');
  } catch (error) {
    console.error('USSD error:', error.message);
    return res.send('END System temporarily unavailable. Please try again shortly.');
  }
};

module.exports = { handleUssdSession };