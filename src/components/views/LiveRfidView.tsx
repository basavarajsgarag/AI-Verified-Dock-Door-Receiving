import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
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

  const uniqueEpcsCount = useMemo(
    () => new Set(annotatedRfidEvents.map((e) => e.epc)).size,
    [annotatedRfidEvents]
  );

  const handleCopyEpc = async (epc: string) => {
    try {
      await navigator.clipboard.writeText(epc);
      setCopiedEpc(epc);
      window.setTimeout(() => setCopiedEpc(null), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="space-y-6">
      <ApiConnectionBanner
        status={connectionStatus}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      {/* Live UHF Portal Reader Feed & Deduplication Card */}
      <section className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Live UHF Portal Reader Feed ({readerSerial || settings.readerId})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live telemetry from {settings.apiHost.trim() || settings.rfidLatestUrl} · Latest batch:{' '}
              {formatUtcTime(latestBatchReceivedAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleAutoPoll}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
                settings.autoPoll
                  ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                  : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{settings.autoPoll ? 'Pause Live Polling' : 'Resume Live Polling'}</span>
            </button>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={clearRfidLog}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Log</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-slate-100 text-xs">
          <div>
            <div className="text-slate-500">Latest Snapshot</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {latestBatchCount}
            </div>
          </div>
          <div>
            <div className="text-slate-500">History Batches</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {historyBatchCount}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Unique EPCs</div>
            <div className="text-xl font-bold font-mono tabular-nums text-blue-700 mt-0.5">
              {uniqueEpcsCount}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Deduplicated Events</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {deduplicatedRfidEvents.length}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Suppressed Repeats</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-700 mt-0.5">
              {duplicateReadCount}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-700">Deduplication Window:</span>
            <select
              value={settings.dedupWindowSeconds}
              onChange={(e) =>
                updateSettings({
                  ...settings,
                  dedupWindowSeconds: Number(e.target.value),
                })
              }
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value={0}>Off (0s)</option>
              <option value={5}>5 seconds</option>
              <option value={10}>10 seconds</option>
              <option value={15}>15 seconds</option>
              <option value={30}>30 seconds</option>
              <option value={60}>60 seconds</option>
            </select>
          </div>
          <div className="text-slate-500 font-mono">
            Polling interval: {settings.pollingIntervalMs} ms
          </div>
        </div>
      </section>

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
                ? 'No RFID events match the current filter'
                : 'No live RFID stream connected'}
            </div>
            <p className="mt-1">
              {connectionStatus.state === 'connected'
                ? 'Incoming events will appear automatically as the gateway publishes UHF RFID telemetry.'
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
