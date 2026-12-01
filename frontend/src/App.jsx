import React, { useState } from 'react';
import { ShieldCheck, LogOut, FileText, LayoutDashboard } from 'lucide-react';
import AuthScreen from './components/AuthScreen';
import ClientDashboard from './components/ClientDashboard';
import FundiDashboard from './components/FundiDashboard';
import AdminDashboard from './components/AdminDashboard';
import ProjectOverview from './components/ProjectOverview';

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = sessionStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });

  const [showOverview, setShowOverview] = useState(!user);

  const handleLogin = (userData, token) => {
    sessionStorage.setItem('user', JSON.stringify(userData));
    if (token) {
      sessionStorage.setItem('token', token);
    }
    setUser(userData);
    setShowOverview(false);
  };

  const handleLogout = () => {
    sessionStorage.removeItem('user');
    sessionStorage.removeItem('token');
    setUser(null);
    setShowOverview(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="bg-emerald-950 text-white border-b border-emerald-900 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-800 border border-emerald-700 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
            </div>
            <div>
              <span className="text-sm font-extrabold tracking-tight block leading-none">
                Fundi Escrow Kenya
              </span>
              <span className="text-[11px] text-emerald-300">
                Milestone Escrow &amp; Site Verification
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setShowOverview(!showOverview)}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 border border-emerald-700 text-white transition"
            >
              {showOverview ? (
                <>
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  {user ? 'Back to My Dashboard' : 'Open Login / Console'}
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  Project Summary
                </>
              )}
            </button>

            {user && (
              <>
                <span className="hidden sm:inline-block text-xs text-emerald-200 px-2">
                  {user.full_name} ({user.role})
                </span>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-600 text-white transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Logout
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        {showOverview ? (
          <ProjectOverview onProceedToSystem={() => setShowOverview(false)} />
        ) : !user ? (
          <AuthScreen onLogin={handleLogin} />
        ) : user.role === 'client' ? (
          <ClientDashboard user={user} onLogout={handleLogout} />
        ) : user.role === 'fundi' ? (
          <FundiDashboard user={user} onLogout={handleLogout} />
        ) : user.role === 'admin' ? (
          <AdminDashboard user={user} onLogout={handleLogout} />
        ) : (
          <AuthScreen onLogin={handleLogin} />
        )}
      </main>
    </div>
  );
}