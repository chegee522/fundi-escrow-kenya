import React, { useState } from 'react';
import { Shield, Phone, Lock, User, Briefcase, AlertCircle, Loader2 } from 'lucide-react';
import api from '../api';

export default function AuthScreen({ onLogin }) {
  const [isRegister, setIsRegister] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('client');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const normalizeKenyanPhone = (raw) => {
    const cleaned = raw.replace(/\s+/g, '');
    if (cleaned.startsWith('07') || cleaned.startsWith('01')) {
      return '+254' + cleaned.slice(1);
    }
    if (cleaned.startsWith('254')) {
      return '+' + cleaned;
    }
    return cleaned;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    // Fallback to DOM input values in case browser autofill skipped onChange
    const rawPhone = phone || e.target.elements.phone?.value || '';
    const rawPassword = password || e.target.elements.password?.value || '';
    const rawName = fullName || e.target.elements.fullName?.value || '';

    const formattedPhone = normalizeKenyanPhone(rawPhone);
    const endpoint = isRegister ? '/auth/register' : '/auth/login';
    const payload = isRegister
      ? {
          full_name: rawName.trim(),
          name: rawName.trim(),
          phone: formattedPhone,
          phone_number: formattedPhone,
          password: rawPassword,
          role,
        }
      : {
          phone: formattedPhone,
          phone_number: formattedPhone,
          password: rawPassword,
        };

    let responseData;

    try {
      const response = await api.post(endpoint, payload);
      responseData = response.data;
    } catch (err) {
      setLoading(false);
      if (err.response?.data?.error) {
        setError(err.response.data.error);
      } else if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else {
        setError('Could not connect to server. Confirm your backend is running on port 5000.');
      }
      return;
    }

    setLoading(false);

    const token = responseData?.token;
    const userObj = responseData?.user || {
      id: responseData?.id,
      full_name: responseData?.full_name || rawName,
      phone: responseData?.phone || responseData?.phone_number || formattedPhone,
      role: responseData?.role || role,
    };

    if (!token || !userObj?.role) {
      setError('Invalid authentication response from server.');
      return;
    }

    sessionStorage.setItem('token', token);
    sessionStorage.setItem('user', JSON.stringify(userObj));

    if (typeof onLogin === 'function') {
      onLogin(userObj);
    }
  };

  const switchTab = (registerMode) => {
    setIsRegister(registerMode);
    setError('');
  };

  return (
    <div className="min-h-[calc(100vh-80px)] flex items-center justify-center px-4 py-10 bg-slate-50">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
        {/* Top Green Header */}
        <div className="bg-emerald-800 px-6 py-8 text-center text-white">
          <div className="mx-auto mb-3 w-12 h-12 rounded-xl bg-emerald-700/80 border border-emerald-500/40 flex items-center justify-center">
            <Shield className="w-6 h-6 text-emerald-200" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Fundi Escrow Kenya</h1>
          <p className="text-xs text-emerald-100/90 mt-1">
            Staged M-Pesa Payment Protection for Clients &amp; Fundis
          </p>
        </div>

        {/* Sign In / Create Account Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 text-sm font-semibold">
          <button
            type="button"
            onClick={() => switchTab(false)}
            className={`py-3.5 text-center transition-colors ${
              !isRegister
                ? 'text-emerald-800 border-b-2 border-emerald-700 bg-white'
                : 'text-slate-500 hover:text-slate-700 bg-slate-50/60'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchTab(true)}
            className={`py-3.5 text-center transition-colors ${
              isRegister
                ? 'text-emerald-800 border-b-2 border-emerald-700 bg-white'
                : 'text-slate-500 hover:text-slate-700 bg-slate-50/60'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  name="fullName"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Kevin Mwangi"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kenyan Phone Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                name="phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0701351031 or +254701351031"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-blue-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                name="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-blue-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>
          </div>

          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Account Role
              </label>
              <div className="relative">
                <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  name="role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                >
                  <option value="client">Client (Project Owner / Hiring)</option>
                  <option value="fundi">Fundi (Artisan / Contractor)</option>
                </select>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading
              ? isRegister
                ? 'Creating Account...'
                : 'Signing In...'
              : isRegister
              ? 'Create Account'
              : 'Sign In to Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
}