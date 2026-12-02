import React from 'react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { PortalSchematic } from '../PortalSchematic';
import { formatShortTime, SimulatedNoticeBanner } from '../ui/StatusText';

export const SensorMonitoringView: React.FC = () => {
  const {
    irEvents,
    rfidEvents,
    passage,
    stackLight,
    triggerIrEvent,
    simulateIrPassage,
    clearIrEvents,
    settings,
  } = useReceiving();

  const latestIr1 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-1');
  const latestIr2 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-2');

  const ir1Blocked = latestIr1?.state === 'Interrupted';
  const ir2Blocked = latestIr2?.state === 'Interrupted';

  return (
    <div className="space-y-6">
      <SimulatedNoticeBanner
        title="Simulated Dual Photoelectric Break-Beam Gate"
        description={`Connected via ${settings.hardwareMode.sensors} adapter. Optical sensor order (IR-1 Outer vs. IR-2 Inner) provides independent ground-truth pallet direction.`}
      />

      {/* Sensor Status & Direction Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* IR-1 Card */}
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 space-y-3">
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
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => triggerIrEvent('IR-1', 'Interrupted')}
              className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Break Beam
            </button>
            <button
              type="button"
              onClick={() => triggerIrEvent('IR-1', 'Cleared')}
              className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Clear Beam
            </button>
          </div>
        </div>

        {/* IR-2 Card */}
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 space-y-3">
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
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => triggerIrEvent('IR-2', 'Interrupted')}
              className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Break Beam
            </button>
            <button
              type="button"
              onClick={() => triggerIrEvent('IR-2', 'Cleared')}
              className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Clear Beam
            </button>
          </div>
        </div>

        {/* Inferred Direction */}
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

        {/* Passage Status & Quick Sequence Triggers */}
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 space-y-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">
              Pallet Passage Status
            </div>
            <div className="text-base font-bold text-slate-900 mt-1">
              {passage.status}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => simulateIrPassage('Inbound')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Simulate Inbound (IR-1 → IR-2)</span>
            </button>
            <button
              type="button"
              onClick={() => simulateIrPassage('Outbound')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-red-300 bg-red-50 text-red-800 text-xs font-medium hover:bg-red-100 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Simulate Reverse (IR-2 → IR-1)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Schematic */}
      <PortalSchematic
        passage={passage}
        irEvents={irEvents}
        recentReads={rfidEvents}
        stackLight={stackLight}
      />

      {/* Optical Event Log */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              IR / Photoelectric Sensor Event Log
            </h3>
            <p className="text-xs text-slate-500">
              Ordered break-beam transitions used for optical transit timing
            </p>
          </div>
          <button
            type="button"
            onClick={clearIrEvents}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Sensor Log</span>
          </button>
        </div>

        {irEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No IR sensor events recorded. Use the controls above to simulate an inbound or reverse optical sequence.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp (UTC)</th>
                  <th className="py-2.5 px-4 font-semibold">Transit Sequence</th>
                  <th className="py-2.5 px-4 font-semibold">Sensor</th>
                  <th className="py-2.5 px-4 font-semibold">Location</th>
                  <th className="py-2.5 px-4 font-semibold">State</th>
                  <th className="py-2.5 px-4 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...irEvents].reverse().map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50">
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
