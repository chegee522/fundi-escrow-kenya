const pool = require('../config/db');

const getUserId = (user) => String(user?.user_id || user?.id || '').trim();
const getUserRole = (user) => String(user?.role || '').trim().toLowerCase();

const getJobsColumns = async (client) => {
  const res = await client.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = 'jobs'`
  );
  return new Set(res.rows.map((r) => r.column_name));
};

const createJob = async (req, res) => {
  const client = await pool.connect();
  try {
    if (getUserRole(req.user) !== 'client') {
      return res.status(403).json({
        message: `Access denied. Only client accounts can perform this action (role: ${getUserRole(req.user)}).`,
      });
    }

    const clientId = getUserId(req.user);
    const { title, description, location, fundi_phone, stages } = req.body;

    if (!title || !Array.isArray(stages) || stages.length === 0) {
      return res.status(400).json({
        message: 'Job title and at least one milestone stage are required.',
      });
    }

    await client.query('BEGIN');

    let fundiId = null;
    let initialJobStatus = 'open';

    if (fundi_phone && String(fundi_phone).trim()) {
      const digits = String(fundi_phone).replace(/\D/g, '');
      const suffix = digits.slice(-9);
      const fundiRes = await client.query(
        `SELECT user_id FROM users WHERE LOWER(TRIM(role)) = 'fundi' AND phone_number LIKE $1 LIMIT 1`,
        [`%${suffix}`]
      );
      if (fundiRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          message: `No registered Fundi found matching phone number ${fundi_phone}.`,
        });
      }
      fundiId = fundiRes.rows[0].user_id;
      initialJobStatus = 'assigned';
    }

    const totalBudget = stages.reduce((sum, s) => sum + Number(s.amount || 0), 0);
    const cols = await getJobsColumns(client);

    const insertCols = ['client_id', 'fundi_id', 'title', 'description', 'status'];
    const insertVals = [clientId, fundiId, title.trim(), (description || '').trim(), initialJobStatus];

    if (cols.has('location')) {
      insertCols.push('location');
      insertVals.push((location || '').trim());
    } else if (cols.has('site_location')) {
      insertCols.push('site_location');
      insertVals.push((location || '').trim());
    }

    if (cols.has('total_amount')) {
      insertCols.push('total_amount');
      insertVals.push(totalBudget);
    }

    if (cols.has('total_budget')) {
      insertCols.push('total_budget');
      insertVals.push(totalBudget);
    }

    if (cols.has('escrow_balance')) {
      insertCols.push('escrow_balance');
      insertVals.push(0);
    }

    const placeholders = insertVals.map((_, idx) => `$${idx + 1}`).join(', ');
    const jobRes = await client.query(
      `INSERT INTO jobs (${insertCols.join(', ')}) VALUES (${placeholders}) RETURNING *`,
      insertVals
    );

    const newJob = jobRes.rows[0];
    const createdStages = [];

    for (let i = 0; i < stages.length; i++) {
      const st = stages[i];
      const stageRes = await client.query(
        `INSERT INTO stages (job_id, stage_number, title, description, amount, status)
         VALUES ($1, $2, $3, $4, $5, 'pending_fund')
         RETURNING *`,
        [
          newJob.job_id,
          i + 1,
          (st.title || `Stage ${i + 1}`).trim(),
          (st.description || '').trim(),
          Number(st.amount || 0),
        ]
      );
      createdStages.push(stageRes.rows[0]);
    }

    await client.query('COMMIT');

    res.status(201).json({
      message: 'Escrow job and milestones created successfully!',
      job: newJob,
      stages: createdStages,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create job error:', error.message);
    res.status(500).json({ message: `Failed to create job: ${error.message}` });
  } finally {
    client.release();
  }
};

const getJobs = async (req, res) => {
  try {
    const userId = getUserId(req.user);
    const role = getUserRole(req.user);
    let query = '';
    let params = [];

    if (role === 'client') {
      query = `
        SELECT j.*, COALESCE(j.total_budget, j.total_amount, 0) AS total_budget,
               c.full_name AS client_name, c.phone_number AS client_phone,
               f.full_name AS fundi_name, f.phone_number AS fundi_phone
        FROM jobs j
        JOIN users c ON j.client_id = c.user_id
        LEFT JOIN users f ON j.fundi_id = f.user_id
        WHERE j.client_id = $1
        ORDER BY j.created_at DESC`;
      params = [userId];
    } else if (role === 'fundi') {
      query = `
        SELECT j.*, COALESCE(j.total_budget, j.total_amount, 0) AS total_budget,
               c.full_name AS client_name, c.phone_number AS client_phone,
               f.full_name AS fundi_name, f.phone_number AS fundi_phone
        FROM jobs j
        JOIN users c ON j.client_id = c.user_id
        LEFT JOIN users f ON j.fundi_id = f.user_id
        WHERE j.fundi_id = $1 OR j.status = 'open'
        ORDER BY j.created_at DESC`;
      params = [userId];
    } else {
      query = `
        SELECT j.*, COALESCE(j.total_budget, j.total_amount, 0) AS total_budget,
               c.full_name AS client_name, c.phone_number AS client_phone,
               f.full_name AS fundi_name, f.phone_number AS fundi_phone
        FROM jobs j
        JOIN users c ON j.client_id = c.user_id
        LEFT JOIN users f ON j.fundi_id = f.user_id
        ORDER BY j.created_at DESC`;
    }

    const result = await pool.query(query, params);
    res.status(200).json({ jobs: result.rows });
  } catch (error) {
    console.error('Get jobs error:', error.message);
    res.status(500).json({ message: `Failed to fetch jobs: ${error.message}` });
  }
};

const getJobById = async (req, res) => {
  try {
    const { jobId } = req.params;
    const jobRes = await pool.query(
      `SELECT j.*, COALESCE(j.total_budget, j.total_amount, 0) AS total_budget,
              c.full_name AS client_name, c.phone_number AS client_phone,
              f.full_name AS fundi_name, f.phone_number AS fundi_phone
       FROM jobs j
       JOIN users c ON j.client_id = c.user_id
       LEFT JOIN users f ON j.fundi_id = f.user_id
       WHERE j.job_id = $1`,
      [jobId]
    );
    if (jobRes.rows.length === 0) return res.status(404).json({ message: 'Job not found.' });
    const stagesRes = await pool.query(
      `SELECT * FROM stages WHERE job_id = $1 ORDER BY stage_number ASC`,
      [jobId]
    );
    res.status(200).json({ job: jobRes.rows[0], stages: stagesRes.rows });
  } catch (error) {
    res.status(500).json({ message: `Failed to load job details: ${error.message}` });
  }
};

const acceptJob = async (req, res) => {
  try {
    if (getUserRole(req.user) !== 'fundi') {
      return res.status(403).json({ message: 'Access denied. Only fundi accounts can perform this action.' });
    }
    const { jobId } = req.params;
    const fundiId = getUserId(req.user);
    const jobRes = await pool.query(`SELECT * FROM jobs WHERE job_id = $1`, [jobId]);
    if (jobRes.rows.length === 0) return res.status(404).json({ message: 'Job not found.' });
    const job = jobRes.rows[0];
    if (job.fundi_id && String(job.fundi_id) !== fundiId) {
      return res.status(400).json({ message: 'This job has already been assigned to another Fundi.' });
    }
    const updated = await pool.query(
      `UPDATE jobs SET fundi_id = $1, status = CASE WHEN status = 'open' THEN 'assigned' ELSE status END WHERE job_id = $2 RETURNING *`,
      [fundiId, jobId]
    );
    res.status(200).json({ message: 'Job accepted!', job: updated.rows[0] });
  } catch (error) {
    res.status(500).json({ message: `Failed to accept job: ${error.message}` });
  }
};

const terminateJob = async (req, res) => {
  const client = await pool.connect();
  try {
    const role = getUserRole(req.user);
    const userId = getUserId(req.user);
    if (role !== 'client' && role !== 'admin') {
      return res.status(403).json({ message: 'Access denied. Only client accounts can perform this action.' });
    }
    const { jobId } = req.params;
    const reason = (req.body?.reason || 'Contract terminated by client').trim();
    await client.query('BEGIN');
    const jobRes = await client.query(`SELECT * FROM jobs WHERE job_id = $1 FOR UPDATE`, [jobId]);
    if (jobRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Job not found.' });
    }
    const job = jobRes.rows[0];
    if (role === 'client' && String(job.client_id) !== userId) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'Only the client who owns this job can terminate it.' });
    }
    await client.query(
      `UPDATE stages SET status = 'cancelled', fundi_notes = TRIM(COALESCE(fundi_notes, '') || ' [CANCELLED: ' || $1 || ']') WHERE job_id = $2 AND status = 'pending_fund'`,
      [reason, jobId]
    );
    const frozenRes = await client.query(
      `UPDATE stages SET status = 'disputed', fundi_notes = TRIM(COALESCE(fundi_notes, '') || ' [FROZEN ON TERMINATION: ' || $1 || ']') WHERE job_id = $2 AND status IN ('funded', 'work_submitted') RETURNING stage_id`,
      [reason, jobId]
    );
    const disputeCountRes = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM stages WHERE job_id = $1 AND status = 'disputed'`,
      [jobId]
    );
    const nextJobStatus = disputeCountRes.rows[0].cnt > 0 ? 'disputed' : 'cancelled';
    const updatedJob = await client.query(
      `UPDATE jobs SET status = $1 WHERE job_id = $2 RETURNING *`,
      [nextJobStatus, jobId]
    );
    await client.query('COMMIT');
    res.status(200).json({
      message: frozenRes.rows.length > 0
        ? `Job terminated. ${frozenRes.rows.length} active escrowed stage(s) frozen for Admin review.`
        : 'Job terminated and unfunded stages cancelled.',
      job: updatedJob.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ message: `Failed to terminate job: ${error.message}` });
  } finally {
    client.release();
  }
};

module.exports = { createJob, getJobs, getJobById, acceptJob, terminateJob };
