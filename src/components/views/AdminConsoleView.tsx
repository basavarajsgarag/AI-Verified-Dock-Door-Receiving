import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MinusCircle,
  Play,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import { splitEvaluationDatasetGrouped } from '../../engine/evaluationDataset';
import {
  calibratePrediction,
  fitOptimalTemperature,
  validateProbabilityMap,
} from '../../engine/aiCalibration';
import {
  ALL_PERMISSION_LABELS,
  getRoleSummary,
  hasPermission,
} from '../../engine/authUtils';
import { evaluateAiModelPerformance } from '../../engine/modelEvaluation';
import { AuthUser, UserRole } from '../../types/receiving';
import {
  ConfirmationCheckmark,
  ModuleOnboardingCard,
} from '../ui/CommonPrimitives';
import { formatUtcTime } from '../ui/StatusText';

interface QaCheckResult {
  id: string;
  name: string;
  passed: boolean;
  details: string;
}

export const AdminConsoleView: React.FC = () => {
  const { token, user: currentUser, canPerform } = useAuth();
  const { visitedModules, markModuleVisited, setActiveNav } = useReceiving();

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);
  const [userSuccess, setUserSuccess] = useState<string | null>(null);

  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('Operator');
  const [newPassword, setNewPassword] = useState('');
  const [creating, setCreating] = useState(false);

  const [qaResults, setQaResults] = useState<QaCheckResult[]>([]);
  const [showOnboarding, setShowOnboarding] = useState(
    !visitedModules.includes('settings')
  );

  useEffect(() => {
    markModuleVisited('settings');
  }, [markModuleVisited]);

  const loadUsers = useCallback(async () => {
    if (!token) return;
    setLoadingUsers(true);
    setUserError(null);
    try {
      const res = await fetch('/api/auth/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { users?: AuthUser[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setUsers(data.users || []);
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Unable to fetch users.');
    } finally {
      setLoadingUsers(false);
    }
  }, [token]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setUserError(null);
    setUserSuccess(null);
    setCreating(true);
    try {
      const res = await fetch('/api/auth/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          username: newUsername.trim().toLowerCase(),
          displayName: newDisplayName.trim(),
          role: newRole,
          password: newPassword,
        }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setUsers((prev) => [...prev, data.user!]);
      setUserSuccess(`Provisioned ${data.user.role} account "@${data.user.username}".`);
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Failed to create user.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteUser = async (target: AuthUser) => {
    if (!token) return;
    setUserError(null);
    setUserSuccess(null);
    try {
      const res = await fetch(`/api/auth/users/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      setUserSuccess(`Removed account "@${target.username}".`);
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Failed to remove user.');
    }
  };

  const runQaChecks = async () => {
    const checks: QaCheckResult[] = [];

    const split = splitEvaluationDatasetGrouped();
    checks.push({
      id: 'qa-grouped-split',
      name: 'Grouped Evaluation Split Non-Leakage',
      passed:
        split.groupOverlapCount === 0 &&
        split.calibrationSplit.length > 0 &&
        split.testSplit.length > 0,
      details: `Calibration n=${split.calibrationSplit.length} (${split.calibrationGroups.length} batches), Test n=${split.testSplit.length} (${split.testGroups.length} batches), Overlap=${split.groupOverlapCount}`,
    });

    const fit = fitOptimalTemperature(
      split.calibrationSplit.map((s) => ({
        rawLogits: s.rawLogits,
        actualLabel: s.actualLabel,
      }))
    );
    const predA = calibratePrediction({
      rawLogits: split.testSplit[0].rawLogits,
      temperature: fit.temperature,
    });
    const predB = calibratePrediction({
      rawLogits: split.testSplit[0].rawLogits,
      temperature: fit.temperature,
    });
    const probValidation = validateProbabilityMap(predA.calibratedProbabilities);
    const deterministic =
      predA.predictedClass === predB.predictedClass &&
      predA.calibratedConfidence === predB.calibratedConfidence;
    checks.push({
      id: 'qa-prob-bounds',
      name: 'Probability Bounds [0,1], Sum=1.0 & Determinism',
      passed: probValidation.valid && deterministic,
      details: `Sum=${probValidation.sum.toFixed(6)}, Deterministic=${deterministic}`,
    });

    const unclearPred = calibratePrediction({
      rawLogits: {
        Pass: 0.9,
        'Attention Required': 0.85,
        'Damage / Exception Detected': 0.8,
        'Unclear Image': 0.2,
      },
      temperature: fit.temperature,
    });
    checks.push({
      id: 'qa-abstention',
      name: 'Abstention Trigger on Ambiguous/Low-Confidence Outputs',
      passed: unclearPred.abstained && unclearPred.confidenceCategory === 'Needs Check',
      details: `Abstained=${unclearPred.abstained}, Category=${unclearPred.confidenceCategory}`,
    });

    const report = evaluateAiModelPerformance();
    checks.push({
      id: 'qa-eval-status',
      name: 'Evaluation Metrics & Baseline Benchmark Consistency',
      passed:
        report.evaluationStatus === 'Pass' &&
        report.baselines.length === 3 &&
        report.calibratedModel.selectiveAccuracy.upper <= 1,
      details: `Status=${report.evaluationStatus}, SelectiveAcc=${(
        report.calibratedModel.selectiveAccuracy.estimate * 100
      ).toFixed(1)}%, Baselines=${report.baselines.length}`,
    });

    try {
      const meRes = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token || ''}` },
      });
      checks.push({
        id: 'qa-auth-token',
        name: 'Server-Side Bearer Authentication Verification',
        passed: meRes.ok,
        details: `GET /api/auth/me returned HTTP ${meRes.status}`,
      });
    } catch {
      checks.push({
        id: 'qa-auth-token',
        name: 'Server-Side Bearer Authentication Verification',
        passed: false,
        details: 'Network error verifying /api/auth/me',
      });
    }

    setQaResults(checks);
  };

  if (!canPerform('manage_users')) {
    return (
      <div className="surface-solid border-[#F8C4C6] rounded-2xl p-6 text-xs text-[#B92D32] flex items-center gap-2.5">
        <AlertCircle className="w-4 h-4 text-[#E5484D] shrink-0" aria-hidden="true" />
        <span>Administrator permissions are required to access the Admin Console.</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A] tracking-tight">
            Admin Console — Access Control &amp; QA Diagnostics
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Provision Operator, Manager, and Admin accounts, inspect server-enforced role permissions, and run calibration &amp; split QA checks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveNav('settings')}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#D6E3F3] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          ← Back to Settings
        </button>
      </div>

      {showOnboarding && (
        <ModuleOnboardingCard
          title="Role-Based Governance & User Management"
          description="Manage workspace access across dock-door operators, warehouse managers, and system administrators."
          onDismiss={() => setShowOnboarding(false)}
          steps={[
            'Create Operator accounts for dock-door tablet sign-in (restricted from modifying alert rules or deleting ASNs).',
            'Create Manager accounts for receiving oversight, model performance, and weekly model card exports.',
            'Run live QA Diagnostics anytime to verify probability bounds, grouped-split integrity, and Bearer auth enforcement.',
          ]}
        />
      )}

      {/* User Provisioning & Account List */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-5 surface-solid rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#D6E3F3] pb-3">
            <UserPlus className="w-4 h-4 text-[#0B398C]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Provision User Account
            </h3>
          </div>

          <form onSubmit={handleCreateUser} className="space-y-3.5 text-xs">
            <div>
              <label
                htmlFor="admin-new-username"
                className="block font-semibold text-[#0F172A] mb-1.5"
              >
                Username (lowercase)
              </label>
              <input
                id="admin-new-username"
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="e.g. dock-op-01"
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#D6E3F3] bg-white px-3 py-2 text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-new-display"
                className="block font-semibold text-[#0F172A] mb-1.5"
              >
                Display Name
              </label>
              <input
                id="admin-new-display"
                type="text"
                required
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="e.g. Alex Rivera"
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#D6E3F3] bg-white px-3 py-2 text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-new-role"
                className="block font-semibold text-[#0F172A] mb-1.5"
              >
                Assigned Role
              </label>
              <select
                id="admin-new-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#D6E3F3] bg-white px-3 py-2 text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
              >
                <option value="Operator">Operator</option>
                <option value="Manager">Manager</option>
                <option value="Admin">Admin</option>
              </select>
              <p className="text-[13px] text-[#475569] mt-1.5 leading-snug">
                {getRoleSummary(newRole).scopeDescription}
              </p>
            </div>

            <div>
              <label
                htmlFor="admin-new-password"
                className="block font-semibold text-[#0F172A] mb-1.5"
              >
                Initial Password (min 8 chars)
              </label>
              <input
                id="admin-new-password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Set secure password"
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#D6E3F3] bg-white px-3 py-2 text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
              />
            </div>

            {userError && (
              <div
                role="alert"
                className="rounded-xl border border-[#F8C4C6] bg-[#FDECEC] px-3 py-2.5 text-[#B92D32] flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 text-[#E5484D] shrink-0" aria-hidden="true" />
                <span>{userError}</span>
              </div>
            )}

            {userSuccess && (
              <ConfirmationCheckmark label={userSuccess} />
            )}

            <button
              type="submit"
              disabled={creating}
              className="w-full min-h-[44px] sm:min-h-[40px] py-2.5 px-4 rounded-full bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] disabled:opacity-60 cursor-pointer transition-colors"
            >
              {creating ? 'Creating Account...' : 'Create User Account'}
            </button>
          </form>
        </section>

        <section className="xl:col-span-7 surface-solid rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D6E3F3] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1D56B8]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F172A]">
                Registered Accounts ({users.length})
              </h3>
            </div>
            {loadingUsers && (
              <span className="text-xs text-[#475569]">Loading...</span>
            )}
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden divide-y divide-[#D6E3F3]">
            {users.length === 0 ? (
              <div className="p-6 text-xs text-[#475569] text-center">
                No stored user accounts found (signing in with ADMIN_PASSCODE).
              </div>
            ) : (
              users.map((u) => {
                const isSelf = currentUser?.id === u.id;
                return (
                  <div key={u.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#0F172A]">
                          {u.displayName}{' '}
                          {isSelf && (
                            <span className="text-[13px] font-normal text-[#0B398C]">
                              (You)
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[13px] text-[#475569]">
                          @{u.username}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[12px] font-semibold ${
                          getRoleSummary(u.role).badgeClass
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{u.role}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-mono text-[13px] text-[#475569]">
                        {formatUtcTime(u.createdAt)}
                      </span>
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => void handleDeleteUser(u)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D6E3F3] bg-white text-[#475569] hover:text-[#B92D32] hover:border-[#F8C4C6] disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3]">
                <tr>
                  <th className="py-2.5 px-5 font-semibold">User</th>
                  <th className="py-2.5 px-4 font-semibold">Role</th>
                  <th className="py-2.5 px-4 font-semibold">Created</th>
                  <th className="py-2.5 px-5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6E3F3]">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-5 text-[#475569] text-center">
                      No stored user accounts found (signing in with ADMIN_PASSCODE).
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-[#EFF5FC]/70">
                        <td className="py-3 px-5">
                          <div className="font-semibold text-[#0F172A]">
                            {u.displayName}{' '}
                            {isSelf && (
                              <span className="text-[13px] font-normal text-[#0B398C]">
                                (You)
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[13px] text-[#475569]">
                            @{u.username}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[12px] font-semibold ${
                              getRoleSummary(u.role).badgeClass
                            }`}
                          >
                            <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{u.role}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[13px] text-[#475569]">
                          {formatUtcTime(u.createdAt)}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => void handleDeleteUser(u)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D6E3F3] bg-white text-[#475569] hover:text-[#B92D32] hover:border-[#F8C4C6] disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Role-Based Permission Matrix */}
      <section className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D6E3F3] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#1D56B8]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#0F172A]">
            Role-Based Access Control (RBAC) Matrix
          </h3>
        </div>

        {/* Mobile Capability Cards */}
        <div className="md:hidden divide-y divide-[#D6E3F3]">
          {ALL_PERMISSION_LABELS.map((item) => (
            <div key={item.action} className="p-4 space-y-2 text-xs">
              <div className="font-semibold text-[#0F172A]">{item.label}</div>
              <div className="grid grid-cols-3 gap-2">
                {(['Operator', 'Manager', 'Admin'] as UserRole[]).map((role) => {
                  const ok = hasPermission(role, item.action);
                  return (
                    <div
                      key={role}
                      className={`rounded-xl border px-2 py-1.5 text-center text-[13px] font-semibold flex flex-col items-center gap-0.5 ${
                        ok
                          ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                          : 'bg-[#EFF5FC] border-[#D6E3F3] text-[#475569]'
                      }`}
                    >
                      <span>{role}</span>
                      <span className="inline-flex items-center gap-1 text-[12px]">
                        {ok ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-[#16B86A]" aria-hidden="true" />
                            <span>Allowed</span>
                          </>
                        ) : (
                          <>
                            <MinusCircle className="w-3 h-3" aria-hidden="true" />
                            <span>Denied</span>
                          </>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3]">
              <tr>
                <th className="py-2.5 px-5 font-semibold">Capability</th>
                <th className="py-2.5 px-4 font-semibold text-center">Operator</th>
                <th className="py-2.5 px-4 font-semibold text-center">Manager</th>
                <th className="py-2.5 px-4 font-semibold text-center">Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D6E3F3]">
              {ALL_PERMISSION_LABELS.map((item) => (
                <tr key={item.action} className="hover:bg-[#EFF5FC]/70">
                  <td className="py-2.5 px-5 font-medium text-[#0F172A]">
                    {item.label}
                  </td>
                  {(['Operator', 'Manager', 'Admin'] as UserRole[]).map((role) => (
                    <td key={role} className="py-2.5 px-4 text-center">
                      {hasPermission(role, item.action) ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-[#0E834B] font-semibold text-[12px]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" aria-hidden="true" />
                          <span>Allowed</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#475569] text-[12px]">
                          <MinusCircle className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />
                          <span>Denied</span>
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live QA & Calibration Diagnostic Runner */}
      <section className="surface-solid rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#D6E3F3] pb-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Automated QA &amp; Calibration Verification Suite
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Verifies probability sum=1.0, grouped-split zero data leakage, abstention gating, and server Bearer auth health.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void runQaChecks()}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-[#1D56B8] text-white text-xs font-semibold hover:bg-[#154499] cursor-pointer shrink-0 transition-colors"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Run QA Self-Checks</span>
          </button>
        </div>

        {qaResults.length > 0 && (
          <div className="space-y-2.5 text-xs">
            {qaResults.map((chk) => (
              <div
                key={chk.id}
                className={`rounded-xl border px-4 py-3 flex items-start justify-between gap-3 ${
                  chk.passed
                    ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                    : 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold">{chk.name}</div>
                  <div className="font-mono text-[13px] opacity-85 mt-0.5 break-words">
                    {chk.details}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-bold uppercase text-[12px] shrink-0 ${
                    chk.passed
                      ? 'bg-white border-[#BCEAD3] text-[#0E834B]'
                      : 'bg-white border-[#F8C4C6] text-[#B92D32]'
                  }`}
                >
                  {chk.passed ? (
                    <CheckCircle2 className="w-3 h-3 text-[#16B86A] shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-3 h-3 text-[#E5484D] shrink-0" aria-hidden="true" />
                  )}
                  <span>{chk.passed ? 'PASS' : 'FAIL'}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
