import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Globe,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import {
  DEFAULT_GATEWAY_HOST,
  DEFAULT_RFID_HISTORY_PATH,
  DEFAULT_RFID_LATEST_PATH,
} from '../../adapters/liveApiClient';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import { OperatingMode, VerificationSettings } from '../../types/receiving';
import { AppearanceSettingsSection } from '../settings/AppearanceSettingsSection';
import { CompanyBrandingSection } from '../settings/CompanyBrandingSection';
import {
  ConfirmationCheckmark,
  ModuleOnboardingCard,
} from '../ui/CommonPrimitives';

export const SettingsView: React.FC = () => {
  const { user, canPerform, canAccessNav } = useAuth();
  const {
    settings,
    updateSettings,
    connectionStatus,
    testApiHost,
    refreshAll,
    isLoading,
    readerSerial,
    latestBatchCount,
    historyBatchCount,
    endpointSupport,
    visitedModules,
    markModuleVisited,
    setActiveNav,
  } = useReceiving();

  const canEdit = canPerform('edit_system_settings');
  const [activeTab, setActiveTab] = useState<'thresholds' | 'portal' | 'endpoints'>('thresholds');
  const [draft, setDraft] = useState<VerificationSettings>(settings);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const showSavedFeedback = (label: string) => {
    setSavedFlag(label);
    window.setTimeout(() => {
      setSavedFlag((prev) => (prev === label ? null : prev));
    }, 2600);
  };

  const handleHostChange = (nextHost: string) => {
    const clean = nextHost.trim().replace(/\/+$/, '');
    const wasDefaultLatest =
      !draft.rfidLatestUrl ||
      draft.rfidLatestUrl.endsWith(DEFAULT_RFID_LATEST_PATH);
    const wasDefaultHistory =
      !draft.rfidHistoryUrl ||
      draft.rfidHistoryUrl.endsWith(DEFAULT_RFID_HISTORY_PATH);

    setValidationError(null);
    setDraft({
      ...draft,
      apiHost: nextHost,
      rfidLatestUrl:
        wasDefaultLatest && clean
          ? `${clean}${DEFAULT_RFID_LATEST_PATH}`
          : draft.rfidLatestUrl,
      rfidHistoryUrl:
        wasDefaultHistory && clean
          ? `${clean}${DEFAULT_RFID_HISTORY_PATH}`
          : draft.rfidHistoryUrl,
    });
  };

  const handleResetDefaultGateway = () => {
    setValidationError(null);
    setDraft({
      ...draft,
      apiHost: DEFAULT_GATEWAY_HOST,
      rfidLatestUrl: `${DEFAULT_GATEWAY_HOST}${DEFAULT_RFID_LATEST_PATH}`,
      rfidHistoryUrl: `${DEFAULT_GATEWAY_HOST}${DEFAULT_RFID_HISTORY_PATH}`,
    });
    setTestResult(null);
  };

  const handleModeSwitch = (mode: OperatingMode) => {
    if (!canEdit) return;
    const next = { ...draft, operatingMode: mode };
    setDraft(next);
    updateSettings({
      ...next,
      apiHost: next.apiHost.trim().replace(/\/+$/, ''),
      rfidLatestUrl: next.rfidLatestUrl.trim(),
      rfidHistoryUrl: next.rfidHistoryUrl.trim(),
    });
    showSavedFeedback(mode === 'live' ? 'Live Mode Active' : 'Demo Mode Active');
  };

  const handleSave = (e: React.FormEvent, feedbackLabel = 'Settings Saved') => {
    e.preventDefault();
    if (!canEdit) return;
    setValidationError(null);
    if (draft.operatingMode === 'live' && !draft.apiHost.trim() && !draft.rfidLatestUrl.trim()) {
      setValidationError('Enter an API Host Base URL or UHF RFID Latest Telemetry URL before saving Live Mode.');
      return;
    }
    const cleanHost = draft.apiHost.trim().replace(/\/+$/, '');
    updateSettings({
      ...draft,
      apiHost: cleanHost,
      rfidLatestUrl: draft.rfidLatestUrl.trim(),
      rfidHistoryUrl: draft.rfidHistoryUrl.trim(),
    });
    showSavedFeedback(feedbackLabel);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    setValidationError(null);
    try {
      const res = await testApiHost(
        draft.apiHost,
        draft.rfidLatestUrl,
        draft.rfidHistoryUrl
      );
      setTestResult({ ok: res.ok, message: res.message });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Unable to reach API host.',
      });
    } finally {
      setTesting(false);
    }
  };

  const isDemoMode = settings.operatingMode === 'demo';
  const isConnected = !isDemoMode && connectionStatus.state === 'connected';
  const isError = !isDemoMode && connectionStatus.state === 'error';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A] tracking-tight">Settings</h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Configure operating mode, live UHF RFID gateway connectivity, and deterministic verification thresholds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canAccessNav('monitoring') && (
            <button
              type="button"
              onClick={() => setActiveNav('monitoring')}
              className="min-h-[36px] px-3.5 py-1.5 rounded-full border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer whitespace-nowrap transition-colors"
            >
              Monitoring &amp; Alerts
            </button>
          )}
          {canAccessNav('admin') && (
            <button
              type="button"
              onClick={() => setActiveNav('admin')}
              className="min-h-[36px] px-3.5 py-1.5 rounded-full border border-[#C5DAFA] bg-[#EBF3FF] text-xs font-semibold text-[#1D56B8] hover:bg-[#DCEBFF] cursor-pointer whitespace-nowrap transition-colors"
            >
              Admin Console
            </button>
          )}
          {savedFlag && <ConfirmationCheckmark label={savedFlag} />}
          {!canEdit && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF7E6] border border-[#FBE2A8] text-xs font-semibold text-[#855800]">
              <ShieldAlert className="w-3.5 h-3.5 text-[#F2A900] shrink-0" aria-hidden="true" />
              <span>Read-Only ({user?.role}) · Manager or Admin required</span>
            </span>
          )}
        </div>
      </div>

      {!visitedModules.includes('settings') && (
        <ModuleOnboardingCard
          title="Gateway & Threshold Configuration"
          description="Manage operating mode, live RFID gateway URLs, polling intervals, and deterministic verification thresholds."
          steps={[
            'Choose Live Polling or Local Demo Mode from Operating Mode.',
            'Enter the live gateway host URL and test connectivity without affecting active streams.',
            'Tune deduplication, weak RSSI, and stationary stray-tag thresholds.',
          ]}
          onDismiss={() => markModuleVisited('settings')}
        />
      )}

      {/* 1. Operating Mode */}
      <section className="surface-solid rounded-2xl p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Operating Mode</h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Switch between live gateway polling and local simulated demo data.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:w-auto w-full">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => handleModeSwitch('live')}
              className={`min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-full border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                draft.operatingMode === 'live'
                  ? 'bg-[#0B398C] border-[#0B398C] text-white shadow-xs'
                  : 'bg-white border-[#D6E3F3] text-[#0F172A] hover:bg-[#EFF5FC]'
              }`}
            >
              <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Live Mode (Poll Gateway)</span>
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => handleModeSwitch('demo')}
              className={`min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-full border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                draft.operatingMode === 'demo'
                  ? 'bg-[#1D56B8] border-[#1D56B8] text-white shadow-xs'
                  : 'bg-white border-[#D6E3F3] text-[#0F172A] hover:bg-[#EFF5FC]'
              }`}
            >
              <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Demo / Local Mode</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Gateway Connection */}
      <section className="surface-solid rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="flex-1 space-y-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#DCEBFF] text-[#0B398C] flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    Gateway Connection
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Streams live UHF RFID tag telemetry from the configured gateway host and endpoints.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!canEdit}
                onClick={handleResetDefaultGateway}
                className="min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Default Aperture Gateway</span>
              </button>
            </div>

            <form
              onSubmit={(e) => handleSave(e, 'Gateway Saved')}
              className="space-y-4 text-xs"
            >
              <fieldset disabled={!canEdit} className="space-y-4 disabled:opacity-75">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-8">
                    <label
                      htmlFor="settings-api-host"
                      className="block font-semibold text-[#0F172A] mb-1.5"
                    >
                      API Host Base URL
                    </label>
                    <input
                      id="settings-api-host"
                      type="url"
                      value={draft.apiHost}
                      onChange={(e) => handleHostChange(e.target.value)}
                      placeholder="https://gateway.apertureventurestudio.com"
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label
                      htmlFor="settings-poll-ms"
                      className="block font-semibold text-[#0F172A] mb-1.5"
                    >
                      Polling Interval (ms)
                    </label>
                    <input
                      id="settings-poll-ms"
                      type="number"
                      min={1000}
                      max={60000}
                      step={500}
                      value={draft.pollingIntervalMs}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          pollingIntervalMs: Number(e.target.value),
                        })
                      }
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono tabular-nums text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="settings-latest-url"
                      className="block font-semibold text-[#0F172A] mb-1.5"
                    >
                      UHF RFID Latest Telemetry URL
                    </label>
                    <input
                      id="settings-latest-url"
                      type="url"
                      value={draft.rfidLatestUrl}
                      onChange={(e) =>
                        setDraft({ ...draft, rfidLatestUrl: e.target.value })
                      }
                      placeholder="https://gateway.apertureventurestudio.com/api/v1/gateway/uhfrfid/telemetry/latest"
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono text-[13px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-history-url"
                      className="block font-semibold text-[#0F172A] mb-1.5"
                    >
                      UHF RFID History Telemetry URL
                    </label>
                    <input
                      id="settings-history-url"
                      type="url"
                      value={draft.rfidHistoryUrl}
                      onChange={(e) =>
                        setDraft({ ...draft, rfidHistoryUrl: e.target.value })
                      }
                      placeholder="https://gateway.apertureventurestudio.com/api/v1/gateway/uhfrfid/telemetry/history"
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono text-[13px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2.5 text-[#0F172A] cursor-pointer min-h-[44px] sm:min-h-0">
                  <input
                    type="checkbox"
                    checked={draft.autoPoll}
                    onChange={(e) =>
                      setDraft({ ...draft, autoPoll: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-[#D6E3F3] text-[#0B398C] focus:ring-[#1D56B8]"
                  />
                  <span>Enable automatic live polling for UHF RFID telemetry</span>
                </label>
              </fieldset>

              {validationError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-xl border border-[#F8C4C6] bg-[#FDECEC] text-xs font-medium text-[#B92D32] flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{validationError}</span>
                </div>
              )}

              {testResult && (
                <div
                  role={testResult.ok ? 'status' : 'alert'}
                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                    testResult.ok
                      ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                      : 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16B86A] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 pt-1">
                {canEdit && (
                  <button
                    type="submit"
                    className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save &amp; Connect</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleTestConnection()}
                  disabled={
                    testing ||
                    (!draft.apiHost.trim() &&
                      !draft.rfidLatestUrl.trim() &&
                      !draft.rfidHistoryUrl.trim())
                  }
                  className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-[#D6E3F3] bg-white text-[#0F172A] font-semibold hover:bg-[#EFF5FC] cursor-pointer disabled:opacity-50"
                >
                  <Server className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
                  <span>{testing ? 'Testing...' : 'Test Gateway Endpoints'}</span>
                </button>
                {(settings.apiHost.trim() || settings.rfidLatestUrl.trim()) &&
                  !isDemoMode && (
                    <button
                      type="button"
                      onClick={() => void refreshAll()}
                      disabled={isLoading}
                      className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-[#D6E3F3] bg-white text-[#0F172A] font-medium hover:bg-[#EFF5FC] cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Sync Now</span>
                    </button>
                  )}
              </div>
            </form>
          </div>

          {/* Right Live Host Status Panel (Solid operational status card) */}
          <div
            className={`lg:w-80 shrink-0 border rounded-2xl px-5 py-6 flex flex-col items-center justify-center text-center ${
              isConnected
                ? 'bg-[#EAF9F1] border-[#BCEAD3]'
                : isError
                ? 'bg-[#FDECEC] border-[#F8C4C6]'
                : 'bg-[#EFF5FC] border-[#D6E3F3]'
            }`}
          >
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mb-3.5 text-white ${
                isConnected
                  ? 'bg-[#16B86A]'
                  : isError
                  ? 'bg-[#E5484D]'
                  : isDemoMode
                  ? 'bg-[#1D56B8]'
                  : 'bg-[#475569]'
              }`}
            >
              {isConnected ? (
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              ) : isDemoMode ? (
                <FlaskConical className="w-6 h-6" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <div className="text-[17px] font-bold text-[#0F172A] tracking-tight">
              {isDemoMode
                ? 'Demo / Local Mode'
                : isConnected
                ? 'Live Gateway Connected'
                : isError
                ? 'Connection Error'
                : 'API Host Not Configured'}
            </div>
            <p className="text-xs text-[#475569] mt-1.5 leading-relaxed break-all">
              {connectionStatus.message}
            </p>
            {isConnected && (
              <div className="mt-3 w-full pt-3 border-t border-[#BCEAD3] grid grid-cols-2 gap-2 text-[13px] font-mono tabular-nums text-[#0F172A]">
                <div>
                  <div className="text-[#475569] font-sans">Latest Batch</div>
                  <div className="font-bold">{latestBatchCount} tags</div>
                </div>
                <div>
                  <div className="text-[#475569] font-sans">History</div>
                  <div className="font-bold">{historyBatchCount} batches</div>
                </div>
              </div>
            )}
            {readerSerial && !isDemoMode && (
              <div className="mt-2.5 text-[13px] font-mono text-[#475569]">
                Reader S/N: {readerSerial}
              </div>
            )}
            {connectionStatus.latencyMs !== null && !isDemoMode && (
              <div className="mt-1 text-[13px] font-mono tabular-nums text-[#475569]">
                Latency: {connectionStatus.latencyMs} ms
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. Verification Thresholds, Portal Session, & Detected Endpoints */}
      <div className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 pt-3 border-b border-[#D6E3F3] flex items-center gap-5 overflow-x-auto">
          {(
            [
              { id: 'thresholds', label: 'Verification Thresholds' },
              { id: 'portal', label: 'Portal & Session' },
              { id: 'endpoints', label: 'Gateway Endpoints' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] pb-2.5 pt-1 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-[#0B398C] text-[#0F172A]'
                    : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6">
          {activeTab === 'thresholds' && (
            <form
              onSubmit={(e) => handleSave(e, 'Thresholds Saved')}
              className="max-w-2xl space-y-4 text-xs"
            >
              <div className="flex items-center gap-2 text-[#0F172A] mb-1">
                <Sliders className="w-4 h-4 text-[#0B398C]" aria-hidden="true" />
                <span className="font-bold text-sm">
                  Deterministic Reconciliation Thresholds
                </span>
              </div>
              <fieldset disabled={!canEdit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 disabled:opacity-75">
                <div>
                  <label
                    htmlFor="threshold-dedup"
                    className="block font-semibold text-[#0F172A] mb-1.5"
                  >
                    Deduplication Window (seconds)
                  </label>
                  <input
                    id="threshold-dedup"
                    type="number"
                    min={0}
                    max={300}
                    value={draft.dedupWindowSeconds}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dedupWindowSeconds: Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono tabular-nums text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="threshold-weak-rssi"
                    className="block font-semibold text-[#0F172A] mb-1.5"
                  >
                    Weak RSSI Threshold (dBm)
                  </label>
                  <input
                    id="threshold-weak-rssi"
                    type="number"
                    min={-95}
                    max={-40}
                    value={draft.weakRssiThresholdDbm}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        weakRssiThresholdDbm: Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono tabular-nums text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="threshold-min-reads"
                    className="block font-semibold text-[#0F172A] mb-1.5"
                  >
                    Minimum Read Count
                  </label>
                  <input
                    id="threshold-min-reads"
                    type="number"
                    min={1}
                    max={20}
                    value={draft.minReadCountThreshold}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        minReadCountThreshold: Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono tabular-nums text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="threshold-stationary"
                    className="block font-semibold text-[#0F172A] mb-1.5"
                  >
                    Stationary Stray Persistence (s)
                  </label>
                  <input
                    id="threshold-stationary"
                    type="number"
                    min={3}
                    max={120}
                    value={draft.stationaryPersistenceSeconds}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        stationaryPersistenceSeconds: Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono tabular-nums text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  />
                </div>
              </fieldset>
              {canEdit && (
                <button
                  type="submit"
                  className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save Thresholds</span>
                </button>
              )}
            </form>
          )}

          {activeTab === 'portal' && (
            <form
              onSubmit={(e) => handleSave(e, 'Portal Context Saved')}
              className="max-w-2xl space-y-4 text-xs"
            >
              <fieldset disabled={!canEdit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 disabled:opacity-75">
                <div>
                  <label
                    htmlFor="portal-dock-door"
                    className="block font-semibold text-[#0F172A] mb-1.5"
                  >
                    Dock Door Identifier
                  </label>
                  <input
                    id="portal-dock-door"
                    type="text"
                    value={draft.dockDoorId}
                    onChange={(e) =>
                      setDraft({ ...draft, dockDoorId: e.target.value })
                    }
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="portal-reader-id"
                    className="block font-semibold text-[#0F172A] mb-1.5"
                  >
                    Reader ID
                  </label>
                  <input
                    id="portal-reader-id"
                    type="text"
                    value={draft.readerId}
                    onChange={(e) =>
                      setDraft({ ...draft, readerId: e.target.value })
                    }
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="portal-session-filter"
                    className="block font-semibold text-[#0F172A] mb-1.5"
                  >
                    Session ID Filter (optional)
                  </label>
                  <input
                    id="portal-session-filter"
                    type="text"
                    value={draft.activeSessionId}
                    onChange={(e) =>
                      setDraft({ ...draft, activeSessionId: e.target.value })
                    }
                    placeholder="Blank = all sessions"
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 border border-[#D6E3F3] rounded-xl bg-white font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
                  />
                </div>
              </fieldset>
              {canEdit && (
                <button
                  type="submit"
                  className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save Portal Context</span>
                </button>
              )}
            </form>
          )}

          {activeTab === 'endpoints' && (
            <div className="space-y-3 text-xs">
              <p className="text-[#475569]">
                Active gateway telemetry endpoints and optional warehouse REST routes detected on the configured host:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono">
                {[
                  {
                    route: 'GET /api/v1/gateway/uhfrfid/telemetry/latest',
                    desc: 'Live UHF RFID snapshot',
                    active: endpointSupport.rfidLatest,
                  },
                  {
                    route: 'GET /api/v1/gateway/uhfrfid/telemetry/history',
                    desc: 'Retained UHF RFID telemetry history',
                    active: endpointSupport.rfidHistory,
                  },
                  {
                    route: 'GET / POST /asns',
                    desc: 'Optional ASN manifest API (browser storage if 404)',
                    active: endpointSupport.asns,
                  },
                  {
                    route: 'GET /sensor-events',
                    desc: 'Optional IR break-beam sensor stream',
                    active: endpointSupport.sensors,
                  },
                  {
                    route: 'GET / POST /inspections',
                    desc: 'Optional operator inspection API (browser storage if 404)',
                    active: endpointSupport.inspections,
                  },
                  {
                    route: 'GET / POST /wms/receipts',
                    desc: 'Optional WMS commit API (browser storage if 404)',
                    active: endpointSupport.wms,
                  },
                ].map((item) => (
                  <div
                    key={item.route}
                    className="border border-[#D6E3F3] bg-[#EFF5FC] rounded-xl px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F172A] truncate">
                        {item.route}
                      </div>
                      <div className="font-sans text-[#475569] mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-sans text-[12px] font-semibold whitespace-nowrap ${
                        item.active
                          ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                          : 'bg-white border-[#D6E3F3] text-[#475569]'
                      }`}
                    >
                      {item.active ? (
                        <CheckCircle2 className="w-3 h-3 text-[#16B86A] shrink-0" aria-hidden="true" />
                      ) : (
                        <Server className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>{item.active ? 'Active' : 'Optional'}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Theme, Font & Graph Colors (Left) & Company Branding (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 min-w-0">
          <AppearanceSettingsSection onFeedback={showSavedFeedback} />
        </div>
        <div className="xl:col-span-5 min-w-0">
          <CompanyBrandingSection onFeedback={showSavedFeedback} />
        </div>
      </div>
    </div>
  );
};
