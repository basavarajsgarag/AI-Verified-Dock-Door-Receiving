import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  RefreshCw,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { DockPortal3D } from '../DockPortal3D';
import { ModuleOnboardingCard, SystemStatusBadge } from '../ui/CommonPrimitives';
import { ApiConnectionBanner, formatShortTime } from '../ui/StatusText';

export const SensorMonitoringView: React.FC<{ embedded?: boolean }> = ({
  embedded = false,
}) => {
  const {
    activeAsn,
    analyses,
    irEvents,
    rfidEvents,
    passage,
    stackLight,
    overallSummary,
    systemHealth,
    endpointSupport,
    settings,
    connectionStatus,
    isLoading,
    refreshAll,
    setActiveNav,
    visitedModules,
    markModuleVisited,
  } = useReceiving();

  const [showOnboarding, setShowOnboarding] = useState(
    !visitedModules.includes('sensors')
  );

  useEffect(() => {
    markModuleVisited('sensors');
  }, [markModuleVisited]);

  const latestIr1 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-1');
  const latestIr2 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-2');

  const ir1Blocked = latestIr1?.state === 'Interrupted';
  const ir2Blocked = latestIr2?.state === 'Interrupted';

  const observedCount = analyses.filter((a) => a.status === 'Received').length;

  return (
    <div className="space-y-6">
      {!embedded && (
        <ApiConnectionBanner
          status={connectionStatus}
          operatingMode={settings.operatingMode}
          onOpenSettings={() => setActiveNav('settings')}
          onRetry={() => void refreshAll()}
          isLoading={isLoading}
        />
      )}

      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              3D Portal &amp; IR Sensor Monitoring
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Optical IR break-beam sequence, stack light status, and interactive 3D dock portal schematic.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('verification')}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#D6E3F3] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer whitespace-nowrap"
            >
              ← RFID Verification
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('wms')}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#0B398C] text-white text-xs font-semibold hover:bg-[#082C6E] cursor-pointer whitespace-nowrap transition-colors"
            >
              WMS Integration →
            </button>
          </div>
        </div>
      )}

      {/* Priority 1: Gate State (IR-1 & IR-2) & Passage Direction */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className={`rounded-2xl border p-4 space-y-2 ${
            stackLight === 'Red'
              ? 'bg-[#FDECEC] border-[#F8C4C6]'
              : 'surface-solid'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
              <Compass className="w-3.5 h-3.5 text-[#0B398C]" aria-hidden="true" />
              <span>Passage Direction &amp; Health</span>
            </span>
            <SystemStatusBadge status={systemHealth.operationalStatus} size="sm" />
          </div>
          <div
            className={`text-lg font-bold ${
              passage.direction === 'Outbound / Reverse' || stackLight === 'Red'
                ? 'text-[#B92D32]'
                : passage.direction === 'Inbound'
                ? 'text-[#0E834B]'
                : 'text-[#0F172A]'
            }`}
          >
            {settings.operatingMode === 'live' && connectionStatus.state === 'error'
              ? systemHealth.statusLabel
              : passage.direction}
          </div>
          <p className="text-xs text-[#475569] leading-snug">
            Stack Light: <strong className="text-[#0F172A]">{stackLight}</strong> ·{' '}
            {settings.operatingMode === 'live' && connectionStatus.state === 'error'
              ? overallSummary
              : `${systemHealth.statusLabel} · ${passage.sequenceSummary}`}
          </p>
        </div>

        <div className="surface-solid rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">
              IR-1 · Outer Yard Gate
            </span>
            {ir1Blocked ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#F8C4C6] bg-[#FDECEC] text-xs font-semibold text-[#B92D32]">
                <AlertTriangle className="w-3.5 h-3.5 text-[#E5484D] shrink-0" aria-hidden="true" />
                <span>Interrupted</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-xs font-semibold text-[#0E834B]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" aria-hidden="true" />
                <span>Beam Clear</span>
              </span>
            )}
          </div>
          <div className="text-xs font-mono tabular-nums text-[#475569]">
            Last Event: {latestIr1 ? formatShortTime(latestIr1.timestamp) : 'None'}
          </div>
        </div>

        <div className="surface-solid rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">
              IR-2 · Inner Dock Gate
            </span>
            {ir2Blocked ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#F8C4C6] bg-[#FDECEC] text-xs font-semibold text-[#B92D32]">
                <AlertTriangle className="w-3.5 h-3.5 text-[#E5484D] shrink-0" aria-hidden="true" />
                <span>Interrupted</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-xs font-semibold text-[#0E834B]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" aria-hidden="true" />
                <span>Beam Clear</span>
              </span>
            )}
          </div>
          <div className="text-xs font-mono tabular-nums text-[#475569]">
            Last Event: {latestIr2 ? formatShortTime(latestIr2.timestamp) : 'None'}
          </div>
        </div>
      </div>

      {(showOnboarding || (!endpointSupport.sensors && irEvents.length === 0)) && (
        <ModuleOnboardingCard
          title="3D Warehouse Dock-Door & Sensor Telemetry"
          description="Interactive 3D portal reflecting live stack light health, 4-antenna UHF read zones, optical IR-1/IR-2 break beams, and pallet direction."
          isEmptyState={!endpointSupport.sensors && irEvents.length === 0}
          onDismiss={
            irEvents.length > 0 ? () => setShowOnboarding(false) : undefined
          }
          steps={[
            'Drag to orbit or select camera presets (Overview, Portal Gate, Pallet, Top Plan) below the 3D scene.',
            'Click any portal component (antennas, stack light, IR bollards, or pallet cartons) to inspect its live role.',
            'Stack light and operational status mirror the same system health checks shown on Overview and Verification Matrix.',
          ]}
        />
      )}

      {/* Priority 2: Scan-Friendly Optical Event Timeline */}
      <div className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D6E3F3] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Optical Gate Transit Timeline
            </h3>
            <p className="text-xs text-[#475569]">
              Chronological IR-1 and IR-2 break-beam transitions from dock portal
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-4 py-1.5 rounded-full border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {irEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#475569]">
            No IR sensor events received from the live API host.
          </div>
        ) : (
          <>
            {/* Mobile Timeline Cards */}
            <div className="md:hidden divide-y divide-[#D6E3F3]">
              {[...irEvents].reverse().map((ev) => (
                <div key={ev.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#0F172A]">
                      {ev.sensorId} · {ev.sensorLabel}
                    </span>
                    {ev.state === 'Interrupted' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#F8C4C6] bg-[#FDECEC] text-[#B92D32] font-semibold">
                        <AlertTriangle className="w-3 h-3 text-[#E5484D]" aria-hidden="true" />
                        <span>{ev.state}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-[#0E834B] font-semibold">
                        <Activity className="w-3 h-3 text-[#16B86A]" aria-hidden="true" />
                        <span>{ev.state}</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[13px] font-mono text-[#475569] tabular-nums">
                    <span>{ev.transitSequenceId}</span>
                    <span>{formatShortTime(ev.timestamp)}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Timestamp (UTC)</th>
                    <th className="py-3 px-4 font-semibold">Transit Sequence</th>
                    <th className="py-3 px-4 font-semibold">Sensor</th>
                    <th className="py-3 px-4 font-semibold">Location</th>
                    <th className="py-3 px-4 font-semibold">State</th>
                    <th className="py-3 px-4 font-semibold">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E3F3]">
                  {[...irEvents].reverse().map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#EFF5FC]/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#475569] whitespace-nowrap">
                        {formatShortTime(ev.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#0F172A] whitespace-nowrap">
                        {ev.transitSequenceId}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                        {ev.sensorId}
                      </td>
                      <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                        {ev.sensorLabel}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {ev.state === 'Interrupted' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#F8C4C6] bg-[#FDECEC] text-xs font-semibold text-[#B92D32]">
                            <AlertTriangle className="w-3 h-3 text-[#E5484D]" aria-hidden="true" />
                            <span>{ev.state}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-xs font-semibold text-[#0E834B]">
                            <CheckCircle2 className="w-3 h-3 text-[#16B86A]" aria-hidden="true" />
                            <span>{ev.state}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                        {ev.source}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Priority 3: Interactive 3D Dock-Door Portal Visualization */}
      <DockPortal3D
        dockDoorId={settings.dockDoorId}
        stackLight={stackLight}
        operationalStatus={systemHealth.operationalStatus}
        connectionStatus={connectionStatus}
        operatingMode={settings.operatingMode}
        passage={passage}
        irEvents={irEvents}
        recentReads={rfidEvents}
        expectedCartonCount={activeAsn?.expectedCartonCount || 5}
        observedCartonCount={observedCount}
      />
    </div>
  );
};
