import React, { useMemo, useState } from 'react';
import { Play, Plus, Radio, Search, Trash2 } from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { formatShortTime, SimulatedNoticeBanner } from '../ui/StatusText';

export const LiveRfidView: React.FC = () => {
  const {
    annotatedRfidEvents,
    deduplicatedRfidEvents,
    duplicateReadCount,
    settings,
    updateSettings,
    isStreaming,
    toggleStream,
    injectSingleRfidEvent,
    clearRfidEvents,
    runScenario,
  } = useReceiving();

  const [viewMode, setViewMode] = useState<'raw' | 'dedup'>('raw');
  const [searchEpc, setSearchEpc] = useState('');
  const [antennaFilter, setAntennaFilter] = useState<string>('ALL');
  const [rssiMin, setRssiMin] = useState<number>(-90);

  // Manual event injector state
  const [injectEpc, setInjectEpc] = useState('EPC004');
  const [injectAntenna, setInjectAntenna] = useState<1 | 2 | 3 | 4>(2);
  const [injectRssi, setInjectRssi] = useState(-51);
  const [injectCount, setInjectCount] = useState(3);

  const sourceList =
    viewMode === 'dedup' ? deduplicatedRfidEvents : annotatedRfidEvents;

  const filteredEvents = useMemo(() => {
    const q = searchEpc.trim().toUpperCase();
    return sourceList.filter((ev) => {
      if (q && !ev.epc.toUpperCase().includes(q)) return false;
      if (antennaFilter !== 'ALL' && ev.antenna !== Number(antennaFilter))
        return false;
      if (ev.rssiDbm < rssiMin) return false;
      return true;
    });
  }, [sourceList, searchEpc, antennaFilter, rssiMin]);

  const handleInjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    injectSingleRfidEvent({
      epc: injectEpc,
      antenna: injectAntenna,
      rssiDbm: injectRssi,
      readCount: injectCount,
    });
  };

  return (
    <div className="space-y-6">
      <SimulatedNoticeBanner
        title="Simulated UHF Reader Stream (4-Port Portal)"
        description={`Connected via ${settings.hardwareMode.rfid} adapter (${settings.readerId}). Events are simulated locally; deduplication window is ${settings.dedupWindowSeconds}s for session ${settings.activeSessionId}.`}
      />

      {/* Top Controls & Manual Event Injector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Portal Reader Controls & Deduplication
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Toggle continuous simulated reads or adjust the session deduplication window.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleStream}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap ${
                  isStreaming
                    ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isStreaming ? 'Stop Simulated Stream' : 'Start Simulated Stream'}</span>
              </button>
              <button
                type="button"
                onClick={clearRfidEvents}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear Log</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-xs">
            <div>
              <div className="text-slate-500">Raw Read Events</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {annotatedRfidEvents.length}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Deduplicated Unique EPCs/Windows</div>
              <div className="text-xl font-bold font-mono tabular-nums text-blue-700 mt-0.5">
                {deduplicatedRfidEvents.length}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Suppressed Repeat Reads</div>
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
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value={0}>Off (0s)</option>
                <option value={5}>5 seconds</option>
                <option value={10}>10 seconds</option>
                <option value={15}>15 seconds</option>
                <option value={30}>30 seconds</option>
                <option value={60}>60 seconds</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => runScenario('stationary_stray')}
                className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline cursor-pointer"
              >
                <Play className="w-3 h-3" />
                <span>Simulate Stray Tag Burst</span>
              </button>
            </div>
          </div>
        </section>

        {/* Inject Single Simulated Read */}
        <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Inject Simulated Tag Read
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-3">
            Test deduplication, weak signal alerts, or unexpected EPC detection.
          </p>
          <form onSubmit={handleInjectSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">EPC</label>
                <input
                  type="text"
                  value={injectEpc}
                  onChange={(e) => setInjectEpc(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Antenna</label>
                <select
                  value={injectAntenna}
                  onChange={(e) =>
                    setInjectAntenna(Number(e.target.value) as 1 | 2 | 3 | 4)
                  }
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value={1}>ANT-1 (Left)</option>
                  <option value={2}>ANT-2 (Right)</option>
                  <option value={3}>ANT-3 (Top)</option>
                  <option value={4}>ANT-4 (Aux)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  RSSI (dBm)
                </label>
                <input
                  type="number"
                  min={-90}
                  max={-25}
                  value={injectRssi}
                  onChange={(e) => setInjectRssi(Number(e.target.value))}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Read Count
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={injectCount}
                  onChange={(e) => setInjectCount(Number(e.target.value))}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-blue-600 text-white font-medium hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Emit Simulated RFID Event</span>
            </button>
          </form>
        </section>
      </div>

      {/* Filters & Stream Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Segmented View Toggle */}
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start">
            <button
              type="button"
              onClick={() => setViewMode('raw')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'raw'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Raw Events ({annotatedRfidEvents.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('dedup')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'dedup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Deduplicated Session ({deduplicatedRfidEvents.length})
            </button>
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
                className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-md font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              value={antennaFilter}
              onChange={(e) => setAntennaFilter(e.target.value)}
              className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                className="border border-slate-300 rounded-md px-2 py-1.5 bg-white font-mono text-slate-800"
              >
                <option value={-90}>Any (-90 dBm)</option>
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
              No RFID events match the current filter
            </div>
            <p className="mt-1">
              Start the simulated stream, inject a tag read, or adjust your RSSI/antenna filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp (UTC)</th>
                  <th className="py-2.5 px-4 font-semibold">EPC Identifier</th>
                  <th className="py-2.5 px-4 font-semibold">Antenna</th>
                  <th className="py-2.5 px-4 font-semibold">RSSI (dBm)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Read Count</th>
                  <th className="py-2.5 px-4 font-semibold">Session Dedup</th>
                  <th className="py-2.5 px-4 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvents.map((ev) => {
                  const isWeak = ev.rssiDbm <= settings.weakRssiThresholdDbm;
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatShortTime(ev.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {ev.epc}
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
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-800">
                        {ev.readCount}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {ev.isDuplicateInWindow ? (
                          <span className="text-slate-500">
                            Deduplicated ({settings.dedupWindowSeconds}s window)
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
