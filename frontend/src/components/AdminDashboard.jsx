import React, { useState, useEffect } from 'react';
import {
  Scale,
  RefreshCw,
  AlertTriangle,
  Camera,
  FileText,
  CheckCircle2,
  RotateCcw,
  GitBranch,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import api from '../api';

const BACKEND_ORIGIN = 'http://localhost:5000';

const resolveImageUrl = (url) => {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${BACKEND_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
};

export default function AdminDashboard({ user }) {
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState(null);
  const [notesByStage, setNotesByStage] = useState({});
  const [splitStageId, setSplitStageId] = useState(null);
  const [fundiShareInput, setFundiShareInput] = useState('');
  const [submittingId, setSubmittingId] = useState(null);

  const showBanner = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6500);
  };

  const fetchDisputes = async () => {
    setLoading(true);
    try {
      const res = await api.get('/escrow/disputes');
      const list = Array.isArray(res.data) ? res.data : res.data.disputes || [];
      setDisputes(list);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to load frozen escrow disputes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDisputes();
  }, []);

  const handleResolve = async (dispute, decision) => {
    const stageId = dispute.stage_id;
    const totalAmount = Number(dispute.amount || 0);
    const hasPhoto = Boolean(dispute.proof_image_url && String(dispute.proof_image_url).trim());
    const adminNotes = (notesByStage[stageId] || '').trim();

    if (!hasPhoto && ['release_to_fundi', 'split_escrow'].includes(decision)) {
      showBanner(
        'error',
        'Photo Evidence Required: Cannot release or split funds without uploaded live camera proof.'
      );
      return;
    }

    if (!adminNotes) {
      showBanner('error', 'Please enter your Admin arbitration ruling notes before submitting.');
      return;
    }

    const payload = {
      decision,
      admin_notes: adminNotes,
    };

    if (decision === 'split_escrow') {
      const parsedShare = Number(fundiShareInput);
      if (Number.isNaN(parsedShare) || parsedShare < 0 || parsedShare > totalAmount) {
        showBanner(
          'error',
          `Enter a valid Fundi payout between KES 0 and KES ${totalAmount.toLocaleString()}.`
        );
        return;
      }
      payload.fundi_share = parsedShare;
    }

    setSubmittingId(stageId);
    try {
      const res = await api.post(`/escrow/resolve/${stageId}`, payload);
      showBanner('success', res.data.message || 'Dispute arbitrated and escrow settled.');
      setSplitStageId(null);
      setFundiShareInput('');
      fetchDisputes();
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to resolve dispute.');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Admin Dispute & Escrow Oversight
            </h1>
            <p className="text-xs text-slate-500">
              Verify uploaded live photo evidence on frozen stages before authorizing Fundi payouts or escrow splits.
            </p>
          </div>
        </div>

        <button
          onClick={fetchDisputes}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold border ${
            banner.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Frozen Escrow Disputes Container */}
      <div className="bg-red-50/40 rounded-2xl border border-red-200 p-5 space-y-4">
        <div className="flex items-center gap-2 text-red-700 font-bold text-sm">
          <AlertTriangle className="w-4 h-4" />
          <span>Frozen Escrow Disputes ({disputes.length})</span>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500">Loading frozen disputes...</p>
        ) : disputes.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            No active escrow disputes. All escrowed stages are operating normally.
          </div>
        ) : (
          disputes.map((dispute) => {
            const proofUrl = resolveImageUrl(dispute.proof_image_url);
            const hasPhoto = Boolean(proofUrl);
            const totalAmount = Number(dispute.amount || 0);
            const isSplitting = splitStageId === dispute.stage_id;
            const parsedFundi = Number(fundiShareInput || 0);
            const clientRefundPreview = Math.max(0, totalAmount - parsedFundi);

            return (
              <div
                key={dispute.stage_id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4"
              >
                {/* Top Metadata */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-red-100 text-red-700">
                        DISPUTED | STAGE {dispute.stage_number}
                      </span>
                      {hasPhoto ? (
                        <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          Photo Evidence Verified
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Missing Photo Evidence
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-extrabold text-slate-900 mt-1.5">
                      {dispute.job_title} - {dispute.title}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Client:{' '}
                      <span className="font-bold text-slate-900">
                        {dispute.client_name} ({dispute.client_phone})
                      </span>{' '}
                      | Fundi:{' '}
                      <span className="font-bold text-slate-900">
                        {dispute.fundi_name} ({dispute.fundi_phone})
                      </span>
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-extrabold text-red-700">
                      KES {totalAmount.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500">Locked in Escrow</p>
                  </div>
                </div>

                {/* Evidence + Scope Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                  {/* Left: Live Camera Progress Evidence */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <Camera className="w-3.5 h-3.5 text-emerald-700" />
                        Live Camera Progress Evidence
                      </span>
                      {hasPhoto && (
                        <a
                          href={proofUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                        >
                          Inspect Full Photo
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {hasPhoto ? (
                      <img
                        src={proofUrl}
                        alt={`Stage ${dispute.stage_number} live proof`}
                        className="w-full h-48 object-cover rounded-xl border border-slate-300 bg-white"
                      />
                    ) : (
                      <div className="h-48 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/70 flex flex-col items-center justify-center p-4 text-center">
                        <AlertTriangle className="w-6 h-6 text-amber-600 mb-1.5" />
                        <p className="text-xs font-bold text-amber-900">
                          No Live Photo Submitted Yet
                        </p>
                        <p className="text-[11px] text-amber-800 mt-1">
                          Uploaded photo evidence is required before releasing or splitting funds to the Fundi.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Right: Stage Scope & Dispute Audit Trail */}
                  <div className="space-y-2.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <FileText className="w-3.5 h-3.5 text-slate-600" />
                      Stage Scope & Dispute Audit Trail
                    </span>

                    <div className="bg-white rounded-xl border border-slate-200 p-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        AGREED STAGE SCOPE
                      </p>
                      <p className="text-xs text-slate-800 mt-1">
                        {dispute.description || 'No stage description provided.'}
                      </p>
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200 p-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        CAPTURE METADATA & DISPUTE LOG
                      </p>
                      <p className="text-xs text-slate-700 mt-1 whitespace-pre-wrap">
                        {dispute.fundi_notes || 'No audit log notes recorded.'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Mandatory Photo Verification Warning when image is missing */}
                {!hasPhoto && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-900">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Photo Evidence Verification Gate Active:</span>{' '}
                      Because no live camera evidence has been uploaded for this stage,{' '}
                      <strong>Release Payout to Fundi</strong> and <strong>Split Escrow</strong> are locked. You may refund the Client or wait for uploaded photo proof.
                    </div>
                  </div>
                )}

                {/* Admin Ruling Notes Input */}
                <div>
                  <input
                    type="text"
                    value={notesByStage[dispute.stage_id] || ''}
                    onChange={(e) =>
                      setNotesByStage((prev) => ({
                        ...prev,
                        [dispute.stage_id]: e.target.value,
                      }))
                    }
                    placeholder="Enter official Admin arbitration ruling notes (required)..."
                    className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>

                {/* Custom Split Drawer (only accessible when photo evidence exists) */}
                {isSplitting && hasPhoto && (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">
                        Custom Escrow Split Settlement (Total: KES {totalAmount.toLocaleString()})
                      </span>
                      <button
                        type="button"
                        onClick={() => setFundiShareInput(String(Math.floor(totalAmount / 2)))}
                        className="text-xs font-bold text-emerald-700 hover:underline"
                      >
                        Set 50 / 50 Split
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Payout to Fundi (KES)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={totalAmount}
                          value={fundiShareInput}
                          onChange={(e) => setFundiShareInput(e.target.value)}
                          placeholder={`0 - ${totalAmount}`}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>

                      <div className="text-xs space-y-1 bg-white p-2.5 rounded-lg border border-slate-200">
                        <p>
                          Fundi Receives:{' '}
                          <span className="font-extrabold text-emerald-700">
                            KES {parsedFundi.toLocaleString()}
                          </span>
                        </p>
                        <p>
                          Client Refund:{' '}
                          <span className="font-extrabold text-slate-900">
                            KES {clientRefundPreview.toLocaleString()}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingId === dispute.stage_id}
                        onClick={() => handleResolve(dispute, 'split_escrow')}
                        className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition"
                      >
                        Confirm Split Settlement
                      </button>
                      <button
                        type="button"
                        onClick={() => setSplitStageId(null)}
                        className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/60"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Decision Buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!hasPhoto || submittingId === dispute.stage_id}
                    onClick={() => handleResolve(dispute, 'release_to_fundi')}
                    title={
                      hasPhoto
                        ? 'Release full stage payout to Fundi'
                        : 'Requires uploaded photo evidence first'
                    }
                    className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded-xl text-xs font-bold transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Release Payout to Fundi
                  </button>

                  <button
                    type="button"
                    disabled={submittingId === dispute.stage_id}
                    onClick={() => handleResolve(dispute, 'refund_to_client')}
                    className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Refund Escrow to Client
                  </button>

                  <button
                    type="button"
                    disabled={!hasPhoto || submittingId === dispute.stage_id}
                    onClick={() => {
                      setSplitStageId(isSplitting ? null : dispute.stage_id);
                      setFundiShareInput(String(Math.floor(totalAmount / 2)));
                    }}
                    title={
                      hasPhoto
                        ? 'Split stage amount between Fundi and Client'
                        : 'Requires uploaded photo evidence first'
                    }
                    className="inline-flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed text-amber-900 border border-amber-300 px-4 py-2.5 rounded-xl text-xs font-bold transition"
                  >
                    <GitBranch className="w-4 h-4" />
                    Split Escrow
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}