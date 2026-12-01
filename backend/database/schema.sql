-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. USERS TABLE (Clients, Fundis, and Admins)
CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(100) NOT NULL,
    phone_number VARCHAR(15) UNIQUE NOT NULL, -- Format: 2547XXXXXXXX
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('client', 'fundi', 'admin')),
    skill_category VARCHAR(50),               -- e.g., Plumber, Electrician, Mason
    national_id VARCHAR(20) UNIQUE,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. JOBS TABLE (Overall Agreement)
CREATE TABLE jobs (
    job_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    fundi_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    location VARCHAR(150) NOT NULL,
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount > 0),
    escrow_balance NUMERIC(12, 2) DEFAULT 0.00,
    status VARCHAR(30) DEFAULT 'open' CHECK (status IN ('open', 'assigned', 'in_progress','disputed', 'completed', 'cancelled')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. STAGES TABLE (Milestone Breakdown & Escrow Lock)
CREATE TABLE stages (
    stage_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
    stage_number INT NOT NULL,
    title VARCHAR(120) NOT NULL,
    description TEXT,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    status VARCHAR(30) DEFAULT 'pending_funding' CHECK (
        status IN ('pending_funding', 'funded', 'work_submitted', 'approved', 'disputed', 'released')
    ),
    evidence_url TEXT,
    fundi_notes TEXT,
    submitted_at TIMESTAMP,
    approved_at TIMESTAMP,
    UNIQUE (job_id, stage_number)
);

-- 4. TRANSACTIONS TABLE (M-Pesa STK Push & B2C Payout Logs)
CREATE TABLE transactions (
    transaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stage_id UUID NOT NULL REFERENCES stages(stage_id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(user_id),
    tx_type VARCHAR(20) NOT NULL CHECK (tx_type IN ('escrow_deposit', 'stage_payout', 'refund')),
    amount NUMERIC(12, 2) NOT NULL,
    phone_number VARCHAR(15) NOT NULL,
    mpesa_receipt_number VARCHAR(50) UNIQUE,
    checkout_request_id VARCHAR(100) UNIQUE,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. DISPUTES TABLE (Conflict Resolution)
CREATE TABLE disputes (
    dispute_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stage_id UUID NOT NULL REFERENCES stages(stage_id) ON DELETE CASCADE,
    raised_by UUID NOT NULL REFERENCES users(user_id),
    reason TEXT NOT NULL,
    resolution_notes TEXT,
    status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved_client', 'resolved_fundi')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP
);