const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT || 5432,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

pool.query(`
  ALTER TABLE jobs ADD COLUMN IF NOT EXISTS total_amount NUMERIC(12, 2) DEFAULT 0;
  ALTER TABLE jobs ALTER COLUMN total_amount SET DEFAULT 0;
  ALTER TABLE jobs ADD COLUMN IF NOT EXISTS total_budget NUMERIC(12, 2) DEFAULT 0;
  ALTER TABLE jobs ADD COLUMN IF NOT EXISTS escrow_balance NUMERIC(12, 2) DEFAULT 0;
  ALTER TABLE jobs ALTER COLUMN fundi_id DROP NOT NULL;

  ALTER TABLE stages DROP CONSTRAINT IF EXISTS stages_status_check;
  ALTER TABLE stages ALTER COLUMN status SET DEFAULT 'pending_fund';
  ALTER TABLE stages ADD CONSTRAINT stages_status_check
    CHECK (status IN ('pending_fund', 'funded', 'work_submitted', 'approved', 'disputed', 'cancelled'));

  ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_status_check;
  ALTER TABLE jobs ADD CONSTRAINT jobs_status_check
    CHECK (status IN ('open', 'assigned', 'in_progress', 'completed', 'disputed', 'cancelled'));
`).catch((err) => console.error('Schema sync note:', err.message));

module.exports = pool;
