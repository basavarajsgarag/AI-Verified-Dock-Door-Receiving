import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Layers,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { ModuleOnboardingCard } from '../ui/CommonPrimitives';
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
    visitedModules,
    markModuleVisited,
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

  const hasTelemetryData =
    connectionStatus.state === 'connected' || annotatedRfidEvents.length > 0;
  const showOnboarding =
    !visitedModules.includes('rfid') || annotatedRfidEvents.length === 0;

  const handleCopyEpc = async (epc: string) => {
    try {
      await navigator.clipboard.writeText(epc);
      setCopiedEpc(epc);
      window.setTimeout(() => setCopiedEpc(null), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const renderEventStatus = (isDup: boolean, isWeak: boolean) => {
    if (isDup) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#D6E3F3] bg-[#EFF5FC] text-[#475569] text-xs font-medium whitespace-nowrap">
          <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Deduplicated ({settings.dedupWindowSeconds}s)</span>
        </span>
      );
    }
    if (isWeak) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#FBE2A8] bg-[#FEF7E6] text-[#855800] text-xs font-semibold whitespace-nowrap">
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Weak Signal</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-[#0E834B] text-xs font-semibold whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>Primary Read</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <ApiConnectionBanner
        status={connectionStatus}
        operatingMode={settings.operatingMode}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      {/* Prioritize Reader Freshness & Stable Stream Controls */}
      <section className="surface-solid rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">
                Reader Freshness · {readerSerial || settings.readerId}
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#D6E3F3] bg-[#EFF5FC] text-[12px] font-mono font-semibold text-[#0F172A]">
                <Clock className="w-3 h-3 text-[#0B398C]" aria-hidden="true" />
                <span className="tabular-nums">{formatUtcTime(latestBatchReceivedAt)}</span>
              </span>
            </div>
            <p className="text-xs text-[#475569] truncate">
              Source: {settings.apiHost.trim() || settings.rfidLatestUrl || 'Local stream'} · Polling {settings.pollingIntervalMs} ms
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleAutoPoll}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer whitespace-nowrap transition-colors ${
                settings.autoPoll
                  ? 'bg-[#0B398C] text-white border-[#0B398C] hover:bg-[#082C6E]'
                  : 'bg-white text-[#0F172A] border-[#D6E3F3] hover:bg-[#EFF5FC]'
              }`}
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{settings.autoPoll ? 'Pause Live Polling' : 'Resume Live Polling'}</span>
            </button>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-medium border border-[#D6E3F3] bg-white text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer whitespace-nowrap"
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
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-medium border border-[#D6E3F3] bg-white text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
              <span>Clear Log</span>
            </button>
          </div>
        </div>

        {!hasTelemetryData ? (
          <div className="pt-3 border-t border-[#D6E3F3] text-xs text-[#475569]">
            Reader telemetry counters are hidden because no live gateway stream or buffered RFID reads are currently available.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 pt-3 border-t border-[#D6E3F3] text-xs">
            <div>
              <div className="text-[#475569]">Latest Snapshot</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#0F172A] mt-0.5">
                {latestBatchCount}
              </div>
            </div>
            <div>
              <div className="text-[#475569]">History Batches</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#0F172A] mt-0.5">
                {historyBatchCount}
              </div>
            </div>
            <div>
              <div className="text-[#475569]">Unique EPCs</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#0B398C] mt-0.5">
                {uniqueEpcsCount}
              </div>
            </div>
            <div>
              <div className="text-[#475569]">Deduplicated</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#0E834B] mt-0.5">
                {deduplicatedRfidEvents.length}
              </div>
            </div>
            <div>
              <div className="text-[#475569]">Suppressed Repeats</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#1D56B8] mt-0.5">
                {duplicateReadCount}
              </div>
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-[#D6E3F3] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#0F172A]">Deduplication Window:</span>
            <select
              value={settings.dedupWindowSeconds}
              onChange={(e) =>
                updateSettings({
                  ...settings,
                  dedupWindowSeconds: Number(e.target.value),
                })
              }
              aria-label="Deduplication window"
              className="min-h-[44px] sm:min-h-[36px] border border-[#D6E3F3] rounded-xl px-2.5 py-1.5 bg-white font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
            >
              <option value={0}>Off (0s)</option>
              <option value={5}>5 seconds</option>
              <option value={10}>10 seconds</option>
              <option value={15}>15 seconds</option>
              <option value={30}>30 seconds</option>
              <option value={60}>60 seconds</option>
            </select>
          </div>
          <div className="text-[#475569] font-mono tabular-nums">
            Weak RSSI floor: {settings.weakRssiThresholdDbm} dBm
          </div>
        </div>
      </section>

      {showOnboarding && (
        <ModuleOnboardingCard
          title="Live UHF RFID Stream"
          description="Monitor raw and deduplicated UHF tag reads streamed from the four-antenna portal reader."
          isEmptyState={annotatedRfidEvents.length === 0}
          steps={[
            'Confirm Live API gateway host connectivity in Settings.',
            'Toggle between Raw and Deduplicated reads or filter by antenna port (ANT-1..4) and RSSI dBm.',
            'Copy EPC identifiers cleanly with leading zeros preserved.',
          ]}
          actionLabel={annotatedRfidEvents.length === 0 ? 'Configure Gateway' : undefined}
          onAction={
            annotatedRfidEvents.length === 0 ? () => setActiveNav('settings') : undefined
          }
          onDismiss={
            visitedModules.includes('rfid') ? undefined : () => markModuleVisited('rfid')
          }
        />
      )}

      {/* Raw / Deduplicated Toggle + Filters + Event Stream */}
      <div className="surface-solid rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[#D6E3F3] flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 bg-[#EFF5FC] border border-[#D6E3F3] rounded-full">
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                aria-pressed={viewMode === 'raw'}
                className={`min-h-[36px] px-3.5 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'raw'
                    ? 'bg-[#0B398C] text-white shadow-2xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Raw Reads ({annotatedRfidEvents.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('dedup')}
                aria-pressed={viewMode === 'dedup'}
                className={`min-h-[36px] px-3.5 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'dedup'
                    ? 'bg-[#0B398C] text-white shadow-2xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Deduplicated ({deduplicatedRfidEvents.length})
              </button>
            </div>

            <div className="inline-flex items-center p-1 bg-[#EFF5FC] border border-[#D6E3F3] rounded-full">
              {(
                [
                  { id: 'all', label: 'All Feeds' },
                  { id: 'latest', label: 'Latest' },
                  { id: 'history', label: 'History' },
                ] as const
              ).map((scope) => (
                <button
                  key={scope.id}
                  type="button"
                  onClick={() => setStreamScope(scope.id)}
                  aria-pressed={streamScope === scope.id}
                  className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    streamScope === scope.id
                      ? 'bg-[#1D56B8] text-white shadow-2xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {scope.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="relative flex-1 sm:flex-initial">
              <Search
                className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchEpc}
                onChange={(e) => setSearchEpc(e.target.value)}
                placeholder="Filter EPC..."
                className="w-full sm:w-48 min-h-[44px] sm:min-h-[36px] pl-8 pr-8 py-1.5 border border-[#D6E3F3] bg-[#EFF5FC] rounded-xl font-mono text-[#0F172A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
              />
              {searchEpc && (
                <button
                  type="button"
                  onClick={() => setSearchEpc('')}
                  aria-label="Clear EPC filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 inline-flex items-center justify-center rounded text-[#64748B] hover:text-[#0F172A] hover:bg-white cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <select
              value={antennaFilter}
              onChange={(e) => setAntennaFilter(e.target.value)}
              aria-label="Filter by antenna"
              className="min-h-[44px] sm:min-h-[36px] border border-[#D6E3F3] rounded-xl px-2.5 py-1.5 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
            >
              <option value="ALL">All Antennas</option>
              <option value="1">ANT-1</option>
              <option value="2">ANT-2</option>
              <option value="3">ANT-3</option>
              <option value="4">ANT-4</option>
            </select>

            <label className="flex items-center gap-2 text-[#475569]">
              <span>Min RSSI:</span>
              <select
                value={rssiMin}
                onChange={(e) => setRssiMin(Number(e.target.value))}
                className="min-h-[44px] sm:min-h-[36px] border border-[#D6E3F3] rounded-xl px-2.5 py-1.5 bg-white font-mono text-[#0F172A]"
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
          <div className="p-10 text-center text-xs text-[#475569]">
            <div className="font-semibold text-[#0F172A] text-sm">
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
          <>
            {/* Mobile Stacked Cards (no horizontal scroll) */}
            <div className="md:hidden divide-y divide-[#D6E3F3]">
              {filteredEvents.map((ev) => {
                const isWeak = ev.rssiDbm <= settings.weakRssiThresholdDbm;
                return (
                  <div key={ev.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-[#0F172A] select-all truncate">
                          {ev.epc}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyEpc(ev.epc)}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#D6E3F3] text-[#475569] cursor-pointer"
                          aria-label={`Copy EPC ${ev.epc}`}
                        >
                          {copiedEpc === ev.epc ? (
                            <Check className="w-3.5 h-3.5 text-[#16B86A]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      {renderEventStatus(Boolean(ev.isDuplicateInWindow), isWeak)}
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-[13px] bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl px-3 py-2">
                      <div>
                        <div className="font-sans text-[#475569]">Antenna</div>
                        <div className="font-semibold text-[#0F172A]">ANT-{ev.antenna}</div>
                      </div>
                      <div>
                        <div className="font-sans text-[#475569]">RSSI</div>
                        <div
                          className={`font-semibold ${
                            isWeak ? 'text-[#855800]' : 'text-[#0E834B]'
                          }`}
                        >
                          {ev.rssiDbm} dBm
                        </div>
                      </div>
                      <div>
                        <div className="font-sans text-[#475569]">Time</div>
                        <div className="text-[#0F172A]">{formatShortTime(ev.timestamp)}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto max-h-[620px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3] sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Timestamp (UTC)</th>
                    <th className="py-3 px-4 font-semibold">EPC</th>
                    <th className="py-3 px-4 font-semibold">Antenna</th>
                    <th className="py-3 px-4 font-semibold">RSSI</th>
                    <th className="py-3 px-4 font-semibold text-right">Reads</th>
                    <th className="py-3 px-4 font-semibold">Reader</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Feed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E3F3]">
                  {filteredEvents.map((ev) => {
                    const isWeak = ev.rssiDbm <= settings.weakRssiThresholdDbm;
                    return (
                      <tr key={ev.id} className="hover:bg-[#EFF5FC]">
                        <td
                          className="py-2.5 px-4 font-mono tabular-nums text-[#475569] whitespace-nowrap"
                          title={formatUtcTime(ev.timestamp)}
                        >
                          {formatShortTime(ev.timestamp)}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <span className="select-all">{ev.epc}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopyEpc(ev.epc)}
                              title="Copy EPC"
                              className="p-1 text-[#475569] hover:text-[#0B398C] rounded cursor-pointer"
                              aria-label={`Copy EPC ${ev.epc}`}
                            >
                              {copiedEpc === ev.epc ? (
                                <Check className="w-3.5 h-3.5 text-[#16B86A]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#0F172A] whitespace-nowrap">
                          ANT-{ev.antenna}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              isWeak
                                ? 'text-[#855800] font-semibold'
                                : 'text-[#0E834B] font-medium'
                            }
                          >
                            {ev.rssiDbm} dBm
                          </span>
                          {ev.rssiRaw !== undefined && ev.rssiRaw > 0 && (
                            <span className="text-[#475569] ml-1.5">({ev.rssiRaw})</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#0F172A]">
                          {ev.readCount}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#475569] whitespace-nowrap">
                          {ev.serialNo || ev.readerId}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {renderEventStatus(Boolean(ev.isDuplicateInWindow), isWeak)}
                        </td>
                        <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                          {ev.source}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
