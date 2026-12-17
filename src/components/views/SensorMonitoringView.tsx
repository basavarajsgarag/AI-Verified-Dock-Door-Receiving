import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Compass,
  FlaskConical,
  Info,
  RefreshCw,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import {
  computeOpticalSensorMetrics,
  computeTwoDoorTransitTracking,
  createDemoThreeSensorEvents,
  createDemoTwoDoorEvents,
  formatDurationMs,
} from '../../engine/receivingMetricsEngine';
import { inferPalletPassage } from '../../engine/verificationEngine';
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
    objectDetectionMetrics,
    opticalSensorMetrics: liveOpticalMetrics,
    passage: livePassage,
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
    !visitedModules.includes('verification')
  );
  const [demoIrMode, setDemoIrMode] = useState<'off' | 'IN' | 'OUT'>('off');
  const [showTwoDoorDemo, setShowTwoDoorDemo] = useState<boolean>(false);

  useEffect(() => {
    markModuleVisited('verification');
  }, [markModuleVisited]);

  const activeIrEvents = useMemo(() => {
    if (demoIrMode === 'off') return irEvents;
    return createDemoThreeSensorEvents(demoIrMode);
  }, [demoIrMode, irEvents]);

  const isIrDemoActive = demoIrMode !== 'off';

  const activeOpticalMetrics = useMemo(() => {
    if (!isIrDemoActive) return liveOpticalMetrics;
    return computeOpticalSensorMetrics(
      activeIrEvents,
      objectDetectionMetrics.uniqueDetectedEpcs
    );
  }, [
    isIrDemoActive,
    liveOpticalMetrics,
    activeIrEvents,
    objectDetectionMetrics.uniqueDetectedEpcs,
  ]);

  const activePassage = useMemo(
    () => (isIrDemoActive ? inferPalletPassage(activeIrEvents) : livePassage),
    [isIrDemoActive, activeIrEvents, livePassage]
  );

  const demoTwoDoorEvents = useMemo(
    () =>
      showTwoDoorDemo
        ? createDemoTwoDoorEvents(activeAsn?.expectedEpcs || [])
        : [],
    [showTwoDoorDemo, activeAsn?.expectedEpcs]
  );

  const twoDoorSummary = useMemo(
    () =>
      computeTwoDoorTransitTracking(
        demoTwoDoorEvents,
        activeAsn?.expectedEpcs
      ),
    [demoTwoDoorEvents, activeAsn?.expectedEpcs]
  );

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
          </div>
        </div>
      )}

      {/* Priority 1: Passage Direction, Unique Carton vs Sensor Trigger Guardrail, & 3 Optical Sensors */}
      <div className="space-y-4">
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            stackLight === 'Red' && !isIrDemoActive
              ? 'bg-[#FDECEC] border-[#F8C4C6]'
              : 'surface-solid'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
                <Compass className="w-3.5 h-3.5 text-[#0B398C]" aria-hidden="true" />
                <span>Optical Gate Sequence &amp; Movement Direction</span>
              </span>
              {isIrDemoActive ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#FBE2A8] bg-[#FEF7E6] text-[11px] font-bold text-[#855800]">
                  <FlaskConical className="w-3 h-3" aria-hidden="true" />
                  <span>DEMO SIMULATION (3-SENSOR)</span>
                </span>
              ) : (
                <SystemStatusBadge status={systemHealth.operationalStatus} size="sm" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDemoIrMode(demoIrMode === 'IN' ? 'off' : 'IN')}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                  demoIrMode === 'IN'
                    ? 'bg-[#855800] text-white border-[#855800]'
                    : 'bg-white text-[#0F172A] border-[#D6E3F3] hover:bg-[#EFF5FC]'
                }`}
              >
                {demoIrMode === 'IN' ? 'Stop 3-Sensor IN Demo' : 'Simulate 3-Sensor IN'}
              </button>
              <button
                type="button"
                onClick={() => setDemoIrMode(demoIrMode === 'OUT' ? 'off' : 'OUT')}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                  demoIrMode === 'OUT'
                    ? 'bg-[#855800] text-white border-[#855800]'
                    : 'bg-white text-[#0F172A] border-[#D6E3F3] hover:bg-[#EFF5FC]'
                }`}
              >
                {demoIrMode === 'OUT' ? 'Stop 3-Sensor OUT Demo' : 'Simulate 3-Sensor OUT'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3">
              <div className="text-[#475569]">Movement Direction</div>
              <div
                className={`text-base font-bold mt-0.5 ${
                  activeOpticalMetrics.movementDirection === 'OUT'
                    ? 'text-[#B92D32]'
                    : activeOpticalMetrics.movementDirection === 'IN'
                    ? 'text-[#0E834B]'
                    : 'text-[#0F172A]'
                }`}
              >
                {activeOpticalMetrics.movementDirection}{' '}
                <span className="text-xs font-normal text-[#475569]">
                  ({activePassage.direction})
                </span>
              </div>
            </div>

            <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3">
              <div className="text-[#475569]">Activation Sequence</div>
              <div className="font-mono font-bold text-[#0F172A] mt-1">
                {activeOpticalMetrics.activationSequenceLabel}
              </div>
            </div>

            <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3">
              <div className="text-[#475569]">Optical Sensor Activations</div>
              <div className="font-mono tabular-nums font-bold text-[#0F172A] mt-0.5 text-base">
                {activeOpticalMetrics.totalInterruptions}{' '}
                <span className="text-xs font-normal text-[#475569]">
                  across {activeOpticalMetrics.passageCount} passage(s)
                </span>
              </div>
            </div>

            <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3">
              <div className="text-[#475569]">Unique Cartons (RFID)</div>
              <div className="font-mono tabular-nums font-bold text-[#0B398C] mt-0.5 text-base">
                {activeOpticalMetrics.uniqueCartonCount}{' '}
                <span className="text-xs font-normal text-[#475569]">
                  (3 sensor triggers ≠ 3 cartons)
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#475569] leading-snug">
            <strong className="text-[#0F172A]">Sequence Analysis:</strong>{' '}
            {isIrDemoActive
              ? activeOpticalMetrics.sequenceNote
              : settings.operatingMode === 'live' && connectionStatus.state === 'error'
              ? overallSummary
              : activeOpticalMetrics.sequenceNote}
          </p>
        </div>

        {/* Individual Sensor 1, Sensor 2, Sensor 3 Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {activeOpticalMetrics.sensorList.map((sensor) => {
            const isBlocked = sensor.currentState === 'Interrupted';
            return (
              <div key={sensor.sensorId} className="surface-solid rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#475569]">
                    {sensor.sensorId} · {sensor.sensorLabel}
                  </span>
                  {isBlocked ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#F8C4C6] bg-[#FDECEC] text-xs font-semibold text-[#B92D32]">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#E5484D] shrink-0" aria-hidden="true" />
                      <span>Interrupted</span>
                    </span>
                  ) : sensor.currentState === 'Cleared' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-xs font-semibold text-[#0E834B]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" aria-hidden="true" />
                      <span>Beam Clear</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#D6E3F3] bg-[#EFF5FC] text-xs font-medium text-[#475569]">
                      <span>No Events</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-[#475569]">
                  <div>
                    Triggers: <strong className="text-[#0F172A]">{sensor.interruptedCount}</strong>
                  </div>
                  <div>
                    Cleared: <strong className="text-[#0F172A]">{sensor.clearedCount}</strong>
                  </div>
                </div>
                <div className="text-xs font-mono tabular-nums text-[#475569]">
                  First Trigger: {sensor.firstInterruptedAt ? formatShortTime(sensor.firstInterruptedAt) : 'None'}
                </div>
                <div className="text-xs font-mono tabular-nums text-[#475569]">
                  Last Event: {sensor.lastEventAt ? formatShortTime(sensor.lastEventAt) : 'None'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {(showOnboarding || (!endpointSupport.sensors && activeIrEvents.length === 0)) && (
        <ModuleOnboardingCard
          title="3D Warehouse Dock-Door & Sensor Telemetry"
          description="Interactive 3D portal reflecting live stack light health, 4-antenna UHF read zones, optical IR-1/IR-2/IR-3 break beams, and pallet direction."
          isEmptyState={!endpointSupport.sensors && activeIrEvents.length === 0}
          onDismiss={
            activeIrEvents.length > 0 ? () => setShowOnboarding(false) : undefined
          }
          steps={[
            'Drag to orbit or select camera presets (Overview, Portal Gate, Pallet, Top Plan) below the 3D scene.',
            'Click any portal component (antennas, stack light, IR bollards, or pallet cartons) to inspect its live role.',
            'Sensor triggers (IR-1..IR-3) track passage sequence and IN/OUT direction separately from unique RFID carton counts.',
          ]}
        />
      )}

      {/* Priority 2: Scan-Friendly Optical Event Timeline */}
      <div className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D6E3F3] flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Optical Gate Transit Timeline
              </h3>
              {isIrDemoActive && (
                <span className="px-2 py-0.5 rounded-full bg-[#FEF7E6] border border-[#FBE2A8] text-[11px] font-bold text-[#855800]">
                  DEMO SIMULATION
                </span>
              )}
            </div>
            <p className="text-xs text-[#475569]">
              Chronological IR-1, IR-2, and IR-3 break-beam transitions from dock portal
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

        {activeIrEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#475569]">
            No IR sensor events received from the live API host. Use &ldquo;Simulate 3-Sensor IN/OUT&rdquo; above to preview 3-sensor sequence calculations.
          </div>
        ) : (
          <>
            {/* Mobile Timeline Cards */}
            <div className="md:hidden divide-y divide-[#D6E3F3]">
              {[...activeIrEvents].reverse().map((ev) => (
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
                  {[...activeIrEvents].reverse().map((ev) => (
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

      {/* Two Dock-Door Event Tracking (Clearly Labelled Demo Simulation) */}
      <section className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D6E3F3] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[#0B398C]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Two Dock-Door EPC Transit Tracking
              </h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#FBE2A8] bg-[#FEF7E6] text-[11px] font-bold text-[#855800]">
                <FlaskConical className="w-3 h-3" aria-hidden="true" />
                <span>DEMO SIMULATION · NOT LIVE HARDWARE</span>
              </span>
            </div>
            <p className="text-xs text-[#475569]">
              Matches EPC IDs across Dock Door 1 &amp; Dock Door 2 (Transit Time = Door 2 Timestamp &minus; Door 1 Timestamp), handling duplicates, missing reads, unmatched EPCs, and reversed timestamps.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowTwoDoorDemo((v) => !v)}
            className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
              showTwoDoorDemo
                ? 'bg-[#855800] text-white border-[#855800]'
                : 'bg-[#0B398C] text-white border-[#0B398C] hover:bg-[#082C6E]'
            }`}
          >
            {showTwoDoorDemo ? 'Hide Demo Simulation' : 'Run Two-Door Demo Simulation'}
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3.5 text-xs text-[#334155] flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#1D56B8] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold text-[#0F172A]">
                Hardware &amp; API Requirements for Live Two-Door Operation
              </div>
              <p className="leading-relaxed">
                The current live UHF gateway provides single-door telemetry without a <code className="font-mono">dockDoor</code> field. Live two-door tracking requires: (1) separate UHF portals at Dock Door 1 and Dock Door 2 with distinct <code className="font-mono">readerId</code> / <code className="font-mono">dockDoor</code> identifiers, (2) NTP/PTP clock synchronization (&le; 50 ms drift) across both reader controllers, and (3) telemetry payloads exposing <code className="font-mono">dockDoor</code> (&quot;Dock Door 1&quot; | &quot;Dock Door 2&quot;) per read event.
              </p>
            </div>
          </div>

          {showTwoDoorDemo && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                <div className="bg-[#EAF9F1] border border-[#BCEAD3] rounded-xl p-3">
                  <div className="text-[#475569]">Matched</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#0E834B]">
                    {twoDoorSummary.matchedCount}
                  </div>
                </div>
                <div className="bg-[#FEF7E6] border border-[#FBE2A8] rounded-xl p-3">
                  <div className="text-[#475569]">Missing Door 1/2</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#855800]">
                    {twoDoorSummary.missingDoor1Count + twoDoorSummary.missingDoor2Count}
                  </div>
                </div>
                <div className="bg-[#EBF3FF] border border-[#C5DAFA] rounded-xl p-3">
                  <div className="text-[#475569]">Unmatched EPCs</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#1D56B8]">
                    {twoDoorSummary.unmatchedCount}
                  </div>
                </div>
                <div className="bg-[#FDECEC] border border-[#F8C4C6] rounded-xl p-3">
                  <div className="text-[#475569]">Invalid Sequence</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#B92D32]">
                    {twoDoorSummary.invalidSequenceCount}
                  </div>
                </div>
                <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3">
                  <div className="text-[#475569]">Duplicates Ignored</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#0F172A]">
                    {twoDoorSummary.duplicateEventsIgnored}
                  </div>
                </div>
                <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3">
                  <div className="text-[#475569]">Avg Transit Time</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#0B398C]">
                    {formatDurationMs(twoDoorSummary.avgTransitTimeMs)}
                  </div>
                </div>
              </div>

              {/* Mobile Cards for Two-Door Demo Simulation */}
              <div className="md:hidden divide-y divide-[#D6E3F3] border border-[#D6E3F3] rounded-xl overflow-hidden">
                {twoDoorSummary.records.map((rec) => (
                  <div key={rec.epc} className="p-3.5 space-y-2 text-xs bg-white">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#0F172A]">{rec.epc}</span>
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          rec.status === 'Matched'
                            ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                            : rec.status === 'Invalid Sequence'
                            ? 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                            : rec.status === 'Unmatched'
                            ? 'bg-[#EBF3FF] border-[#C5DAFA] text-[#1D56B8]'
                            : 'bg-[#FEF7E6] border-[#FBE2A8] text-[#855800]'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-[12px] bg-[#EFF5FC] border border-[#D6E3F3] rounded-lg px-2.5 py-2">
                      <div>
                        <span className="font-sans text-[#475569] block">Door 1</span>
                        <span className="text-[#0F172A]">
                          {rec.door1Timestamp ? formatShortTime(rec.door1Timestamp) : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="font-sans text-[#475569] block">Door 2</span>
                        <span className="text-[#0F172A]">
                          {rec.door2Timestamp ? formatShortTime(rec.door2Timestamp) : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="font-sans text-[#475569] block">Transit</span>
                        <span className="font-semibold text-[#0B398C]">
                          {rec.transitTimeFormatted}
                        </span>
                      </div>
                      <div>
                        <span className="font-sans text-[#475569] block">Dups Ignored</span>
                        <span className="text-[#0F172A]">{rec.duplicateEventsIgnored}</span>
                      </div>
                    </div>
                    <p className="text-[#475569] leading-snug">{rec.note}</p>
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop Table */}
              <div className="hidden md:block overflow-x-auto border border-[#D6E3F3] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3]">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">EPC (Simulated)</th>
                      <th className="py-2.5 px-3 font-semibold">Door 1 Time</th>
                      <th className="py-2.5 px-3 font-semibold">Door 2 Time</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Transit Time</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Dups</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6E3F3]">
                    {twoDoorSummary.records.map((rec) => (
                      <tr key={rec.epc} className="hover:bg-[#EFF5FC]/60">
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                          {rec.epc}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[#475569] whitespace-nowrap">
                          {rec.door1Timestamp ? formatShortTime(rec.door1Timestamp) : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[#475569] whitespace-nowrap">
                          {rec.door2Timestamp ? formatShortTime(rec.door2Timestamp) : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-[#0F172A] whitespace-nowrap">
                          {rec.transitTimeFormatted}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#475569]">
                          {rec.duplicateEventsIgnored}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              rec.status === 'Matched'
                                ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                                : rec.status === 'Invalid Sequence'
                                ? 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                                : rec.status === 'Unmatched'
                                ? 'bg-[#EBF3FF] border-[#C5DAFA] text-[#1D56B8]'
                                : 'bg-[#FEF7E6] border-[#FBE2A8] text-[#855800]'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[#475569]">{rec.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Priority 3: Interactive 3D Dock-Door Portal Visualization */}
      <DockPortal3D
        dockDoorId={settings.dockDoorId}
        stackLight={stackLight}
        operationalStatus={systemHealth.operationalStatus}
        connectionStatus={connectionStatus}
        operatingMode={settings.operatingMode}
        passage={activePassage}
        irEvents={activeIrEvents}
        recentReads={rfidEvents}
        expectedCartonCount={activeAsn?.expectedCartonCount || 5}
        observedCartonCount={observedCount}
      />
    </div>
  );
};
