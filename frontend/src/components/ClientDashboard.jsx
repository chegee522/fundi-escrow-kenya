import React, { useState, useEffect } from 'react';
import {
  PlusCircle,
  ShieldCheck,
  Smartphone,
  Zap,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  Ban,
  Camera,
  ExternalLink,
  RefreshCw,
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

export default function ClientDashboard({ user }) {
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [stages, setStages] = useState([]);
  const [banner, setBanner] = useState(null);
  const [loading, setLoading] = useState(false);

  // Full Job Escrow Deposit State
  const [mpesaPhone, setMpesaPhone] = useState(user?.phone_number || '');
  const [depositingFull, setDepositingFull] = useState(false);

  // New Job Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [fundiPhone, setFundiPhone] = useState('');
  const [newStages, setNewStages] = useState([
    { title: 'Materials & Site Prep', description: '', amount: '' },
  ]);

  const showBanner = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6500);
  };

  const fetchJobs = async () => {
    try {
      const res = await api.get('/jobs');
      const list = Array.isArray(res.data) ? res.data : res.data.jobs || [];
      setJobs(list);
      if (list.length > 0 && !selectedJobId) {
        setSelectedJobId(list[0].job_id);
      }
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to load jobs.');
    }
  };

  const fetchJobDetails = async (jobId) => {
    if (!jobId) return;
    setLoading(true);
    try {
      const res = await api.get(`/jobs/${jobId}`);
      setSelectedJob(res.data.job || res.data);
      setStages(res.data.stages || []);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to load job details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  useEffect(() => {
    if (selectedJobId) {
      fetchJobDetails(selectedJobId);
    }
  }, [selectedJobId]);

  const handleCreateJob = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/jobs', {
        title,
        location,
        description,
        fundi_phone: fundiPhone,
        stages: newStages,
      });
      showBanner('success', res.data.message);
      setShowCreateModal(false);
      setTitle('');
      setLocation('');
      setDescription('');
      setFundiPhone('');
      setNewStages([{ title: 'Materials & Site Prep', description: '', amount: '' }]);
      await fetchJobs();
      if (res.data.job?.job_id) {
        setSelectedJobId(res.data.job.job_id);
        fetchJobDetails(res.data.job.job_id);
      }
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to create job.');
    }
  };

  // Full Job Escrow Deposit via M-Pesa STK Push
  const handleFullJobStkPush = async () => {
    if (!selectedJob) return;
    setDepositingFull(true);
    try {
      const res = await api.post(`/mpesa/job/${selectedJob.job_id}/stkpush`, {
        phone_number: mpesaPhone,
      });
      showBanner('success', res.data.message);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to initiate full escrow STK Push.');
    } finally {
      setDepositingFull(false);
    }
  };

  // Instant Full Job Escrow Deposit
  const handleFullJobSimulate = async () => {
    if (!selectedJob) return;
    setDepositingFull(true);
    try {
      const res = await api.post(`/mpesa/job/${selectedJob.job_id}/simulate`);
      showBanner('success', res.data.message);
      fetchJobs();
      fetchJobDetails(selectedJob.job_id);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to lock full job escrow deposit.');
    } finally {
      setDepositingFull(false);
    }
  };

  // Approve stage -> automatically releases escrowed funds to Fundi
  const handleApproveStage = async (stage) => {
    try {
      const res = await api.post(`/escrow/approve/${stage.stage_id}`);
      showBanner('success', res.data.message);
      fetchJobs();
      fetchJobDetails(selectedJobId);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to approve stage.');
    }
  };

  // Reject stage -> keeps funds locked in escrow and returns stage to Fundi for rework
  const handleRejectStage = async (stage) => {
    const reason = window.prompt('Enter rework instructions for the Fundi:');
    if (!reason || !reason.trim()) return;
    try {
      const res = await api.post(`/escrow/reject/${stage.stage_id}`, { reason: reason.trim() });
      showBanner('success', res.data.message);
      fetchJobDetails(selectedJobId);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to request rework.');
    }
  };

  // Raise Dispute -> freezes stage for Admin review
  const handleRaiseDispute = async (stage) => {
    const reason = window.prompt('Describe the dispute issue for Admin review:');
    if (!reason || !reason.trim()) return;
    try {
      const res = await api.post(`/escrow/dispute/${stage.stage_id}`, { reason: reason.trim() });
      showBanner('success', res.data.message);
      fetchJobs();
      fetchJobDetails(selectedJobId);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to raise dispute.');
    }
  };

  // Terminate Job
  const handleTerminateJob = async () => {
    if (!selectedJob) return;
    const reason = window.prompt(
      'Terminate this job? Already-approved stages stay paid to the Fundi, unfunded stages are cancelled, and any active escrowed stage goes to Admin review.\n\nEnter termination reason:'
    );
    if (!reason || !reason.trim()) return;
    try {
      const res = await api.post(`/jobs/${selectedJob.job_id}/terminate`, { reason: reason.trim() });
      showBanner('success', res.data.message);
      fetchJobs();
      fetchJobDetails(selectedJob.job_id);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to terminate job.');
    }
  };

  const unfundedStages = stages.filter((s) => s.status === 'pending_fund');
  const unfundedTotal = unfundedStages.reduce((sum, s) => sum + Number(s.amount || 0), 0);
  const fullContractTotal = stages.reduce((sum, s) => sum + Number(s.amount || 0), 0);

  return (
    <div className="space-y-5">
      {/* Top Client Header */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-slate-900">
            Client Escrow Dashboard | {user?.full_name}
          </h1>
          <p className="text-xs text-slate-500">
            Deposit the full job budget into escrow upfront, inspect live photo proof per stage, and approve automatic fund releases.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              fetchJobs();
              if (selectedJobId) fetchJobDetails(selectedJobId);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition"
          >
            <PlusCircle className="w-4 h-4" />
            Post New Escrow Job
          </button>
        </div>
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

      {/* Job Selector Tabs */}
      {jobs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {jobs.map((job) => (
            <button
              key={job.job_id}
              onClick={() => setSelectedJobId(job.job_id)}
              className={`px-4 py-2 rounded-full text-xs font-bold border transition ${
                selectedJobId === job.job_id
                  ? 'bg-emerald-800 text-white border-emerald-800'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
              }`}
            >
              {job.title} ({job.status})
            </button>
          ))}
        </div>
      )}

      {/* Active Job Workspace */}
      {selectedJob && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-5">
          {/* Job Header & Escrow Balance */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold text-slate-900">{selectedJob.title}</h2>
                <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                  {selectedJob.status}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {selectedJob.location} | Assigned Fundi:{' '}
                <span className="font-bold text-slate-800">
                  {selectedJob.fundi_name
                    ? `${selectedJob.fundi_name} (${selectedJob.fundi_phone})`
                    : 'Awaiting Fundi acceptance'}
                </span>
              </p>
              <p className="text-xs text-slate-500 max-w-2xl">{selectedJob.description}</p>
            </div>

            <div className="flex flex-col items-end gap-2">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-right">
                <p className="text-[11px] font-bold text-emerald-700 flex items-center justify-end gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  LOCKED IN ESCROW
                </p>
                <p className="text-xl font-extrabold text-emerald-900">
                  KES {Number(selectedJob.escrow_balance || 0).toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-500">
                  Total Job Budget: KES {fullContractTotal.toLocaleString()}
                </p>
              </div>

              {!['completed', 'cancelled'].includes(selectedJob.status) && (
                <button
                  onClick={handleTerminateJob}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-xl transition"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Terminate Job
                </button>
              )}
            </div>
          </div>

          {/* FULL JOB UPFRONT ESCROW DEPOSIT BOX (Shown whenever any stage is still unfunded) */}
          {unfundedTotal > 0 && !['cancelled', 'completed'].includes(selectedJob.status) && (
            <div className="bg-emerald-50/70 border border-emerald-300 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-emerald-950">
                    Deposit Full Job Amount Into Escrow (KES {unfundedTotal.toLocaleString()})
                  </h3>
                  <p className="text-xs text-emerald-800">
                    Lock the full budget upfront so the Fundi can start work across all {unfundedStages.length} milestone(s). Funds only release to the Fundi when you approve their evidence.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={mpesaPhone}
                  onChange={(e) => setMpesaPhone(e.target.value)}
                  placeholder="M-Pesa Phone (e.g. 0712345678)"
                  className="px-3.5 py-2 text-xs border border-emerald-300 rounded-xl bg-white w-52"
                />

                <button
                  type="button"
                  disabled={depositingFull || !selectedJob.fundi_id}
                  onClick={handleFullJobStkPush}
                  className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white px-4 py-2 rounded-xl text-xs font-bold transition"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Deposit KES {unfundedTotal.toLocaleString()} via M-Pesa STK
                </button>

                <button
                  type="button"
                  disabled={depositingFull || !selectedJob.fundi_id}
                  onClick={handleFullJobSimulate}
                  className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white px-4 py-2 rounded-xl text-xs font-bold transition"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Instant Full Escrow Deposit (Demo)
                </button>
              </div>
            </div>
          )}

          {/* Milestone Stages List */}
          {loading ? (
            <p className="text-xs text-slate-500">Loading milestones...</p>
          ) : (
            <div className="space-y-3">
              {stages.map((stage) => {
                const proofUrl = resolveImageUrl(stage.proof_image_url);

                return (
                  <div
                    key={stage.stage_id}
                    className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          Stage {stage.stage_number}: {stage.title}
                        </span>
                        <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {stage.status.replace('_', ' ')}
                        </span>
                      </div>
                      <span className="text-sm font-extrabold text-slate-900">
                        KES {Number(stage.amount).toLocaleString()}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">{stage.description}</p>

                    {stage.fundi_notes && (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-700 whitespace-pre-wrap">
                        {stage.fundi_notes}
                      </div>
                    )}

                    {/* Live Photo Evidence submitted by Fundi */}
                    {proofUrl && (
                      <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900">
                            <Camera className="w-3.5 h-3.5" />
                            Submitted Live Camera Proof
                          </span>
                          <a
                            href={proofUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                          >
                            Inspect Full Photo
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                        <img
                          src={proofUrl}
                          alt={`Stage ${stage.stage_number} proof`}
                          className="w-full max-h-60 object-cover rounded-lg border border-blue-200"
                        />
                      </div>
                    )}

                    {/* Stage Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {stage.status === 'work_submitted' && (
                        <>
                          <button
                            onClick={() => handleApproveStage(stage)}
                            className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-xl text-xs font-bold transition"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Approve & Release KES {Number(stage.amount).toLocaleString()} to Fundi
                          </button>

                          <button
                            onClick={() => handleRejectStage(stage)}
                            className="inline-flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 px-3.5 py-2 rounded-xl text-xs font-bold transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Request Rework
                          </button>
                        </>
                      )}

                      {['funded', 'work_submitted'].includes(stage.status) && (
                        <button
                          onClick={() => handleRaiseDispute(stage)}
                          className="inline-flex items-center gap-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3.5 py-2 rounded-xl text-xs font-semibold transition"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Freeze / Dispute
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Post New Job Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleCreateJob}
            className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-extrabold text-slate-900">Post New Escrow Job</h3>

            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Job Title (e.g. Kitchen Wiring Installation)"
              className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <input
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Site Location (e.g. Thika, Kiambu)"
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl"
              />
              <input
                value={fundiPhone}
                onChange={(e) => setFundiPhone(e.target.value)}
                placeholder="Fundi Phone (optional)"
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl"
              />
            </div>

            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Overall project scope & expectations..."
              className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl"
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Milestone Stages</span>
                <button
                  type="button"
                  onClick={() =>
                    setNewStages((prev) => [
                      ...prev,
                      { title: `Stage ${prev.length + 1}`, description: '', amount: '' },
                    ])
                  }
                  className="text-xs font-bold text-emerald-700 hover:underline"
                >
                  + Add Stage
                </button>
              </div>

              {newStages.map((st, idx) => (
                <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      required
                      value={st.title}
                      onChange={(e) => {
                        const copy = [...newStages];
                        copy[idx].title = e.target.value;
                        setNewStages(copy);
                      }}
                      placeholder="Stage Title"
                      className="col-span-2 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <input
                      required
                      type="number"
                      min="1"
                      value={st.amount}
                      onChange={(e) => {
                        const copy = [...newStages];
                        copy[idx].amount = e.target.value;
                        setNewStages(copy);
                      }}
                      placeholder="KES Amount"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <input
                    value={st.description}
                    onChange={(e) => {
                      const copy = [...newStages];
                      copy[idx].description = e.target.value;
                      setNewStages(copy);
                    }}
                    placeholder="Stage deliverable requirements..."
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2 rounded-xl text-xs font-bold"
              >
                Create Job
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}