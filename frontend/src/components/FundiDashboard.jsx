import React, { useState, useEffect, useRef } from 'react';
import {
  Briefcase,
  MapPin,
  Camera,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Navigation,
  RefreshCw,
  UploadCloud,
  ShieldCheck,
  FileText,
  ExternalLink,
  X,
  Lock,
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

const STAGE_STYLES = {
  pending_fund: {
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    border: 'border-slate-200 hover:border-amber-400',
    label: 'PENDING FUND',
  },
  funded: {
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    border: 'border-emerald-300 hover:border-emerald-500',
    label: 'FUNDED | READY FOR WORK',
  },
  work_submitted: {
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    border: 'border-blue-200 hover:border-blue-400',
    label: 'WORK SUBMITTED | IN REVIEW',
  },
  approved: {
    badge: 'bg-teal-100 text-teal-800 border-teal-200',
    border: 'border-teal-200',
    label: 'APPROVED | PAID OUT',
  },
  disputed: {
    badge: 'bg-red-100 text-red-700 border-red-200',
    border: 'border-red-300',
    label: 'DISPUTED | FROZEN',
  },
  cancelled: {
    badge: 'bg-zinc-200 text-zinc-600 border-zinc-300',
    border: 'border-zinc-200',
    label: 'CANCELLED',
  },
};

export default function FundiDashboard({ user }) {
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [stages, setStages] = useState([]);
  const [expandedStageId, setExpandedStageId] = useState(null);
  const [banner, setBanner] = useState(null);
  const [loading, setLoading] = useState(false);

  // Live GPS Telemetry State
  const [gps, setGps] = useState({
    lat: null,
    lng: null,
    accuracy: null,
    timestamp: null,
    status: 'idle', // 'idle' | 'locating' | 'locked' | 'error'
    error: null,
  });

  // Live Camera & Evidence State per Stage
  const [activeCameraStageId, setActiveCameraStageId] = useState(null);
  const [capturedPhotos, setCapturedPhotos] = useState({}); // { [stageId]: { blob, previewUrl, gpsText } }
  const [stageNotes, setStageNotes] = useState({}); // { [stageId]: string }
  const [submittingStageId, setSubmittingStageId] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const showBanner = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6500);
  };

  // Acquire live GPS coordinates from device
  const refreshGpsLocation = () => {
    if (!navigator.geolocation) {
      setGps((prev) => ({
        ...prev,
        status: 'error',
        error: 'Geolocation is not supported by this browser.',
      }));
      return;
    }

    setGps((prev) => ({ ...prev, status: 'locating', error: null }));

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
          timestamp: new Date().toLocaleTimeString(),
          status: 'locked',
          error: null,
        });
      },
      (err) => {
        setGps((prev) => ({
          ...prev,
          status: 'error',
          error:
            err.code === 1
              ? 'Location permission denied. Allow location access in browser settings to stamp GPS proof.'
              : 'Unable to acquire GPS fix. Ensure device location services are enabled.',
        }));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setActiveCameraStageId(null);
  };

  const startLiveCamera = async (stageId) => {
    stopCamera();
    refreshGpsLocation();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setActiveCameraStageId(stageId);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch (err) {
      showBanner(
        'error',
        'Camera access blocked or unavailable. Please allow camera permissions in your browser.'
      );
    }
  };

  // Capture photo frame + burn GPS & timestamp watermark onto canvas
  const captureWatermarkedPhoto = (stage) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, width, height);

    // Bottom dark watermark bar
    const barHeight = Math.max(54, Math.round(height * 0.09));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(0, height - barHeight, width, barHeight);

    const gpsLabel =
      gps.lat !== null && gps.lng !== null
        ? `GPS: ${gps.lat}, ${gps.lng} (+/-${gps.accuracy}m)`
        : 'GPS: Acquiring coordinates';
    const timeLabel = new Date().toLocaleString();
    const fundiLabel = `${user?.full_name || 'Fundi'} | Stage ${stage.stage_number}: ${stage.title}`;

    ctx.fillStyle = '#34d399';
    ctx.font = `bold ${Math.max(14, Math.round(barHeight * 0.32))}px sans-serif`;
    ctx.fillText(`FUNDI ESCROW VERIFIED LIVE PROOF | ${gpsLabel}`, 16, height - barHeight + barHeight * 0.42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `${Math.max(12, Math.round(barHeight * 0.27))}px sans-serif`;
    ctx.fillText(`${fundiLabel} | ${timeLabel}`, 16, height - barHeight + barHeight * 0.8);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const previewUrl = URL.createObjectURL(blob);
        setCapturedPhotos((prev) => ({
          ...prev,
          [stage.stage_id]: {
            blob,
            previewUrl,
            gpsText: gpsLabel,
          },
        }));
        stopCamera();
        showBanner('success', `Live photo captured for Stage ${stage.stage_number} with GPS watermark.`);
      },
      'image/jpeg',
      0.9
    );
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
      const jobData = res.data.job || res.data;
      const stageList = res.data.stages || res.data.job?.stages || [];
      setSelectedJob(jobData);
      setStages(stageList);

      // Automatically expand the first funded stage, or Stage 1 so the workspace is immediately interactive
      if (stageList.length > 0) {
        const defaultStage =
          stageList.find((s) => s.status === 'funded') || stageList[0];
        setExpandedStageId((prev) => prev || defaultStage.stage_id);
      }
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to load job stages.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
    refreshGpsLocation();
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (selectedJobId) {
      fetchJobDetails(selectedJobId);
    }
  }, [selectedJobId]);

  const handleAcceptJob = async (jobId) => {
    try {
      const res = await api.post(`/jobs/${jobId}/accept`);
      showBanner('success', res.data.message);
      fetchJobs();
      fetchJobDetails(jobId);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to accept job.');
    }
  };

  const handleToggleStage = (stageId) => {
    refreshGpsLocation();
    setExpandedStageId((prev) => (prev === stageId ? null : stageId));
  };

  // Submit captured live photo + GPS telemetry to backend
  const handleSubmitEvidence = async (stage) => {
    const capture = capturedPhotos[stage.stage_id];
    if (!capture?.blob) {
      showBanner('error', 'Please capture a live camera photo first before submitting.');
      return;
    }

    setSubmittingStageId(stage.stage_id);
    try {
      const formData = new FormData();
      formData.append('proof_image', capture.blob, `stage_${stage.stage_number}_live.jpg`);

      const gpsSuffix =
        gps.lat !== null && gps.lng !== null
          ? ` [GPS: ${gps.lat}, ${gps.lng} +/-${gps.accuracy}m]`
          : '';
      const userNote = (stageNotes[stage.stage_id] || '').trim();
      formData.append(
        'fundi_notes',
        `${userNote || `Stage ${stage.stage_number} live site completion proof.`}${gpsSuffix}`
      );

      if (gps.lat !== null && gps.lng !== null) {
        formData.append('latitude', String(gps.lat));
        formData.append('longitude', String(gps.lng));
      }

      const res = await api.post(`/stages/${stage.stage_id}/submit-work`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      showBanner(
        'success',
        res.data.message || `Stage ${stage.stage_number} live evidence submitted for Client review!`
      );
      setCapturedPhotos((prev) => {
        const copy = { ...prev };
        delete copy[stage.stage_id];
        return copy;
      });
      fetchJobs();
      fetchJobDetails(selectedJobId);
    } catch (err) {
      showBanner(
        'error',
        err.response?.data?.message || 'Failed to submit stage proof. Ensure stage is FUNDED.'
      );
    } finally {
      setSubmittingStageId(null);
    }
  };

  const handleRaiseDispute = async (stageId) => {
    const reason = window.prompt(
      'Describe why you are raising a dispute on this funded stage (e.g., Client unresponsive after completion):'
    );
    if (!reason || !reason.trim()) return;

    try {
      const res = await api.post(`/escrow/dispute/${stageId}`, { reason: reason.trim() });
      showBanner('success', res.data.message);
      fetchJobs();
      fetchJobDetails(selectedJobId);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to raise dispute.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Board Header + Live GPS Status Pill */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Fundi Work & Interactive Stage Console
            </h1>
            <p className="text-xs text-slate-500">
              Click any stage below to inspect requirements, verify your live GPS coordinates, and capture live camera proof.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
              gps.status === 'locked'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : gps.status === 'error'
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            {gps.status === 'locked'
              ? `GPS Locked: ${gps.lat}, ${gps.lng}`
              : gps.status === 'locating'
              ? 'Acquiring GPS...'
              : 'GPS Unavailable'}
          </div>

          <button
            onClick={() => {
              refreshGpsLocation();
              fetchJobs();
              if (selectedJobId) fetchJobDetails(selectedJobId);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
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

      {/* Job Selector Pills */}
      {jobs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {jobs.map((job) => {
            const isAssignedToMe = String(job.fundi_id) === String(user?.user_id || user?.id);
            return (
              <button
                key={job.job_id}
                onClick={() => {
                  stopCamera();
                  setExpandedStageId(null);
                  setSelectedJobId(job.job_id);
                }}
                className={`px-4 py-2 rounded-full text-xs font-bold border transition ${
                  selectedJobId === job.job_id
                    ? 'bg-emerald-800 text-white border-emerald-800 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                }`}
              >
                {isAssignedToMe ? `Assigned: ${job.title}` : `Open Job: ${job.title}`}
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Job Details & Interactive Stages */}
      {selectedJob ? (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-5">
          {/* Job Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold text-slate-900">{selectedJob.title}</h2>
                <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {selectedJob.status}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                <span className="font-semibold text-slate-800">{selectedJob.location}</span>
                {selectedJob.description ? ` | ${selectedJob.description}` : ''}
              </p>
              <p className="text-xs text-slate-500">
                Client:{' '}
                <span className="font-bold text-slate-800">
                  {selectedJob.client_name} ({selectedJob.client_phone})
                </span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              {selectedJob.status === 'open' && !selectedJob.fundi_id && (
                <button
                  onClick={() => handleAcceptJob(selectedJob.job_id)}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm transition"
                >
                  Accept This Job
                </button>
              )}

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-right">
                <p className="text-[11px] font-semibold text-emerald-700 flex items-center justify-end gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Secured in Escrow
                </p>
                <p className="text-lg font-extrabold text-emerald-900">
                  KES {Number(selectedJob.escrow_balance || 0).toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-500">
                  Total Contract: KES {Number(selectedJob.total_budget || 0).toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Clickable Milestone Stages */}
          {loading ? (
            <p className="text-xs text-slate-500">Loading stages...</p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Project Milestones ({stages.length}) - Click any stage to open GPS & Evidence Console
                </span>
              </div>

              {stages.map((stage) => {
                const isExpanded = expandedStageId === stage.stage_id;
                const style = STAGE_STYLES[stage.status] || STAGE_STYLES.pending_fund;
                const isFunded = stage.status === 'funded';
                const capture = capturedPhotos[stage.stage_id];
                const existingProofUrl = resolveImageUrl(stage.proof_image_url);

                return (
                  <div
                    key={stage.stage_id}
                    className={`rounded-2xl border transition-all overflow-hidden ${style.border} ${
                      isExpanded ? 'bg-slate-50/80 shadow-sm' : 'bg-white'
                    }`}
                  >
                    {/* Clickable Stage Header Bar */}
                    <button
                      type="button"
                      onClick={() => handleToggleStage(stage.stage_id)}
                      className="w-full text-left px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                          {stage.stage_number}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold uppercase text-slate-400">
                              STAGE {stage.stage_number}
                            </span>
                            <span className="text-sm font-bold text-slate-900">{stage.title}</span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${style.badge}`}
                            >
                              {style.label}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                            {stage.description || 'Click to view stage requirements, GPS coordinates & camera bar'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-sm font-extrabold text-slate-900">
                          KES {Number(stage.amount).toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                          {isExpanded ? 'Hide Console' : 'Open Stage'}
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </span>
                      </div>
                    </button>

                    {/* Expanded Interactive Stage Workspace */}
                    {isExpanded && (
                      <div className="px-4 pb-5 pt-2 border-t border-slate-200/80 space-y-4">
                        {/* Grid: Stage Requirements + Live GPS Coordinates */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {/* Box 1: Stage Requirements & Scope */}
                          <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wide">
                                <FileText className="w-3.5 h-3.5 text-emerald-700" />
                                Stage Requirements & Scope
                              </span>
                              <span className="text-[11px] font-bold text-emerald-700">
                                Payout: KES {Number(stage.amount).toLocaleString()}
                              </span>
                            </div>

                            <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                              {stage.description ||
                                'Complete the milestone work according to the client specifications and capture live site photo evidence.'}
                            </p>

                            {stage.fundi_notes && (
                              <div className="text-[11px] text-slate-600 bg-amber-50/70 border border-amber-200 rounded-lg p-2.5 whitespace-pre-wrap">
                                <span className="font-bold text-amber-900 block mb-0.5">
                                  Stage Audit & Notes:
                                </span>
                                {stage.fundi_notes}
                              </div>
                            )}
                          </div>

                          {/* Box 2: Live Site GPS Coordinates */}
                          <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wide">
                                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                                Live Site GPS Coordinates
                              </span>
                              <button
                                type="button"
                                onClick={refreshGpsLocation}
                                className="text-[11px] font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Refresh GPS
                              </button>
                            </div>

                            {gps.status === 'locked' ? (
                              <div className="space-y-2">
                                <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                                  <div>
                                    <p className="text-[10px] uppercase font-bold text-slate-400">
                                      Latitude
                                    </p>
                                    <p className="text-xs font-extrabold text-slate-900">
                                      {gps.lat}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] uppercase font-bold text-slate-400">
                                      Longitude
                                    </p>
                                    <p className="text-xs font-extrabold text-slate-900">
                                      {gps.lng}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] uppercase font-bold text-slate-400">
                                      Accuracy
                                    </p>
                                    <p className="text-xs font-extrabold text-emerald-700">
                                      +/-{gps.accuracy}m
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-slate-500">
                                  <span>Last fix: {gps.timestamp}</span>
                                  <a
                                    href={`https://www.google.com/maps?q=${gps.lat},${gps.lng}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                                  >
                                    Verify Pin on Map
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              </div>
                            ) : (
                              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
                                {gps.status === 'locating'
                                  ? 'Acquiring satellite / network GPS fix...'
                                  : gps.error || 'Click Refresh GPS to lock your coordinates.'}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Box 3: Photo Evidence Upload / Live Camera Bar (Always Rendered Inside Clicked Stage) */}
                        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 uppercase tracking-wide">
                              <Camera className="w-4 h-4 text-emerald-700" />
                              Live Photo Evidence Bar (Stage {stage.stage_number})
                            </span>

                            {isFunded ? (
                              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                                Escrow Locked | Live Capture Active
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200 inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                {stage.status === 'pending_fund'
                                  ? 'Awaiting Client Escrow Deposit to Unlock Submit'
                                  : `Stage Status: ${stage.status.replace('_', ' ').toUpperCase()}`}
                              </span>
                            )}
                          </div>

                          {/* Previously Submitted Photo (if already submitted/approved/disputed) */}
                          {existingProofUrl && (
                            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-700">
                                  Submitted Stage Photo on Record
                                </span>
                                <a
                                  href={existingProofUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                                >
                                  Open Full Image
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </div>
                              <img
                                src={existingProofUrl}
                                alt={`Stage ${stage.stage_number} evidence`}
                                className="w-full max-h-56 object-cover rounded-lg border border-slate-200"
                              />
                            </div>
                          )}

                          {/* Live Camera Video Stream */}
                          {activeCameraStageId === stage.stage_id && (
                            <div className="space-y-2.5 bg-slate-900 p-3 rounded-xl">
                              <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                className="w-full max-h-72 object-cover rounded-lg bg-black"
                              />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] text-emerald-300 font-medium">
                                  {gps.lat !== null
                                    ? `Will stamp GPS: ${gps.lat}, ${gps.lng}`
                                    : 'Acquiring GPS stamp...'}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => captureWatermarkedPhoto(stage)}
                                    className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 px-4 py-2 rounded-lg text-xs font-extrabold transition"
                                  >
                                    <Camera className="w-4 h-4" />
                                    Snap Watermarked Photo
                                  </button>
                                  <button
                                    type="button"
                                    onClick={stopCamera}
                                    className="inline-flex items-center gap-1 bg-slate-700 hover:bg-slate-600 text-white px-3 py-2 rounded-lg text-xs font-semibold"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Newly Captured Watermarked Photo Preview */}
                          {capture?.previewUrl && (
                            <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-emerald-900">
                                  Ready to Upload | {capture.gpsText}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => startLiveCamera(stage.stage_id)}
                                  className="text-xs font-semibold text-emerald-700 hover:underline"
                                >
                                  Retake Photo
                                </button>
                              </div>
                              <img
                                src={capture.previewUrl}
                                alt="Captured live proof"
                                className="w-full max-h-60 object-cover rounded-lg border border-emerald-300"
                              />
                            </div>
                          )}

                          {/* Work Notes + Action Bar */}
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                            <input
                              type="text"
                              disabled={!isFunded}
                              value={stageNotes[stage.stage_id] || ''}
                              onChange={(e) =>
                                setStageNotes((prev) => ({
                                  ...prev,
                                  [stage.stage_id]: e.target.value,
                                }))
                              }
                              placeholder={
                                isFunded
                                  ? 'Add completion notes for the Client (e.g., all conduits & cables tested)...'
                                  : 'Notes & photo submission unlock automatically once Client funds this stage'
                              }
                              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl disabled:bg-slate-100 disabled:text-slate-400"
                            />

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={!isFunded}
                                onClick={() => startLiveCamera(stage.stage_id)}
                                className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                {capture ? 'Retake Live Photo' : 'Open Live Camera'}
                              </button>

                              <button
                                type="button"
                                disabled={!isFunded || !capture || submittingStageId === stage.stage_id}
                                onClick={() => handleSubmitEvidence(stage)}
                                className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400 text-white px-4 py-2 rounded-xl text-xs font-bold transition"
                              >
                                <UploadCloud className="w-3.5 h-3.5" />
                                {submittingStageId === stage.stage_id
                                  ? 'Uploading Proof...'
                                  : 'Submit Photo Evidence'}
                              </button>

                              {['funded', 'work_submitted'].includes(stage.status) && (
                                <button
                                  type="button"
                                  onClick={() => handleRaiseDispute(stage.stage_id)}
                                  className="inline-flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-2 rounded-xl text-xs font-semibold transition"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Dispute
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          No jobs assigned or available yet. Click <strong>Refresh</strong> above to check for newly posted jobs.
        </div>
      )}

      {/* Hidden canvas used to burn GPS & timestamp watermark onto live camera snapshots */}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}