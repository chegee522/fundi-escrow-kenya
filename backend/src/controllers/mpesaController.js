const axios = require('axios');
const pool = require('../config/db');

const getDarajaAccessToken = async () => {
  const consumerKey = process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET;

  if (!consumerKey || !consumerSecret) {
    throw new Error('Missing MPESA_CONSUMER_KEY or MPESA_CONSUMER_SECRET in .env');
  }

  const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
  const baseUrl =
    process.env.MPESA_ENV === 'production'
      ? 'https://api.safaricom.co.ke'
      : 'https://sandbox.safaricom.co.ke';

  const response = await axios.get(
    `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${auth}` } }
  );

  return response.data.access_token;
};

const formatKenyanPhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return digits;
};

// Helper: Lock the FULL remaining job budget into escrow and unlock all pending stages
const lockFullJobInEscrow = async (dbClient, jobId, mpesaReceipt = 'ESCROW-FULL') => {
  const jobRes = await dbClient.query(
    `SELECT * FROM jobs WHERE job_id = $1 FOR UPDATE`,
    [jobId]
  );

  if (jobRes.rows.length === 0) throw new Error('Job not found.');
  const job = jobRes.rows[0];

  const stagesRes = await dbClient.query(
    `SELECT * FROM stages WHERE job_id = $1 AND status = 'pending_fund' ORDER BY stage_number ASC FOR UPDATE`,
    [jobId]
  );

  if (stagesRes.rows.length === 0) {
    return { job, fundedCount: 0, fundedAmount: 0 };
  }

  const totalToLock = stagesRes.rows.reduce((sum, s) => sum + Number(s.amount || 0), 0);

  for (const st of stagesRes.rows) {
    const tag = `[FULL JOB ESCROW LOCKED: KES ${Number(st.amount).toLocaleString()} • Ref: ${mpesaReceipt}]`;
    const notes = `${st.fundi_notes || ''} ${tag}`.trim();
    await dbClient.query(
      `UPDATE stages SET status = 'funded', fundi_notes = $1 WHERE stage_id = $2`,
      [notes, st.stage_id]
    );
  }

  const updatedJobRes = await dbClient.query(
    `UPDATE jobs
     SET escrow_balance = COALESCE(escrow_balance, 0) + $1,
         total_budget = GREATEST(COALESCE(total_budget, 0), $1),
         status = CASE WHEN status IN ('open', 'assigned') THEN 'in_progress' ELSE status END
     WHERE job_id = $2
     RETURNING *`,
    [totalToLock, jobId]
  );

  return {
    job: updatedJobRes.rows[0],
    fundedCount: stagesRes.rows.length,
    fundedAmount: totalToLock,
  };
};

// Helper: Single-stage fallback lock
const lockStageInEscrow = async (dbClient, stageId, mpesaReceipt = 'DEMO-ESCROW') => {
  const stageRes = await dbClient.query(
    `SELECT s.*, j.job_id FROM stages s JOIN jobs j ON s.job_id = j.job_id WHERE s.stage_id = $1 FOR UPDATE`,
    [stageId]
  );
  if (stageRes.rows.length === 0) throw new Error('Stage not found.');
  const stage = stageRes.rows[0];
  if (stage.status !== 'pending_fund') return stage;

  const noteTag = `[ESCROW FUNDED: KES ${Number(stage.amount).toLocaleString()} • Ref: ${mpesaReceipt}]`;
  const updatedStageRes = await dbClient.query(
    `UPDATE stages SET status = 'funded', fundi_notes = $1 WHERE stage_id = $2 RETURNING *`,
    [`${stage.fundi_notes || ''} ${noteTag}`.trim(), stageId]
  );

  await dbClient.query(
    `UPDATE jobs
     SET escrow_balance = COALESCE(escrow_balance, 0) + $1,
         status = CASE WHEN status IN ('open', 'assigned') THEN 'in_progress' ELSE status END
     WHERE job_id = $2`,
    [stage.amount, stage.job_id]
  );

  return updatedStageRes.rows[0];
};

// 1. Initiate M-Pesa STK Push for the FULL Job Escrow Deposit
const initiateJobStkPush = async (req, res) => {
  try {
    const { jobId } = req.params;
    const { phone_number } = req.body;
    const clientId = String(req.user?.user_id || req.user?.id || '').trim();

    const jobRes = await pool.query(`SELECT * FROM jobs WHERE job_id = $1`, [jobId]);
    if (jobRes.rows.length === 0) {
      return res.status(404).json({ message: 'Job not found.' });
    }

    const job = jobRes.rows[0];
    if (String(job.client_id) !== clientId) {
      return res.status(403).json({ message: 'Only the client who owns this job can deposit escrow funds.' });
    }

    if (!job.fundi_id) {
      return res.status(400).json({ message: 'Assign a Fundi to this job before locking full escrow funds.' });
    }

    const pendingRes = await pool.query(
      `SELECT COALESCE(SUM(amount), 0)::numeric AS amount_due FROM stages WHERE job_id = $1 AND status = 'pending_fund'`,
      [jobId]
    );
    const amountDue = Number(pendingRes.rows[0].amount_due || 0);

    if (amountDue <= 0) {
      return res.status(400).json({ message: 'The full job budget is already locked in escrow.' });
    }

    const formattedPhone = formatKenyanPhone(phone_number || req.user.phone_number);
    if (!/^254[17]\d{8}$/.test(formattedPhone)) {
      return res.status(400).json({
        message: 'Provide a valid Kenyan M-Pesa phone number (e.g. 0712345678 or +254712345678).',
      });
    }

    const accessToken = await getDarajaAccessToken();
    const shortCode = process.env.MPESA_SHORTCODE || '174379';
    const passkey = process.env.MPESA_PASSKEY;
    const callbackUrl = process.env.MPESA_CALLBACK_URL;

    const now = new Date();
    const timestamp =
      now.getFullYear().toString() +
      String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0') +
      String(now.getHours()).padStart(2, '0') +
      String(now.getMinutes()).padStart(2, '0') +
      String(now.getSeconds()).padStart(2, '0');

    const password = Buffer.from(`${shortCode}${passkey}${timestamp}`).toString('base64');
    const baseUrl =
      process.env.MPESA_ENV === 'production'
        ? 'https://api.safaricom.co.ke'
        : 'https://sandbox.safaricom.co.ke';

    const stkPayload = {
      BusinessShortCode: shortCode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Math.ceil(amountDue),
      PartyA: formattedPhone,
      PartyB: shortCode,
      PhoneNumber: formattedPhone,
      CallBackURL: `${callbackUrl}?jobId=${job.job_id}`,
      AccountReference: `JOB-ESCROW`,
      TransactionDesc: `Full Escrow Deposit`,
    };

    const stkRes = await axios.post(
      `${baseUrl}/mpesa/stkpush/v1/processrequest`,
      stkPayload,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    res.status(200).json({
      message: `M-Pesa STK Push sent to ${formattedPhone}. Enter PIN to lock full job budget (KES ${amountDue.toLocaleString()}) into escrow.`,
      checkoutRequestID: stkRes.data.CheckoutRequestID,
    });
  } catch (error) {
    console.error('Job STK Push error:', error.response?.data || error.message);
    res.status(500).json({
      message:
        error.response?.data?.errorMessage ||
        'Failed to initiate M-Pesa STK Push. Use Instant Full Escrow Deposit for local testing.',
      error: error.message,
    });
  }
};

// 2. Instant Full Job Escrow Deposit (locks 100% of job budget immediately for testing/demo)
const simulateJobDeposit = async (req, res) => {
  const dbClient = await pool.connect();
  try {
    const { jobId } = req.params;
    const clientId = String(req.user?.user_id || req.user?.id || '').trim();

    await dbClient.query('BEGIN');

    const jobRes = await dbClient.query(`SELECT * FROM jobs WHERE job_id = $1 FOR UPDATE`, [jobId]);
    if (jobRes.rows.length === 0) {
      await dbClient.query('ROLLBACK');
      return res.status(404).json({ message: 'Job not found.' });
    }

    const job = jobRes.rows[0];
    if (String(job.client_id) !== clientId) {
      await dbClient.query('ROLLBACK');
      return res.status(403).json({ message: 'Only the client who owns this job can deposit escrow funds.' });
    }

    if (!job.fundi_id) {
      await dbClient.query('ROLLBACK');
      return res.status(400).json({ message: 'Assign a Fundi to this job before locking full escrow funds.' });
    }

    const receipt = `ESC${Date.now().toString().slice(-7)}`;
    const result = await lockFullJobInEscrow(dbClient, jobId, receipt);

    if (result.fundedCount === 0) {
      await dbClient.query('ROLLBACK');
      return res.status(400).json({ message: 'All stages on this job are already funded in escrow.' });
    }

    await dbClient.query('COMMIT');

    res.status(200).json({
      message: `Full Escrow Deposit Locked! KES ${result.fundedAmount.toLocaleString()} secured across all ${result.fundedCount} milestone(s) (Ref: ${receipt}). The Fundi can now begin work.`,
      job: result.job,
    });
  } catch (error) {
    await dbClient.query('ROLLBACK');
    console.error('Simulate full job deposit error:', error.message);
    res.status(500).json({ message: 'Failed to lock full job escrow deposit', error: error.message });
  } finally {
    dbClient.release();
  }
};

// 3. Stage-level STK Push & Demo Deposit (kept for backwards compatibility)
const initiateStkPush = async (req, res) => {
  try {
    const { stageId } = req.params;
    const { phone_number } = req.body;
    const clientId = String(req.user?.user_id || req.user?.id || '').trim();

    const stageRes = await pool.query(
      `SELECT s.*, j.client_id, j.fundi_id FROM stages s JOIN jobs j ON s.job_id = j.job_id WHERE s.stage_id = $1`,
      [stageId]
    );
    if (stageRes.rows.length === 0) return res.status(404).json({ message: 'Stage not found.' });

    const stage = stageRes.rows[0];
    if (String(stage.client_id) !== clientId) {
      return res.status(403).json({ message: 'Only the client who owns this job can fund it.' });
    }

    const formattedPhone = formatKenyanPhone(phone_number || req.user.phone_number);
    const accessToken = await getDarajaAccessToken();
    const shortCode = process.env.MPESA_SHORTCODE || '174379';
    const passkey = process.env.MPESA_PASSKEY;
    const callbackUrl = process.env.MPESA_CALLBACK_URL;
    const now = new Date();
    const timestamp =
      now.getFullYear().toString() +
      String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0') +
      String(now.getHours()).padStart(2, '0') +
      String(now.getMinutes()).padStart(2, '0') +
      String(now.getSeconds()).padStart(2, '0');
    const password = Buffer.from(`${shortCode}${passkey}${timestamp}`).toString('base64');
    const baseUrl =
      process.env.MPESA_ENV === 'production'
        ? 'https://api.safaricom.co.ke'
        : 'https://sandbox.safaricom.co.ke';

    const stkRes = await axios.post(
      `${baseUrl}/mpesa/stkpush/v1/processrequest`,
      {
        BusinessShortCode: shortCode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: Math.ceil(Number(stage.amount)),
        PartyA: formattedPhone,
        PartyB: shortCode,
        PhoneNumber: formattedPhone,
        CallBackURL: `${callbackUrl}?stageId=${stage.stage_id}`,
        AccountReference: `STAGE-${stage.stage_number}`,
        TransactionDesc: `Escrow Stage ${stage.stage_number}`,
      },
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    res.status(200).json({
      message: `M-Pesa STK Push sent to ${formattedPhone}.`,
      checkoutRequestID: stkRes.data.CheckoutRequestID,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to initiate M-Pesa STK Push.', error: error.message });
  }
};

const simulateDeposit = async (req, res) => {
  const dbClient = await pool.connect();
  try {
    const { stageId } = req.params;
    const clientId = String(req.user?.user_id || req.user?.id || '').trim();

    await dbClient.query('BEGIN');
    const stageRes = await dbClient.query(
      `SELECT s.*, j.client_id FROM stages s JOIN jobs j ON s.job_id = j.job_id WHERE s.stage_id = $1 FOR UPDATE`,
      [stageId]
    );
    if (stageRes.rows.length === 0) {
      await dbClient.query('ROLLBACK');
      return res.status(404).json({ message: 'Stage not found.' });
    }
    if (String(stageRes.rows[0].client_id) !== clientId) {
      await dbClient.query('ROLLBACK');
      return res.status(403).json({ message: 'Only the client who owns this job can fund it.' });
    }
    const receipt = `SIM${Date.now().toString().slice(-7)}`;
    const updated = await lockStageInEscrow(dbClient, stageId, receipt);
    await dbClient.query('COMMIT');
    res.status(200).json({ message: `Stage funded in escrow (Ref: ${receipt}).`, stage: updated });
  } catch (error) {
    await dbClient.query('ROLLBACK');
    res.status(500).json({ message: 'Failed to deposit into escrow', error: error.message });
  } finally {
    dbClient.release();
  }
};

// 4. Safaricom Daraja Callback (supports both ?jobId= and ?stageId=)
const mpesaCallback = async (req, res) => {
  const dbClient = await pool.connect();
  try {
    const { jobId, stageId } = req.query;
    const stkCallback = req.body?.Body?.stkCallback;

    if (stkCallback?.ResultCode === 0) {
      const items = stkCallback.CallbackMetadata?.Item || [];
      const receiptItem = items.find((i) => i.Name === 'MpesaReceiptNumber');
      const receipt = receiptItem ? receiptItem.Value : stkCallback.CheckoutRequestID;

      await dbClient.query('BEGIN');
      if (jobId) {
        await lockFullJobInEscrow(dbClient, jobId, receipt);
      } else if (stageId) {
        await lockStageInEscrow(dbClient, stageId, receipt);
      }
      await dbClient.query('COMMIT');
    }

    res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback received successfully' });
  } catch (error) {
    await dbClient.query('ROLLBACK');
    console.error('M-Pesa callback error:', error.message);
    res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback acknowledged' });
  } finally {
    dbClient.release();
  }
};

module.exports = {
  initiateJobStkPush,
  simulateJobDeposit,
  initiateStkPush,
  simulateDeposit,
  mpesaCallback,
};