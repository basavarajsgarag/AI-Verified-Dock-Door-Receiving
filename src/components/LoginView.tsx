import React, { useState } from 'react';
import {
  AlertCircle,
  KeyRound,
  Layers,
  Lock,
  Radio,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const ApertureMark: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <path d="M16 4L5 27H11.5L16 16.5L20.5 27H27L16 4Z" fill="#0B398C" />
    <path d="M16 4L16 16.5L20.5 27H27L16 4Z" fill="#2864C7" />
    <path d="M12.2 20.5H19.8L18.2 24H13.8L12.2 20.5Z" fill="#0B398C" />
  </svg>
);

export const LoginView: React.FC = () => {
  const {
    needsInitialSetup,
    envAdminPasscodeConfigured,
    isAuthChecking,
    login,
    bootstrapAdmin,
  } = useAuth();

  const [username, setUsername] = useState(needsInitialSetup ? 'admin' : '');
  const [displayName, setDisplayName] = useState('Workspace Administrator');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Enter both username and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Administrator password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await bootstrapAdmin({
        username: (username || 'admin').trim(),
        displayName: displayName.trim() || 'Workspace Administrator',
        password,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Initial setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-[#EFF5FC] flex items-center justify-center p-4 sm:p-6">
        <div className="surface-solid rounded-2xl px-8 py-6 text-sm font-medium text-[#475569]">
          Checking workspace authentication status...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EFF5FC] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl surface-solid rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Brand & Operations Context Panel */}
        <div className="lg:col-span-5 bg-[#0B398C] text-white p-7 sm:p-8 flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-xs">
                <ApertureMark className="w-6 h-6" />
              </div>
              <div>
                <div className="text-base font-bold tracking-tight text-white">
                  Aperture Venture
                </div>
                <div className="text-xs text-[#C5DAFA]">
                  Physical AI &amp; Dock-Door Control
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-white leading-snug">
                AI-Verified Dock-Door Receiving &amp; WMS Control
              </h1>
              <p className="text-xs sm:text-[14px] text-[#DCEBFF] leading-relaxed">
                Deterministic reconciliation across UHF RFID portal antennas, infrared break-beam gates, and inbound ASN manifests.
              </p>
            </div>
          </div>

          <div className="space-y-4 pt-6 border-t border-white/15 text-xs">
            <div className="flex items-start gap-3">
              <Radio className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-white">4-Antenna Portal Telemetry</div>
                <div className="text-[#C5DAFA] mt-0.5">
                  RSSI signal grading, deduplication windows, and beam-correlated transit direction.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Layers className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-white">Manifest-to-Carton Verification</div>
                <div className="text-[#C5DAFA] mt-0.5">
                  Automated exception triage for unread, unexpected, and multi-read cartons.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-white">Role-Based Governance</div>
                <div className="text-[#C5DAFA] mt-0.5">
                  Scoped Operator, Manager, and Administrator sign-off controls before WMS commit.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Authentication Form Surface */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between bg-white space-y-6">
          <div className="space-y-5">
            {needsInitialSetup ? (
              <>
                <div className="rounded-xl border border-[#B9D3F7] bg-[#DCEBFF] px-4 py-3 text-xs text-[#0F172A] flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#0B398C] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-bold">First-Run Administrator Setup</div>
                    <p className="mt-0.5 text-[#475569] leading-relaxed">
                      Create the initial Workspace Administrator account to unlock role-based Operator, Manager, and Admin access. Once claimed, you can provision Operator and Manager accounts inside the Admin Console.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleBootstrap} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="bootstrap-username"
                        className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                      >
                        Admin Username
                      </label>
                      <input
                        id="bootstrap-username"
                        type="text"
                        autoComplete="username"
                        value={username || 'admin'}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#D6E3F3] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                        placeholder="admin"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="bootstrap-display"
                        className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                      >
                        Display Name
                      </label>
                      <input
                        id="bootstrap-display"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#D6E3F3] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                        placeholder="Workspace Administrator"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="bootstrap-password"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Password (minimum 8 characters)
                    </label>
                    <input
                      id="bootstrap-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#D6E3F3] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                      placeholder="Create a strong password"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bootstrap-confirm"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="bootstrap-confirm"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#D6E3F3] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                      placeholder="Repeat password"
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#F8C4C6] bg-[#FDECEC] px-3.5 py-2.5 text-xs text-[#B92D32] flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-[#E5484D] shrink-0" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[#0B398C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#082C6E] disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>{submitting ? 'Configuring Workspace...' : 'Create Admin Account & Sign In'}</span>
                  </button>
                </form>
              </>
            ) : (
              <>
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">
                    Sign in to Dock-Door Console
                  </h2>
                  <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                    Enter your assigned Operator, Manager, or Administrator credentials.
                    {envAdminPasscodeConfigured &&
                      ' Built-in admin sign-in uses the configured ADMIN_PASSCODE secret.'}
                  </p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Username
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#D6E3F3] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                      placeholder="e.g. admin or dock-operator"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Password
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#D6E3F3] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                      placeholder="Enter password"
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#F8C4C6] bg-[#FDECEC] px-3.5 py-2.5 text-xs text-[#B92D32] flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-[#E5484D] shrink-0" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[#0B398C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#082C6E] disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                  </button>
                </form>
              </>
            )}
          </div>

          <div className="pt-4 border-t border-[#D6E3F3] flex items-center gap-2 text-[13px] text-[#475569]">
            <UserCheck className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
            <span>
              Sessions are stored in memory only and enforce server-side role permissions.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
