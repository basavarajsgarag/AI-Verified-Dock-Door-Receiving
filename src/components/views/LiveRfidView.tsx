import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Info,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { ApiConnectionBanner, formatShortTime, formatUtcTime } from '../ui/StatusText';

export const LiveRfidView: React.FC = () => {
  const {
    annotatedRfidEvents,
    deduplicatedRfidEvents,
    duplicateReadCount,
    latestBatchReceivedAt,
    latestBatchCount,
    historyBatchCount,
    readerSerial,
    settings,
    updateSettings,
    toggleAutoPoll,
    refreshAll,
    emitRfidEvent,
    triggerStrayTagBurst,
    clearRfidLog,
    isLoading,
    connectionStatus,
    setActiveNav,
  } = useReceiving();

  const [viewMode, setViewMode] = useState<'raw' | 'dedup'>('raw');
  const [streamScope, setStreamScope] = useState<'all' | 'latest' | 'history'>('all');
  const [searchEpc, setSearchEpc] = useState('');
  const [antennaFilter, setAntennaFilter] = useState<string>('ALL');
  const [rssiMin, setRssiMin] = useState<number>(-95);
  const [copiedEpc, setCopiedEpc] = useState<string | null>(null);

  // Inject Tag Read form state
  const [injectEpc, setInjectEpc] = useState('EPC004');
  const [injectAntenna, setInjectAntenna] = useState<1 | 2 | 3 | 4>(2);
  const [injectRssi, setInjectRssi] = useState<number>(-51);
  const [injectReadCount, setInjectReadCount] = useState<number>(3);

  const sourceList =
    viewMode === 'dedup' ? deduplicatedRfidEvents : annotatedRfidEvents;

  const filteredEvents = useMemo(() => {
    const q = searchEpc.trim().toUpperCase();
    return sourceList.filter((ev) => {
      if (streamScope === 'latest' && ev.batchType !== 'latest') return false;
      if (streamScope === 'history' && ev.batchType !== 'history') return false;
      if (q && !ev.epc.toUpperCase().includes(q)) return false;
      if (antennaFilter !== 'ALL' && ev.antenna !== Number(antennaFilter))
        return false;
      if (ev.rssiDbm < rssiMin) return false;
      return true;
    });
  }, [sourceList, streamScope, searchEpc, antennaFilter, rssiMin]);

  const handleCopyEpc = async (epc: string) => {
    try {
      await navigator.clipboard.writeText(epc);
      setCopiedEpc(epc);
      window.setTimeout(() => setCopiedEpc(null), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleInjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!injectEpc.trim()) return;
    emitRfidEvent({
      epc: injectEpc,
      antenna: injectAntenna,
      rssiDbm: injectRssi,
      readCount: injectReadCount,
    });
  };

  return (
    <div className="space-y-6">
      {connectionStatus.state !== 'connected' ? (
        <ApiConnectionBanner
          status={connectionStatus}
          onOpenSettings={() => setActiveNav('settings')}
          onRetry={() => void refreshAll()}
          isLoading={isLoading}
        />
      ) : (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-3 text-xs text-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Info className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">
              <span className="font-semibold text-slate-900">
                Live UHF Reader Stream (4-Port Portal):
              </span>{' '}
              Connected to {settings.apiHost.trim() || settings.rfidLatestUrl} (Reader{' '}
              <span className="font-mono">{readerSerial || settings.readerId}</span>). Deduplication
              window is {settings.dedupWindowSeconds}s · Latest batch: {latestBatchCount} reads at{' '}
              {formatUtcTime(latestBatchReceivedAt)} ({historyBatchCount} history batches).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-blue-700 font-medium hover:bg-blue-50 shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      )}

      {/* Reference 2-Column Portal Controls + Inject Tag Read Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Card: Portal Reader Controls & Deduplication */}
        <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Portal Reader Controls & Deduplication
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Toggle continuous live gateway reads or adjust the session deduplication window.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleAutoPoll}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                  settings.autoPoll
                    ? 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
                    : 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                }`}
              >
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{settings.autoPoll ? 'Pause Live Stream' : 'Start Live Stream'}</span>
              </button>
              <button
                type="button"
                onClick={clearRfidLog}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear Log</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-t border-b border-slate-100 text-xs">
            <div>
              <div className="text-slate-500">Raw Read Events</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {annotatedRfidEvents.length}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Deduplicated Unique EPCs/Windows</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-blue-600 mt-1">
                {deduplicatedRfidEvents.length}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Suppressed Repeat Reads</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {duplicateReadCount}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="font-medium text-slate-700">Deduplication Window:</span>
              <select
                value={settings.dedupWindowSeconds}
                onChange={(e) =>
                  updateSettings({
                    ...settings,
                    dedupWindowSeconds: Number(e.target.value),
                  })
                }
                className="border border-slate-200 rounded-lg px-3 py-1.5 bg-white font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value={0}>Off (0s)</option>
                <option value={5}>5 seconds</option>
                <option value={10}>10 seconds</option>
                <option value={15}>15 seconds</option>
                <option value={30}>30 seconds</option>
                <option value={60}>60 seconds</option>
              </select>
            </div>

            <button
              type="button"
              onClick={triggerStrayTagBurst}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Simulate Stray Tag Burst</span>
            </button>
          </div>
        </section>

        {/* Right Card: Inject Simulated Tag Read */}
        <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Inject Simulated Tag Read
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Test deduplication, weak signal alerts, or unexpected EPC detection.
            </p>
          </div>

          <form onSubmit={handleInjectSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">EPC</label>
                <input
                  type="text"
                  value={injectEpc}
                  onChange={(e) => setInjectEpc(e.target.value)}
                  placeholder="EPC004"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Antenna</label>
                <select
                  value={injectAntenna}
                  onChange={(e) =>
                    setInjectAntenna(Number(e.target.value) as 1 | 2 | 3 | 4)
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value={1}>ANT-1 (Left)</option>
                  <option value={2}>ANT-2 (Right)</option>
                  <option value={3}>ANT-3 (Inner)</option>
                  <option value={4}>ANT-4 (Overhead)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  RSSI (dBm)
                </label>
                <input
                  type="number"
                  min={-95}
                  max={-20}
                  value={injectRssi}
                  onChange={(e) => setInjectRssi(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Read Count
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={injectReadCount}
                  onChange={(e) => setInjectReadCount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Emit Simulated RFID Event</span>
            </button>
          </form>
        </section>
      </div>

      {/* Filters & Stream Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'raw'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Raw Reads ({annotatedRfidEvents.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('dedup')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'dedup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Deduplicated Session ({deduplicatedRfidEvents.length})
              </button>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All Feeds' },
                  { id: 'latest', label: 'Latest (/latest)' },
                  { id: 'history', label: 'History (/history)' },
                ] as const
              ).map((scope) => (
                <button
                  key={scope.id}
                  type="button"
                  onClick={() => setStreamScope(scope.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    streamScope === scope.id
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {scope.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchEpc}
                onChange={(e) => setSearchEpc(e.target.value)}
                placeholder="Filter EPC..."
                className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              value={antennaFilter}
              onChange={(e) => setAntennaFilter(e.target.value)}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="ALL">All Antennas</option>
              <option value="1">ANT-1</option>
              <option value="2">ANT-2</option>
              <option value="3">ANT-3</option>
              <option value="4">ANT-4</option>
            </select>

            <label className="flex items-center gap-2 text-slate-600">
              <span>Min RSSI:</span>
              <select
                value={rssiMin}
                onChange={(e) => setRssiMin(Number(e.target.value))}
                className="border border-slate-200 rounded-lg px-2 py-1.5 bg-white font-mono text-slate-800"
              >
                <option value={-95}>Any (-95 dBm)</option>
                <option value={-75}>≥ -75 dBm</option>
                <option value={-65}>≥ -65 dBm</option>
                <option value={-55}>≥ -55 dBm</option>
              </select>
            </label>
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <div className="font-semibold text-slate-800 text-sm">
              {connectionStatus.state === 'connected'
                ? 'No RFID events in current view'
                : 'No live RFID stream connected'}
            </div>
            <p className="mt-1">
              {connectionStatus.state === 'connected'
                ? 'Incoming gateway events or injected tag reads will appear here.'
                : 'Configure your live API host in Settings to stream RFID reads.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[620px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 text-slate-500 border-b border-slate-100 sticky top-0">
                <tr>
                  <th className="py-3 px-4 font-semibold">Reader Time</th>
                  <th className="py-3 px-4 font-semibold">EPC Identifier</th>
                  <th className="py-3 px-4 font-semibold">Antenna</th>
                  <th className="py-3 px-4 font-semibold">RSSI (dBm / Raw)</th>
                  <th className="py-3 px-4 font-semibold text-right">Read Count</th>
                  <th className="py-3 px-4 font-semibold">Reader S/N</th>
                  <th className="py-3 px-4 font-semibold">Session Dedup</th>
                  <th className="py-3 px-4 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvents.map((ev) => {
                  const isWeak = ev.rssiDbm <= settings.weakRssiThresholdDbm;
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatShortTime(ev.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span>{ev.epc}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyEpc(ev.epc)}
                            title="Copy EPC"
                            className="p-1 text-slate-400 hover:text-blue-600 rounded cursor-pointer"
                          >
                            {copiedEpc === ev.epc ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        ANT-{ev.antenna}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            isWeak
                              ? 'text-amber-700 font-semibold'
                              : 'text-emerald-700 font-medium'
                          }
                        >
                          {ev.rssiDbm} dBm
                        </span>
                        {ev.rssiRaw !== undefined && ev.rssiRaw > 0 && (
                          <span className="text-slate-400 ml-1.5">({ev.rssiRaw})</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-800">
                        {ev.readCount}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {ev.serialNo || ev.readerId}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {ev.isDuplicateInWindow ? (
                          <span className="text-slate-500">
                            Deduplicated ({settings.dedupWindowSeconds}s)
                          </span>
                        ) : (
                          <span className="text-blue-700 font-medium">Primary Read</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                        {ev.source}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
