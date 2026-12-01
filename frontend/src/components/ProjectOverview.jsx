import React from 'react';
import {
  ShieldCheck,
  Smartphone,
  Camera,
  MapPin,
  Scale,
  Users,
  CheckCircle2,
  ArrowRight,
  Layers,
} from 'lucide-react';

export default function ProjectOverview({ onProceedToSystem }) {
  const highlights = [
    {
      icon: Smartphone,
      title: 'Upfront M-Pesa Escrow',
      desc: 'Clients lock the full project budget via Daraja STK Push before work begins, reducing payment default risk.',
    },
    {
      icon: Camera,
      title: 'Live Camera & GPS Proof',
      desc: 'Fundis capture real-time site photos stamped with live GPS coordinates and timestamps—blocking gallery uploads.',
    },
    {
      icon: Layers,
      title: 'Milestone-Based Releases',
      desc: 'Projects split into verifiable stages so funds release incrementally only as each deliverable is approved.',
    },
    {
      icon: Scale,
      title: 'Admin Dispute Arbitration',
      desc: 'Frozen stages route directly to an Admin console with full GPS telemetry and photo audit trails.',
    },
  ];

  const roles = [
    {
      role: 'Client (Homeowner)',
      actions: 'Posts multi-stage jobs, deposits full escrow budget, inspects live photo proof, and approves stage payouts.',
    },
    {
      role: 'Fundi (Skilled Artisan)',
      actions: 'Accepts assigned contracts, locks live site GPS coordinates, snaps watermarked progress photos, and tracks payouts.',
    },
    {
      role: 'Admin (System Arbitrator)',
      actions: 'Monitors platform escrow balances, audits disputed stage evidence, and issues fair split or release rulings.',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 py-4 px-4">
      {/* Hero Summary Card */}
      <div className="bg-emerald-900 text-white rounded-3xl p-7 shadow-md space-y-4">
        <div className="inline-flex items-center gap-2 bg-emerald-800/80 border border-emerald-700 px-3 py-1 rounded-full text-xs font-semibold text-emerald-200">
          <ShieldCheck className="w-4 h-4" />
          Information Systems Project • FinTech & Service Assurance
        </div>

        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
          Fundi Escrow Kenya: Milestone-Based Digital Escrow & Site Verification System
        </h1>

        <p className="text-sm text-emerald-100 max-w-3xl leading-relaxed">
          Designed to address payment defaults and unverified workmanship in Kenya&apos;s informal construction and artisan sector by combining M-Pesa escrow locking, staged milestone payouts, and GPS-watermarked live photo evidence.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          {onProceedToSystem && (
            <button
              onClick={onProceedToSystem}
              className="inline-flex items-center gap-2 bg-white text-emerald-950 hover:bg-emerald-50 px-5 py-2.5 rounded-xl text-xs font-extrabold shadow-sm transition"
            >
              Launch Live System Console
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <span className="text-xs text-emerald-200">
            Stack: React (Vite) • Node.js/Express • PostgreSQL • M-Pesa Daraja API
          </span>
        </div>
      </div>

      {/* Problem vs Solution Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-red-700">
            The Trust Gap (Problem Statement)
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Clients risk losing upfront deposits to abandoned or substandard work, while skilled artisans (Fundis) frequently suffer delayed or withheld payments after completing repairs and installations.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            The Escrow Architecture (Solution)
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Funds are held neutrally in milestone stages. Work only starts once escrow is funded, and payouts trigger when the client verifies GPS-tagged live site photography.
          </p>
        </div>
      </div>

      {/* Core System Capabilities */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {highlights.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-sm"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                <Icon className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          );
        })}
      </div>

      {/* System Actors / Roles */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-700" />
          <h2 className="text-sm font-extrabold text-slate-900">
            System User Roles & Responsibilities
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {roles.map((r) => (
            <div key={r.role} className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                {r.role}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{r.actions}</p>
            </div>
          ))}
        </div>
      </div>

      {/* End-to-End Escrow Lifecycle Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm font-extrabold text-slate-900">
            End-to-End Escrow State Lifecycle
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold pt-1">
          <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700">1. Job Posted</span>
          <span className="text-slate-400">-&gt;</span>
          <span className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700">2. Fundi Assigned</span>
          <span className="text-slate-400">-&gt;</span>
          <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800">3. M-Pesa Escrow Locked</span>
          <span className="text-slate-400">-&gt;</span>
          <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800">4. GPS & Photo Submitted</span>
          <span className="text-slate-400">-&gt;</span>
          <span className="px-3 py-1.5 rounded-lg bg-teal-50 text-teal-800">5. Approved & Paid Out</span>
        </div>
      </div>
    </div>
  );
}