import React, { useState } from 'react';
import { AlertCircle, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useAppearance } from '../context/AppearanceContext';
import { useAuth } from '../context/AuthContext';
import { formatBrandTagline } from '../engine/appearanceSettings';

const ApertureMark: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <path d="M16 4L5 27H11.5L16 16.5L20.5 27H27L16 4Z" fill="var(--ws-brand-primary, #0B398C)" />
    <path d="M16 4L16 16.5L20.5 27H27L16 4Z" fill="var(--ws-brand-secondary, #2864C7)" />
    <path d="M12.2 20.5H19.8L18.2 24H13.8L12.2 20.5Z" fill="var(--ws-brand-primary, #0B398C)" />
  </svg>
);

export const LoginView: React.FC = () => {
  const { appearance } = useAppearance();
  const {
    needsInitialSetup,
    envAdminPasscodeConfigured,
    isAuthChecking,
    login,
    bootstrapAdmin,
  } = useAuth();
  const branding = appearance.branding;
  const companyTitle = branding.companyName.trim() || 'Aperture Studio';
  const brandTagline = formatBrandTagline(branding) || 'Dock-Door Receiving';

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
      setError('Password must be at least 8 characters.');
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
        <div className="surface-solid rounded-2xl px-6 py-5 text-sm font-medium text-[#475569]">
          Checking session...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EFF5FC] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md surface-solid rounded-2xl p-6 sm:p-8 space-y-6">
        {/* Compact Brand Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EFF5FC] border border-[#D6E3F3] flex items-center justify-center shrink-0 overflow-hidden">
            {branding.companyLogoDataUrl ? (
              <img
                src={branding.companyLogoDataUrl}
                alt={`${companyTitle} logo`}
                className="w-7 h-7 object-contain"
              />
            ) : (
              <ApertureMark className="w-6 h-6" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-[#0F172A] truncate">
              {companyTitle}
            </h1>
            <p className="text-xs text-[#475569] truncate">
              {brandTagline}
            </p>
          </div>
        </div>

        {needsInitialSetup ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#B9D3F7] bg-[#DCEBFF] px-3.5 py-2.5 text-xs text-[#0F172A] flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#0B398C] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold">Initial Admin Setup</div>
                <p className="mt-0.5 text-[#475569]">
                  Create your administrator account to get started.
                </p>
              </div>
            </div>

            <form onSubmit={handleBootstrap} className="space-y-4">
              <div>
                <label
                  htmlFor="bootstrap-username"
                  className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                >
                  Username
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

              <div>
                <label
                  htmlFor="bootstrap-password"
                  className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                >
                  Password (min 8 characters)
                </label>
                <input
                  id="bootstrap-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#D6E3F3] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  placeholder="Enter password"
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
                  placeholder="Confirm password"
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
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B398C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#082C6E] disabled:opacity-60 cursor-pointer transition-colors"
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Creating Account...' : 'Create Admin Account'}</span>
              </button>
            </form>
          </div>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Sign in</h2>
              {envAdminPasscodeConfigured && (
                <p className="text-xs text-[#475569] mt-1">
                  Admin sign-in uses the configured ADMIN_PASSCODE secret.
                </p>
              )}
            </div>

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
                placeholder="Username"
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
                placeholder="Password"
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
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B398C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#082C6E] disabled:opacity-60 cursor-pointer transition-colors"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
