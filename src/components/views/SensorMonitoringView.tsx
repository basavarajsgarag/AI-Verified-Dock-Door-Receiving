import React from 'react';
import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { PortalSchematic } from '../PortalSchematic';
import { ApiConnectionBanner, formatShortTime } from '../ui/StatusText';

export const SensorMonitoringView: React.FC = () => {
  const {
    irEvents,
    rfidEvents,
    passage,
    stackLight,
    connectionStatus,
    isLoading,
    refreshAll,
    triggerIrPassage,
    setActiveNav,
  } = useReceiving();

  const latestIr1 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-1');
  const latestIr2 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-2');

  const ir1Blocked = latestIr1?.state === 'Interrupted';
  const ir2Blocked = latestIr2?.state === 'Interrupted';

  return (
    <div className="space-y-6">
      <ApiConnectionBanner
        status={connectionStatus}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      {/* Live Sensor Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              IR-1 · Outer Yard Gate
            </span>
            <span
              className={`text-xs font-semibold ${
                ir1Blocked ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {ir1Blocked ? 'Interrupted' : 'Beam Clear'}
            </span>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600">
            Last Event: {latestIr1 ? formatShortTime(latestIr1.timestamp) : 'None'}
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              IR-2 · Inner Dock Gate
            </span>
            <span
              className={`text-xs font-semibold ${
                ir2Blocked ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {ir2Blocked ? 'Interrupted' : 'Beam Clear'}
            </span>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600">
            Last Event: {latestIr2 ? formatShortTime(latestIr2.timestamp) : 'None'}
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-500">
            Inferred Pallet Direction
          </div>
          <div
            className={`text-lg font-bold ${
              passage.direction === 'Outbound / Reverse'
                ? 'text-red-700'
                : passage.direction === 'Inbound'
                ? 'text-emerald-700'
                : 'text-slate-800'
            }`}
          >
            {passage.direction}
          </div>
          <p className="text-xs text-slate-600 leading-snug">
            {passage.sequenceSummary}
          </p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 space-y-2">
          <div className="text-xs font-medium text-slate-500">
            Pallet Passage Status
          </div>
          <div className="text-lg font-bold text-slate-900">
            {passage.status}
          </div>
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => triggerIrPassage('Inbound')}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Simulate Inbound (IR-1 → IR-2)</span>
            </button>
            <button
              type="button"
              onClick={() => triggerIrPassage('Reverse')}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-red-50/70 border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100/70 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Simulate Reverse (IR-2 → IR-1)</span>
            </button>
          </div>
        </div>
      </div>

      <PortalSchematic
        passage={passage}
        irEvents={irEvents}
        recentReads={rfidEvents}
        stackLight={stackLight}
      />

      {/* Optical Event Log */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              IR / Photoelectric Sensor Event Log
            </h3>
            <p className="text-xs text-slate-500">
              Live optical break-beam transitions from API host
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {irEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No IR sensor events received from the live API host.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4 font-semibold">Timestamp (UTC)</th>
                  <th className="py-3 px-4 font-semibold">Transit Sequence</th>
                  <th className="py-3 px-4 font-semibold">Sensor</th>
                  <th className="py-3 px-4 font-semibold">Location</th>
                  <th className="py-3 px-4 font-semibold">State</th>
                  <th className="py-3 px-4 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...irEvents].reverse().map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatShortTime(ev.timestamp)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {ev.transitSequenceId}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {ev.sensorId}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                      {ev.sensorLabel}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          ev.state === 'Interrupted'
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {ev.state}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                      {ev.source}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
