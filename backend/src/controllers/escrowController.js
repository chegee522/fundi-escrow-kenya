const pool = require('../config/db');

const getUserId = (u) => String(u?.user_id || u?.id || '').trim();
const getUserRole = (u) => String(u?.role || '').trim().toLowerCase();

const fundStage = async (req, res) => {
  const client = await pool.connect();
  try {
    if (getUserRole(req.user) !== 'client') {
      return res.status(403).json({ message: 'Access denied. Only client accounts can perform this action.' });
    }
    const { stageId } = req.params;
    await client.query('BEGIN');
    const stRes = await client.query(
      `SELECT s.*, j.client_id, j.job_id FROM stages s JOIN jobs j ON s.job_id = j.job_id WHERE s.stage_id = $1 FOR UPDATE`,
      [stageId]
    );
    if (stRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Stage not found.' });
    }
    const st = stRes.rows[0];
    if (String(st.client_id) !== getUserId(req.user)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'Only the owning client can fund this stage.' });
    }
    const upd = await client.query(
      `UPDATE stages SET status = 'funded' WHERE stage_id = $1 RETURNING *`,
      [stageId]
    );
    await client.query(
      `UPDATE jobs SET escrow_balance = COALESCE(escrow_balance, 0) + $1, status = 'in_progress' WHERE job_id = $2`,
      [st.amount, st.job_id]
    );
    await client.query('COMMIT');
    res.status(200).json({ message: 'Stage funded in escrow.', stage: upd.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ message: `Failed to fund stage: ${err.message}` });
  } finally {
    client.release();
  }
};

const approveStage = async (req, res) => {
  const client = await pool.connect();
  try {
    if (getUserRole(req.user) !== 'client') {
      return res.status(403).json({ message: 'Access denied. Only client accounts can perform this action.' });
    }
    const { stageId } = req.params;
    await client.query('BEGIN');
    const stRes = await client.query(
      `SELECT s.*, j.client_id, j.job_id FROM stages s JOIN jobs j ON s.job_id = j.job_id WHERE s.stage_id = $1 FOR UPDATE`,
      [stageId]
    );
    if (stRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Stage not found.' });
    }
    const st = stRes.rows[0];
    if (String(st.client_id) !== getUserId(req.user)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'Only the owning client can approve this stage.' });
    }
    if (st.status !== 'work_submitted') {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Fundi must submit work evidence before approval.' });
    }
    const upd = await client.query(
      `UPDATE stages SET status = 'approved', fundi_notes = TRIM(COALESCE(fundi_notes, '') || ' [APPROVED & RELEASED: KES ' || $1 || ']') WHERE stage_id = $2 RETURNING *`,
      [st.amount, stageId]
    );
    await client.query(
      `UPDATE jobs SET escrow_balance = GREATEST(0, COALESCE(escrow_balance, 0) - $1) WHERE job_id = $2`,
      [st.amount, st.job_id]
    );
    const rem = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM stages WHERE job_id = $1 AND status NOT IN ('approved', 'cancelled')`,
      [st.job_id]
    );
    if (rem.rows[0].cnt === 0) {
      await client.query(`UPDATE jobs SET status = 'completed' WHERE job_id = $1`, [st.job_id]);
    }
    await client.query('COMMIT');
    res.status(200).json({ message: `Stage approved! KES ${Number(st.amount).toLocaleString()} released to Fundi.`, stage: upd.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ message: `Failed to approve stage: ${err.message}` });
  } finally {
    client.release();
  }
};

const rejectStage = async (req, res) => {
  try {
    if (getUserRole(req.user) !== 'client') {
      return res.status(403).json({ message: 'Access denied. Only client accounts can perform this action.' });
    }
    const { stageId } = req.params;
    const reason = (req.body?.reason || 'Rework requested by client').trim();
    const upd = await pool.query(
      `UPDATE stages SET status = 'funded', fundi_notes = TRIM(COALESCE(fundi_notes, '') || ' [REWORK REQUESTED: ' || $1 || ']') WHERE stage_id = $2 RETURNING *`,
      [reason, stageId]
    );
    if (upd.rows.length === 0) return res.status(404).json({ message: 'Stage not found.' });
    res.status(200).json({ message: 'Stage returned to Fundi for rework. Funds remain locked in escrow.', stage: upd.rows[0] });
  } catch (err) {
    res.status(500).json({ message: `Failed to reject stage: ${err.message}` });
  }
};

const raiseDispute = async (req, res) => {
  const client = await pool.connect();
  try {
    const role = getUserRole(req.user);
    if (!['client', 'fundi', 'admin'].includes(role)) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    const { stageId } = req.params;
    const reason = (req.body?.reason || 'Dispute escalated for Admin arbitration').trim();
    await client.query('BEGIN');
    const stRes = await client.query(`SELECT * FROM stages WHERE stage_id = $1 FOR UPDATE`, [stageId]);
    if (stRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Stage not found.' });
    }
    const st = stRes.rows[0];
    const upd = await client.query(
      `UPDATE stages SET status = 'disputed', fundi_notes = TRIM(COALESCE(fundi_notes, '') || ' [DISPUTED by ' || $1 || ': ' || $2 || ']') WHERE stage_id = $3 RETURNING *`,
      [role.toUpperCase(), reason, stageId]
    );
    await client.query(`UPDATE jobs SET status = 'disputed' WHERE job_id = $1`, [st.job_id]);
    await client.query('COMMIT');
    res.status(200).json({ message: 'Dispute raised and escrowed funds frozen for Admin review.', stage: upd.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ message: `Failed to raise dispute: ${err.message}` });
  } finally {
    client.release();
  }
};

const getDisputedStages = async (req, res) => {
  try {
    if (getUserRole(req.user) !== 'admin') {
      return res.status(403).json({ message: 'Access denied. Only admin accounts can perform this action.' });
    }
    const result = await pool.query(
      `SELECT s.*,
              j.title AS job_title,
              COALESCE(j.escrow_balance, 0) AS escrow_balance,
              c.full_name AS client_name,
              c.phone_number AS client_phone,
              f.full_name AS fundi_name,
              f.phone_number AS fundi_phone
       FROM stages s
       JOIN jobs j ON s.job_id = j.job_id
       JOIN users c ON j.client_id = c.user_id
       LEFT JOIN users f ON j.fundi_id = f.user_id
       WHERE s.status = 'disputed'
       ORDER BY s.stage_number ASC`
    );
    res.status(200).json({ disputes: result.rows });
  } catch (err) {
    console.error('Get disputed stages error:', err.message);
    res.status(500).json({ message: `Failed to load disputed stages: ${err.message}` });
  }
};

const resolveDispute = async (req, res) => {
  const client = await pool.connect();
  try {
    if (getUserRole(req.user) !== 'admin') {
      return res.status(403).json({ message: 'Access denied. Only admin accounts can perform this action.' });
    }
    const { stageId } = req.params;
    const { decision, resolution, admin_notes, fundi_share } = req.body;
    const chosenAction = String(decision || resolution || '').trim().toLowerCase();
    if (!['release_to_fundi', 'refund_to_client', 'split_escrow'].includes(chosenAction)) {
      return res.status(400).json({ message: 'Invalid arbitration decision.' });
    }
    await client.query('BEGIN');
    const stRes = await client.query(`SELECT * FROM stages WHERE stage_id = $1 FOR UPDATE`, [stageId]);
    if (stRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Stage not found.' });
    }
    const stage = stRes.rows[0];
    const hasPhoto = Boolean(stage.proof_image_url && String(stage.proof_image_url).trim());
    if (!hasPhoto && ['release_to_fundi', 'split_escrow'].includes(chosenAction)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        message: 'Verification blocked: Uploaded live photo evidence is required before releasing or splitting funds to the Fundi.',
      });
    }
    const total = Number(stage.amount);
    let nextStatus = 'approved';
    let tag = '';
    if (chosenAction === 'release_to_fundi') {
      nextStatus = 'approved';
      tag = `[ADMIN RULING: RELEASED KES ${total.toLocaleString()} TO FUNDI — ${admin_notes || ''}]`;
    } else if (chosenAction === 'refund_to_client') {
      nextStatus = 'cancelled';
      tag = `[ADMIN RULING: REFUNDED KES ${total.toLocaleString()} TO CLIENT — ${admin_notes || ''}]`;
    } else {
      const fShare = Number(fundi_share || 0);
      nextStatus = fShare > 0 ? 'approved' : 'cancelled';
      tag = `[ADMIN SPLIT: FUNDI KES ${fShare.toLocaleString()} / CLIENT KES ${(total - fShare).toLocaleString()} — ${admin_notes || ''}]`;
    }
    const upd = await client.query(
      `UPDATE stages SET status = $1, fundi_notes = TRIM(COALESCE(fundi_notes, '') || ' ' || $2) WHERE stage_id = $3 RETURNING *`,
      [nextStatus, tag, stageId]
    );
    await client.query(
      `UPDATE jobs SET escrow_balance = GREATEST(0, COALESCE(escrow_balance, 0) - $1) WHERE job_id = $2`,
      [total, stage.job_id]
    );
    const remDisputes = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM stages WHERE job_id = $1 AND status = 'disputed'`,
      [stage.job_id]
    );
    if (remDisputes.rows[0].cnt === 0) {
      const activeSt = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM stages WHERE job_id = $1 AND status IN ('pending_fund', 'funded', 'work_submitted')`,
        [stage.job_id]
      );
      await client.query(`UPDATE jobs SET status = $1 WHERE job_id = $2`, [
        activeSt.rows[0].cnt > 0 ? 'in_progress' : 'completed',
        stage.job_id,
      ]);
    }
    await client.query('COMMIT');
    res.status(200).json({ message: 'Dispute arbitrated and escrow ledger updated.', stage: upd.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ message: `Failed to resolve dispute: ${err.message}` });
  } finally {
    client.release();
  }
};

module.exports = {
  fundStage,
  approveStage,
  rejectStage,
  raiseDispute,
  getDisputedStages,
  resolveDispute,
};
