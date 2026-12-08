import React, { useState } from 'react';
import {
  AlertCircle,
  Box,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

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
      <div className="min-h-screen bg-[#F7F7F9] flex items-center justify-center p-4 sm:p-6">
        <div className="surface-solid rounded-2xl px-8 py-6 text-sm font-medium text-[#777777]">
          Checking workspace authentication status...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F9] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md surface-solid rounded-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-[#EBECEF] bg-white flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#FF5A1F] flex items-center justify-center text-white shrink-0 shadow-xs">
            <Box className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[#252525] tracking-tight">
              Aperture Venture
            </h1>
            <p className="text-xs text-[#777777]">
              AI-Verified Dock-Door Receiving &amp; WMS Control
            </p>
          </div>
        </div>

        {/* Keep forms on solid white surface */}
        <div className="p-6 space-y-5 bg-white">
          {needsInitialSetup ? (
            <>
              <div className="rounded-xl border border-[#FFD6C4] bg-[#FFF0E8] px-4 py-3 text-xs text-[#252525] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#FF5A1F] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-bold">First-Run Administrator Setup</div>
                  <p className="mt-0.5 text-[#777777] leading-relaxed">
                    Create the initial Workspace Administrator account to unlock role-based Operator, Manager, and Admin access. Once claimed, you can provision Operator and Manager accounts inside the Admin Console.
                  </p>
                </div>
              </div>

              <form onSubmit={handleBootstrap} className="space-y-4">
                <div>
                  <label
                    htmlFor="bootstrap-username"
                    className="block text-xs font-semibold text-[#252525] mb-1.5"
                  >
                    Admin Username
                  </label>
                  <input
                    id="bootstrap-username"
                    type="text"
                    autoComplete="username"
                    value={username || 'admin'}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#EBECEF] bg-white px-3.5 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                    placeholder="admin"
                  />
                </div>

                <div>
                  <label
                    htmlFor="bootstrap-display"
                    className="block text-xs font-semibold text-[#252525] mb-1.5"
                  >
                    Display Name
                  </label>
                  <input
                    id="bootstrap-display"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#EBECEF] bg-white px-3.5 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                    placeholder="Workspace Administrator"
                  />
                </div>

                <div>
                  <label
                    htmlFor="bootstrap-password"
                    className="block text-xs font-semibold text-[#252525] mb-1.5"
                  >
                    Password (minimum 8 characters)
                  </label>
                  <input
                    id="bootstrap-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#EBECEF] bg-white px-3.5 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                    placeholder="Create a strong password"
                  />
                </div>

                <div>
                  <label
                    htmlFor="bootstrap-confirm"
                    className="block text-xs font-semibold text-[#252525] mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="bootstrap-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#EBECEF] bg-white px-3.5 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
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
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E54B12] disabled:opacity-60 cursor-pointer transition-colors"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Configuring Workspace...' : 'Create Admin Account & Sign In'}</span>
                </button>
              </form>
            </>
          ) : (
            <>
              <div>
                <h2 className="text-sm font-bold text-[#252525]">
                  Sign in to Dock-Door Console
                </h2>
                <p className="text-xs text-[#777777] mt-1 leading-relaxed">
                  Enter your assigned Operator, Manager, or Administrator credentials.
                  {envAdminPasscodeConfigured &&
                    ' Built-in admin sign-in uses the configured ADMIN_PASSCODE secret.'}
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-semibold text-[#252525] mb-1.5"
                  >
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#EBECEF] bg-white px-3.5 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                    placeholder="e.g. admin or dock-operator"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-[#252525] mb-1.5"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#EBECEF] bg-white px-3.5 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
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
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E54B12] disabled:opacity-60 cursor-pointer transition-colors"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                </button>
              </form>
            </>
          )}

          <div className="pt-3 border-t border-[#EBECEF] flex items-center gap-2 text-[11px] text-[#777777]">
            <UserCheck className="w-3.5 h-3.5 text-[#777777] shrink-0" aria-hidden="true" />
            <span>
              Sessions are stored in memory only and enforce server-side role permissions.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
