const pool = require('../config/db');

// Fundi submits live camera proof + GPS coordinates for an escrowed ('funded') stage
const submitStageWork = async (req, res) => {
  const client = await pool.connect();
  try {
    const { stageId } = req.params;
    const fundiId = String(req.user?.user_id || req.user?.id || '').trim();
    const { fundi_notes, latitude, longitude } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: 'Live camera photo proof is required.' });
    }

    await client.query('BEGIN');

    const stageRes = await client.query(
      `SELECT s.*, j.fundi_id, j.job_id
       FROM stages s
       JOIN jobs j ON s.job_id = j.job_id
       WHERE s.stage_id = $1
       FOR UPDATE`,
      [stageId]
    );

    if (stageRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Stage not found.' });
    }

    const stage = stageRes.rows[0];

    if (String(stage.fundi_id) !== fundiId) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'Only the assigned Fundi can submit work for this stage.' });
    }

    if (stage.status !== 'funded') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        message:
          stage.status === 'pending_fund'
            ? 'Client must deposit the full job amount into escrow before you submit work.'
            : `Cannot submit work while stage is in '${stage.status}' status.`,
      });
    }

    const imageUrl = `/uploads/${req.file.filename}`;
    const gpsTag = latitude && longitude ? ` [GPS: ${latitude}, ${longitude}]` : '';
    const combinedNotes = `${stage.fundi_notes || ''} [WORK SUBMITTED: ${(fundi_notes || 'Stage work completed').trim()}${gpsTag}]`.trim();

    const updated = await client.query(
      `UPDATE stages
       SET status = 'work_submitted',
           proof_image_url = $1,
           fundi_notes = $2
       WHERE stage_id = $3
       RETURNING *`,
      [imageUrl, combinedNotes, stageId]
    );

    await client.query('COMMIT');

    res.status(200).json({
      message: `Stage ${stage.stage_number} live proof submitted! Once the Client approves, escrowed funds release automatically.`,
      stage: updated.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Submit stage work error:', error.message);
    res.status(500).json({ message: 'Failed to submit stage work', error: error.message });
  } finally {
    client.release();
  }
};

module.exports = {
  submitStageWork,
};