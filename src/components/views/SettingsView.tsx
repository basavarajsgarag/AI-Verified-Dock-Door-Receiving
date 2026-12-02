import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
} from 'lucide-react';
import {
  DEFAULT_GATEWAY_HOST,
  DEFAULT_RFID_HISTORY_PATH,
  DEFAULT_RFID_LATEST_PATH,
} from '../../adapters/liveApiClient';
import { useReceiving } from '../../context/ReceivingContext';
import { VerificationSettings } from '../../types/receiving';

export const SettingsView: React.FC = () => {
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
  } = useReceiving();

  const [activeTab, setActiveTab] = useState<'api' | 'thresholds' | 'endpoints'>('api');
  const [draft, setDraft] = useState<VerificationSettings>(settings);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleHostChange = (nextHost: string) => {
    const clean = nextHost.trim().replace(/\/+$/, '');
    const wasDefaultLatest =
      !draft.rfidLatestUrl ||
      draft.rfidLatestUrl.endsWith(DEFAULT_RFID_LATEST_PATH);
    const wasDefaultHistory =
      !draft.rfidHistoryUrl ||
      draft.rfidHistoryUrl.endsWith(DEFAULT_RFID_HISTORY_PATH);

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
    setDraft({
      ...draft,
      apiHost: DEFAULT_GATEWAY_HOST,
      rfidLatestUrl: `${DEFAULT_GATEWAY_HOST}${DEFAULT_RFID_LATEST_PATH}`,
      rfidHistoryUrl: `${DEFAULT_GATEWAY_HOST}${DEFAULT_RFID_HISTORY_PATH}`,
    });
    setTestResult(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHost = draft.apiHost.trim().replace(/\/+$/, '');
    updateSettings({
      ...draft,
      apiHost: cleanHost,
      rfidLatestUrl: draft.rfidLatestUrl.trim(),
      rfidHistoryUrl: draft.rfidHistoryUrl.trim(),
    });
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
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

  const isConnected = connectionStatus.state === 'connected';
  const isError = connectionStatus.state === 'error';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Settings</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure the live UHF RFID gateway host, telemetry endpoints, and verification thresholds.
        </p>
      </div>

      {/* Dedicated API Host Provider Card */}
      <section className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="flex-1 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Live API Host Provider
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Streams live UHF RFID tag telemetry from the configured gateway host and endpoints.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleResetDefaultGateway}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Default Aperture Gateway</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-8">
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    API Host Base URL
                  </label>
                  <input
                    type="url"
                    value={draft.apiHost}
                    onChange={(e) => handleHostChange(e.target.value)}
                    placeholder="https://gateway.apertureventurestudio.com"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Polling Interval (ms)
                  </label>
                  <input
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
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    UHF RFID Latest Telemetry URL
                  </label>
                  <input
                    type="url"
                    value={draft.rfidLatestUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, rfidLatestUrl: e.target.value })
                    }
                    placeholder="https://gateway.apertureventurestudio.com/api/v1/gateway/uhfrfid/telemetry/latest"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    UHF RFID History Telemetry URL
                  </label>
                  <input
                    type="url"
                    value={draft.rfidHistoryUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, rfidHistoryUrl: e.target.value })
                    }
                    placeholder="https://gateway.apertureventurestudio.com/api/v1/gateway/uhfrfid/telemetry/history"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoPoll}
                  onChange={(e) =>
                    setDraft({ ...draft, autoPoll: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>Enable automatic live polling for UHF RFID telemetry</span>
              </label>

              {testResult && (
                <div
                  className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium ${
                    testResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {testResult.message}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save & Connect</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestConnection()}
                  disabled={
                    testing ||
                    (!draft.apiHost.trim() &&
                      !draft.rfidLatestUrl.trim() &&
                      !draft.rfidHistoryUrl.trim())
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>{testing ? 'Testing...' : 'Test Gateway Endpoints'}</span>
                </button>
                {(settings.apiHost.trim() || settings.rfidLatestUrl.trim()) && (
                  <button
                    type="button"
                    onClick={() => void refreshAll()}
                    disabled={isLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                    />
                    <span>Sync Now</span>
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Right Live Host Status Panel */}
          <div
            className={`lg:w-80 shrink-0 border rounded-xl px-5 py-6 flex flex-col items-center justify-center text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${
              isConnected
                ? 'bg-[#F0FDF6] border-[#B6F0D0]'
                : isError
                ? 'bg-red-50/70 border-red-200'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mb-3.5 text-white ${
                isConnected
                  ? 'bg-[#00A86B]'
                  : isError
                  ? 'bg-red-600'
                  : 'bg-slate-400'
              }`}
            >
              {isConnected ? (
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <div className="text-[15px] font-bold text-slate-900 tracking-tight">
              {isConnected
                ? 'Live Gateway Connected'
                : isError
                ? 'Connection Error'
                : 'API Host Not Configured'}
            </div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed break-all">
              {connectionStatus.message}
            </p>
            {isConnected && (
              <div className="mt-3 w-full pt-3 border-t border-[#B6F0D0] grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-700">
                <div>
                  <div className="text-slate-500 font-sans">Latest Batch</div>
                  <div className="font-bold">{latestBatchCount} tags</div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">History</div>
                  <div className="font-bold">{historyBatchCount} batches</div>
                </div>
              </div>
            )}
            {readerSerial && (
              <div className="mt-2.5 text-[11px] font-mono text-slate-600">
                Reader S/N: {readerSerial}
              </div>
            )}
            {connectionStatus.latencyMs !== null && (
              <div className="mt-1 text-[11px] font-mono text-slate-500">
                Latency: {connectionStatus.latencyMs} ms
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Secondary Tabbed Settings Card */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
          {(
            [
              { id: 'api', label: 'Portal & Session' },
              { id: 'thresholds', label: 'Verification Thresholds' },
              { id: 'endpoints', label: 'Gateway & API Endpoints' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-6">
          {activeTab === 'api' && (
            <form onSubmit={handleSave} className="max-w-2xl space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Dock Door Identifier
                  </label>
                  <input
                    type="text"
                    value={draft.dockDoorId}
                    onChange={(e) =>
                      setDraft({ ...draft, dockDoorId: e.target.value })
                    }
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Reader ID
                  </label>
                  <input
                    type="text"
                    value={draft.readerId}
                    onChange={(e) =>
                      setDraft({ ...draft, readerId: e.target.value })
                    }
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Session ID Filter (optional)
                  </label>
                  <input
                    type="text"
                    value={draft.activeSessionId}
                    onChange={(e) =>
                      setDraft({ ...draft, activeSessionId: e.target.value })
                    }
                    placeholder="Blank = all sessions"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </form>
          )}

          {activeTab === 'thresholds' && (
            <form onSubmit={handleSave} className="max-w-2xl space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Deduplication Window (seconds)
                  </label>
                  <input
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
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Weak RSSI Threshold (dBm)
                  </label>
                  <input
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
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Minimum Read Count
                  </label>
                  <input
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
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Stationary Stray Persistence (s)
                  </label>
                  <input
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
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Thresholds</span>
              </button>
            </form>
          )}

          {activeTab === 'endpoints' && (
            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                Active gateway telemetry endpoints and optional warehouse REST routes detected on the configured host:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 font-mono">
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
                    className="border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {item.route}
                      </div>
                      <div className="font-sans text-slate-500 mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                    <span
                      className={`font-sans font-semibold whitespace-nowrap ${
                        item.active ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {item.active ? 'Active' : 'Optional'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
