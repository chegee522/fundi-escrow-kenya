# Fundi Escrow Kenya — Milestone-Based Escrow & Verification System

# Fundi Escrow Kenya — Milestone-Based Escrow & Verification System

> **Note for Lecturer / Examiner:** To evaluate the system across all three user roles, please sign in using the pre-configured demo accounts below (you can open each role in a separate browser tab simultaneously):
> * **Client Account (Kevin Mwangi):** Phone: `+254701351031` | Password: `[KM2443.]`
> * **Fundi Account (James Mwangi):** Phone: `+254754693789` | Password: `[JM2443]`
> * **Admin Account (System Arbitrator):** Phone: `[+254701875631]` | Password: `[Admin123]`

---

## 📊 Project Summary Dashboard

| Project Dimension | Details |
| :--- | :--- |
| **System Title** | Fundi Escrow Kenya |
| **Domain** | FinTech / Construction & Informal Sector Service Assurance (Kenya) |
| **Core Problem** | Payment defaults after work completion and unverified or abandoned workmanship in Kenya's informal artisan (*Jua Kali* / construction) sector |
| **Core Solution** | Upfront M-Pesa escrow locking paired with milestone-based payouts released upon GPS-tagged live camera evidence approval |
| **User Roles** | **Client** (Job Owner), **Fundi** (Artisan), **Admin** (Dispute Arbitrator) |
| **Tech Stack** | React (Vite) + Tailwind CSS • Node.js + Express • PostgreSQL • M-Pesa Daraja API |
| **Repository Contents** | `/backend` (REST API & DB Schema) • `/frontend` (Role Dashboards) • `/docs` (Proposal & Report) |

---

## 🎯 Problem Statement & Objectives

In Kenya's informal construction and repair sector, clients face high risk when paying deposits upfront without completion guarantees, while *Fundis* face delayed or withheld payments after delivering work.

**Key System Objectives:**
1. **Reduce Upfront Payment Risk:** Lock the full project budget in an escrow ledger before work commences via M-Pesa STK Push.
2. **Enforce Milestone Accountability:** Break contracts into verifiable stages (`pending_fund` → `funded` → `work_submitted` → `approved`).
3. **Mitigate Fraudulent Proof:** Require real-time browser camera capture burned with live GPS coordinates and timestamps (blocking gallery uploads).
4. **Provide Fair Arbitration:** Freeze disputed stages (`disputed`) for Admin inspection of GPS telemetry and photo evidence before releasing or refunding funds.

---

## 🏗️ System Architecture & Escrow Workflow

```text
[Client Posts Job + Milestones] 
        │
        ▼
[Fundi Accepts Job] ──► Status: ASSIGNED
        │
        ▼
[Client Deposits Full Budget via M-Pesa STK] ──► Stages: FUNDED (Escrow Locked)
        │
        ▼
[Fundi Captures Live GPS + Watermarked Photo] ──► Stage: WORK_SUBMITTED
        │
        ├──► [Client Approves] ──► Stage: APPROVED (Funds Released to Fundi)
        ├──► [Client Rejects]  ──► Returned for Rework (Funds Stay Locked)
        └──► [Dispute Raised]  ──► Stage: DISPUTED (Admin Reviews GPS & Photo)
> **A digital trust and milestone escrow platform connecting Kenyan homeowners and clients with skilled artisans (*Fundis*) through upfront M-Pesa locking, GPS-stamped live camera verification, and structured dispute resolution.**

---

## 📊 Project Summary Dashboard

| Project Dimension | Details |
| :--- | :--- |
| **System Title** | Fundi Escrow Kenya |
| **Domain** | FinTech / Construction & Informal Sector Service Assurance (Kenya) |
| **Core Problem** | Payment defaults after work completion and unverified or abandoned workmanship in Kenya's informal artisan (*Jua Kali* / construction) sector |
| **Core Solution** | Upfront M-Pesa escrow locking paired with milestone-based payouts released upon GPS-tagged live camera evidence approval |
| **User Roles** | **Client** (Job Owner), **Fundi** (Artisan), **Admin** (Dispute Arbitrator) |
| **Tech Stack** | React (Vite) + Tailwind CSS • Node.js + Express • PostgreSQL • M-Pesa Daraja API |
| **Repository Contents** | `/backend` (REST API & DB Schema) • `/frontend` (Role Dashboards) • `/docs` (Proposal & Report) |

---

## 🎯 Problem Statement & Objectives

In Kenya's informal construction and repair sector, clients face high risk when paying deposits upfront without completion guarantees, while *Fundis* face delayed or withheld payments after delivering work.

**Key System Objectives:**
1. **Reduce Upfront Payment Risk:** Lock the full project budget in an escrow ledger before work commences via M-Pesa STK Push.
2. **Enforce Milestone Accountability:** Break contracts into verifiable stages (`pending_fund` → `funded` → `work_submitted` → `approved`).
3. **Mitigate Fraudulent Proof:** Require real-time browser camera capture burned with live GPS coordinates and timestamps (blocking gallery uploads).
4. **Provide Fair Arbitration:** Freeze disputed stages (`disputed`) for Admin inspection of GPS telemetry and photo evidence before releasing or refunding funds.

---

## 🏗️ System Architecture & Escrow Workflow

```text
[Client Posts Job + Milestones] 
        │
        ▼
[Fundi Accepts Job] ──► Status: ASSIGNED
        │
        ▼
[Client Deposits Full Budget via M-Pesa STK] ──► Stages: FUNDED (Escrow Locked)
        │
        ▼
[Fundi Captures Live GPS + Watermarked Photo] ──► Stage: WORK_SUBMITTED
        │
        ├──► [Client Approves] ──► Stage: APPROVED (Funds Released to Fundi)
        ├──► [Client Rejects]  ──► Returned for Rework (Funds Stay Locked)
        └──► [Dispute Raised]  ──► Stage: DISPUTED (Admin Reviews GPS & Photo)