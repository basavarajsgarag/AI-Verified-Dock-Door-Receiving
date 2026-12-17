import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Box,
  CheckCircle2,
  ClipboardList,
  Radio,
  ShieldCheck,
  Truck,
  Warehouse,
} from 'lucide-react';
import { useAppearance } from '../../context/AppearanceContext';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import {
  KpiMetricCard,
  ModuleOnboardingCard,
  SystemStatusBadge,
} from '../ui/CommonPrimitives';
import { ApiConnectionBanner, formatShortTime } from '../ui/StatusText';

import BANNER_DOCK_IMG from '../../assets/images/banner_warehouse_dock_1796741875412.jpg';

export const OverviewView: React.FC = () => {
  const { canAccessNav } = useAuth();
  const { appearance } = useAppearance();
  const {
    asns,
    asnProgressByNumber,
    activeAsn,
    analyses,
    exceptions,
    alerts,
    rfidEvents,
    objectDetectionMetrics,
    auditLogs,
    stackLight,
    systemHealth,
    settings,
    setActiveNav,
    setActiveAsnNumber,
    connectionStatus,
    isLoading,
    refreshAll,
    visitedModules,
    markModuleVisited,
  } = useReceiving();

  const [showOnboarding, setShowOnboarding] = useState(
    !visitedModules.includes('overview')
  );
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  useEffect(() => {
    markModuleVisited('overview');
  }, [markModuleVisited]);

  const expectedCartons = activeAsn ? objectDetectionMetrics.totalExpected : 0;
  const totalExpectedCartons = useMemo(
    () =>
      asns.reduce(
        (sum, asn) =>
          sum + (asn.expectedCartonCount > 0 ? asn.expectedCartonCount : asn.expectedEpcs.length),
        0
      ),
    [asns]
  );
  const verifiedCartons = analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Received'
  ).length;
  const notObservedCount = objectDetectionMetrics.unreadExpected;
  const progressPct = objectDetectionMetrics.detectionRatePct;
  const openExceptionsCount = exceptions.filter((e) => !e.resolved).length;
  const activeAlertsCount = alerts.filter((a) => !a.acknowledged).length;

  const uniqueDetectedTags = objectDetectionMetrics.uniqueDetectedEpcs;

  const isDemoMode = settings.operatingMode === 'demo';
  const isLiveConnected = !isDemoMode && connectionStatus.state === 'connected';

  const hasTelemetrySupport =
    isDemoMode || isLiveConnected || rfidEvents.length > 0;
  const hasReceivingKpiData = Boolean(activeAsn) && hasTelemetrySupport;
  const kpiUnavailableReason = !activeAsn
    ? 'Create or select an ASN manifest in ASN Management to compute carton reconciliation metrics.'
    : 'Live API host is offline or connecting. Receiving KPIs are hidden until telemetry resumes.';

  const antennaReadCounts = useMemo(() => {
    const counts = [0, 0, 0, 0];
    for (const ev of rfidEvents) {
      if (ev.antenna >= 1 && ev.antenna <= 4) {
        counts[ev.antenna - 1] += ev.readCount;
      }
    }
    return counts;
  }, [rfidEvents]);

  const shipmentSparkBars = useMemo(() => {
    if (asns.length === 0) return undefined;
    const maxCartons = Math.max(1, ...asns.map((a) => a.expectedCartonCount));
    return asns
      .slice(0, 6)
      .map((a) => Math.round((a.expectedCartonCount / maxCartons) * 100));
  }, [asns]);

  const antennaSparkBars = useMemo(() => {
    const maxAnt = Math.max(1, ...antennaReadCounts);
    if (antennaReadCounts.every((c) => c === 0)) return undefined;
    return antennaReadCounts.map((c) => Math.round((c / maxAnt) * 100));
  }, [antennaReadCounts]);

  const efficiencySparkBars = useMemo(() => {
    if (!hasReceivingKpiData || expectedCartons <= 0) return undefined;
    return [
      Math.round((verifiedCartons / expectedCartons) * 100),
      Math.round(
        (objectDetectionMetrics.uniqueExpectedDetected / expectedCartons) * 100
      ),
      Math.round(progressPct),
    ];
  }, [
    hasReceivingKpiData,
    expectedCartons,
    verifiedCartons,
    objectDetectionMetrics.uniqueExpectedDetected,
    progressPct,
  ]);

  // Smooth Receiving Activity curve derived strictly from real RFID events (grouped chronologically) or ASN progress
  const activitySeries = useMemo(() => {
    if (rfidEvents.length > 0) {
      const sorted = [...rfidEvents].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
      const bucketCount = Math.min(7, Math.max(4, sorted.length));
      const chunkSize = Math.max(1, Math.ceil(sorted.length / bucketCount));
      const points: Array<{ label: string; reads: number; detailTime: string }> = [];
      let cumulative = 0;

      for (let i = 0; i < sorted.length; i += chunkSize) {
        const slice = sorted.slice(i, i + chunkSize);
        const sliceReads = slice.reduce((acc, ev) => acc + (ev.readCount || 1), 0);
        cumulative += sliceReads;
        const lastEv = slice[slice.length - 1];
        points.push({
          label: formatShortTime(lastEv.timestamp).slice(0, 5),
          reads: cumulative,
          detailTime: formatShortTime(lastEv.timestamp),
        });
      }
      return points;
    }

    if (asns.length > 0 && hasTelemetrySupport) {
      return asns.slice(0, 5).map((asn) => ({
        label: asn.asnNumber.replace('ASN-', '#'),
        reads: asn.expectedCartonCount,
        detailTime: asn.dockDoor,
      }));
    }

    return [];
  }, [rfidEvents, asns, hasTelemetrySupport]);

  const chartGeometry = useMemo(() => {
    if (activitySeries.length === 0) return null;
    const width = 560;
    const height = 160;
    const padX = 36;
    const padY = 18;
    const maxVal = Math.max(1, ...activitySeries.map((p) => p.reads));
    const stepX =
      activitySeries.length > 1
        ? (width - padX * 2) / (activitySeries.length - 1)
        : 0;

    const coords = activitySeries.map((pt, idx) => {
      const x =
        activitySeries.length === 1 ? width / 2 : padX + idx * stepX;
      const y =
        height - padY - (pt.reads / maxVal) * (height - padY * 2);
      return { ...pt, x, y };
    });

    // Smooth cubic bezier path through data points
    let linePath = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cpX = (prev.x + curr.x) / 2;
      linePath += ` C ${cpX} ${prev.y}, ${cpX} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    const last = coords[coords.length - 1];
    const first = coords[0];
    const areaPath = `${linePath} L ${last.x} ${height - padY} L ${first.x} ${
      height - padY
    } Z`;

    return { width, height, padY, maxVal, coords, linePath, areaPath };
  }, [activitySeries]);

  const activePointIndex =
    hoveredPointIdx !== null && chartGeometry && chartGeometry.coords[hoveredPointIdx]
      ? hoveredPointIdx
      : chartGeometry
      ? chartGeometry.coords.length - 1
      : 0;

  const nextAction = useMemo(() => {
    if (!activeAsn) {
      return {
        label: 'Select or Create ASN',
        target: 'asn' as const,
        summary: 'No active ASN selected for dock reconciliation.',
      };
    }
    if (settings.operatingMode === 'live' && connectionStatus.state !== 'connected') {
      return {
        label: 'Configure Live Gateway',
        target: 'settings' as const,
        summary: 'Live gateway connection requires configuration or retry.',
      };
    }
    if (openExceptionsCount > 0) {
      return {
        label: `Resolve Exceptions (${openExceptionsCount})`,
        target: 'exceptions' as const,
        summary: `${openExceptionsCount} open exception(s) require operator inspection before WMS commit.`,
      };
    }
    if (expectedCartons > 0 && verifiedCartons >= expectedCartons && stackLight === 'Green') {
      return {
        label: 'View Verification Summary',
        target: 'verification' as const,
        summary: 'All expected cartons verified inbound at the dock door.',
      };
    }
    return {
      label: 'Open RFID Verification',
      target: 'verification' as const,
      summary: 'Inspect rule-based EPC matching against live portal reads.',
    };
  }, [
    activeAsn,
    settings.operatingMode,
    connectionStatus.state,
    openExceptionsCount,
    expectedCartons,
    verifiedCartons,
    stackLight,
  ]);

  const recentActivity = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'rfid-ok' | 'rfid-warn' | 'audit';
      title: string;
      detail: string;
      time: string;
      sortMs: number;
    }> = [];

    for (const ev of rfidEvents.slice(0, 5)) {
      const isWeak = ev.rssiDbm <= settings.weakRssiThresholdDbm;
      items.push({
        id: `rfid-${ev.id}`,
        kind: isWeak ? 'rfid-warn' : 'rfid-ok',
        title: isWeak ? 'Weak RFID Signal' : 'RFID tag detected',
        detail: `EPC: ${ev.epc} · ANT-${ev.antenna} (${ev.rssiDbm} dBm)`,
        time: formatShortTime(ev.timestamp),
        sortMs: new Date(ev.timestamp).getTime() || 0,
      });
    }

    for (const log of auditLogs.slice(0, 4)) {
      items.push({
        id: `aud-${log.id}`,
        kind: 'audit',
        title: log.action,
        detail: `${log.target} · ${log.actor}`,
        time: formatShortTime(log.timestamp),
        sortMs: new Date(log.timestamp).getTime() || 0,
      });
    }

    return items.sort((a, b) => b.sortMs - a.sortMs).slice(0, 4);
  }, [rfidEvents, auditLogs, settings.weakRssiThresholdDbm]);

  const renderAsnStatusBadge = (status: string) => {
    if (status === 'Verified' || status === 'Committed') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-[#0E834B] text-[12px] font-semibold whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    }
    if (status === 'Verification Required') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#FBE2A8] bg-[#FEF7E6] text-[#855800] text-[12px] font-semibold whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Exception</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#C5DAFA] bg-[#EBF3FF] text-[#1D56B8] text-[12px] font-semibold whitespace-nowrap">
        <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <ApiConnectionBanner
        status={connectionStatus}
        operatingMode={settings.operatingMode}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      {/* 1. Warehouse Truck & Loading Dock Banner */}
      <section
        aria-label="Warehouse Overview Hero"
        className="surface-solid relative overflow-hidden rounded-2xl min-h-[148px] flex items-center"
      >
        {/* Background Dock & Truck Photography on the Right */}
        <div className="absolute inset-0 bg-gradient-to-r from-white via-[#EFF5FC] to-[#DCEBFF]">
          {!bannerImgFailed && (
            <img
              src={BANNER_DOCK_IMG}
              alt="Semi freight truck arriving at warehouse loading Dock Door 04 with RFID portal arch and stacked pallets"
              referrerPolicy="no-referrer"
              onError={() => setBannerImgFailed(true)}
              className="w-full h-full object-cover object-right"
            />
          )}
          {/* Left-side gradient scrim for crisp 4.5:1+ contrast on text */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-white via-white/92 to-white/12"
          />
        </div>

        <div className="relative z-10 w-full px-5 sm:px-6 py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-xl min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#0B398C] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Warehouse className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-lg sm:text-2xl font-bold text-[#0F172A] tracking-tight">
                AI-Verified Dock-Door Receiving
              </h2>
              <p className="text-xs sm:text-[15px] text-[#334155] leading-snug">
                Real-time RFID, AI verification and warehouse visibility ·{' '}
                <span className="font-semibold text-[#0F172A]">{settings.dockDoorId}</span>
                {activeAsn ? ` · ${activeAsn.asnNumber} (${activeAsn.supplier})` : ''}
              </p>
              <div className="pt-1.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveNav(nextAction.target)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-4 py-1.5 rounded-full bg-[#0B398C] text-white text-xs font-semibold hover:bg-[#082C6E] transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                >
                  <span>{nextAction.label}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {canAccessNav('monitoring') && (
                  <button
                    type="button"
                    onClick={() => setActiveNav('monitoring')}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full border border-[#D6E3F3] bg-white/95 text-xs font-semibold text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#1D56B8]" aria-hidden="true" />
                    <span className="tabular-nums">Alerts ({activeAlertsCount})</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* First-Time / Empty-State Onboarding */}
      {(showOnboarding || (asns.length === 0 && rfidEvents.length === 0)) && (
        <ModuleOnboardingCard
          title="Getting Started with Dock-Door Receiving"
          description="Connect live UHF telemetry or select an inbound ASN manifest to reconcile cartons through deterministic RFID + optical IR gates."
          isEmptyState={asns.length === 0 && rfidEvents.length === 0}
          onDismiss={
            asns.length > 0 || rfidEvents.length > 0
              ? () => setShowOnboarding(false)
              : undefined
          }
          actionLabel={asns.length === 0 ? 'Create First ASN Manifest' : undefined}
          onAction={asns.length === 0 ? () => setActiveNav('asn') : undefined}
          steps={[
            'Confirm your Live API Host connection (or switch to Simulated Mode in Settings if testing offline).',
            'Select or create an ASN shipment manifest with expected carton EPCs in ASN Management.',
            'Monitor 3D dock portal reads in Live Monitoring and reconcile cartons in RFID Verification.',
          ]}
        />
      )}

      {/* 2. Four KPI Cards: Active Shipments, Expected Cartons, Detected RFID Tags, Receiving Efficiency */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiMetricCard
          icon={Truck}
          accentTone="orange"
          label="Active Shipments"
          available={asns.length > 0}
          value={asns.length}
          subtext={
            activeAsn
              ? `Active: ${activeAsn.asnNumber} · ${activeAsn.dockDoor}`
              : `${asns.length} ASN manifest(s) queued`
          }
          unavailableReason="No ASN manifest created yet. Open ASN Management to define expected shipments."
          sparkBars={shipmentSparkBars}
        />

        <KpiMetricCard
          icon={Box}
          accentTone="purple"
          label="Expected Cartons"
          available={asns.length > 0}
          value={activeAsn ? expectedCartons : totalExpectedCartons}
          subtext={
            activeAsn
              ? `${totalExpectedCartons} total across ${asns.length} ASN(s)`
              : 'Total manifested cartons'
          }
          unavailableReason="Select or create an ASN manifest to view expected carton quantities."
          sparkBars={shipmentSparkBars}
        />

        <KpiMetricCard
          icon={Radio}
          accentTone="orange"
          label="Detected RFID Tags"
          available={hasTelemetrySupport}
          value={uniqueDetectedTags}
          subtext={`${objectDetectionMetrics.uniqueExpectedDetected} expected · ${objectDetectionMetrics.extraEpcs} extra · ${objectDetectionMetrics.duplicateReads} dup reads`}
          unavailableReason="Live API host offline. RFID read counts resume once telemetry connects."
          sparkBars={antennaSparkBars}
        />

        <KpiMetricCard
          icon={ShieldCheck}
          accentTone="purple"
          label="Detection Rate"
          available={hasReceivingKpiData}
          value={`${progressPct}%`}
          subtext={`${objectDetectionMetrics.uniqueExpectedDetected} of ${expectedCartons} expected · ${notObservedCount} unread`}
          unavailableReason={kpiUnavailableReason}
          sparkBars={efficiencySparkBars}
        />
      </div>

      {/* 3. Receiving Activity + Recent Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Receiving Activity Area Chart */}
        <section className="lg:col-span-7 surface-solid rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Activity className="w-4 h-4 text-[#0B398C] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F172A] truncate">
                Receiving Activity
              </h3>
            </div>
            <SystemStatusBadge status={systemHealth.operationalStatus} size="sm" />
          </div>

          {!chartGeometry ? (
            <div className="py-10 text-center text-xs text-[#475569] space-y-1">
              <Radio className="w-5 h-5 text-[#64748B] mx-auto" aria-hidden="true" />
              <div className="font-semibold text-[#0F172A]">No Telemetry Trend Yet</div>
              <p>Connect Live API or select an ASN to view receiving read curves.</p>
            </div>
          ) : (
            <div className="mt-3 flex-1 flex flex-col justify-between">
              <div className="relative">
                <svg
                  viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                  className="w-full h-44 overflow-visible"
                  role="img"
                  aria-label="Receiving tag activity curve"
                >
                  <defs>
                    <linearGradient id="receivingAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={appearance.graphColors.expected} stopOpacity="0.24" />
                      <stop offset="100%" stopColor={appearance.graphColors.expected} stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {[0.25, 0.5, 0.75].map((ratio) => {
                    const y =
                      chartGeometry.padY +
                      ratio * (chartGeometry.height - chartGeometry.padY * 2);
                    return (
                      <line
                        key={ratio}
                        x1="8"
                        y1={y}
                        x2={chartGeometry.width - 8}
                        y2={y}
                        stroke="#D6E3F3"
                        strokeDasharray="3 3"
                      />
                    );
                  })}

                  <path d={chartGeometry.areaPath} fill="url(#receivingAreaGrad)" />
                  <path
                    d={chartGeometry.linePath}
                    fill="none"
                    stroke={appearance.graphColors.expected}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  {chartGeometry.coords.map((pt, idx) => {
                    const isFocused = idx === activePointIndex;
                    return (
                      <g
                        key={`${pt.label}-${idx}`}
                        onMouseEnter={() => setHoveredPointIdx(idx)}
                        onMouseLeave={() => setHoveredPointIdx(null)}
                        className="cursor-pointer"
                      >
                        {isFocused && (
                          <line
                            x1={pt.x}
                            y1={pt.y}
                            x2={pt.x}
                            y2={chartGeometry.height - chartGeometry.padY}
                            stroke={appearance.graphColors.expected}
                            strokeDasharray="3 3"
                            strokeOpacity="0.5"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isFocused ? 5 : 3.5}
                          fill={isFocused ? appearance.graphColors.expected : '#FFFFFF'}
                          stroke={appearance.graphColors.expected}
                          strokeWidth="2"
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* Active Point Callout */}
                {chartGeometry.coords[activePointIndex] && (
                  <div className="mt-1 flex items-center justify-between text-[13px] bg-[#EFF5FC] border border-[#D6E3F3] rounded-lg px-3 py-1.5">
                    <span className="text-[#475569]">
                      {rfidEvents.length > 0 ? 'Cumulative reads' : 'Expected cartons'}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[#0F172A]">
                      {chartGeometry.coords[activePointIndex].reads} ·{' '}
                      <span style={{ color: appearance.graphColors.expected }}>
                        {chartGeometry.coords[activePointIndex].detailTime}
                      </span>
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[12px] font-mono tabular-nums text-[#475569] pt-2">
                {chartGeometry.coords.map((pt, i) => (
                  <span key={i} className="truncate">
                    {pt.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Recent Activity Feed */}
        <section className="lg:col-span-5 surface-solid rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D6E3F3]">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-[#0B398C] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F172A] truncate">
                Recent Activity Feed
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('rfid')}
              className="text-xs font-semibold text-[#1D56B8] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#475569] flex-1 flex flex-col items-center justify-center">
              <Radio className="w-5 h-5 text-[#64748B] mb-1.5" aria-hidden="true" />
              <div className="font-semibold text-[#0F172A]">No recent events</div>
              <p className="mt-0.5">RFID detections and audits will appear here.</p>
            </div>
          ) : (
            <div className="relative flex-1 pt-3 space-y-3">
              <div
                aria-hidden="true"
                className="absolute left-[4px] top-5 bottom-4 w-px bg-[#D6E3F3]"
              />
              {recentActivity.map((item) => (
                <div key={item.id} className="relative pl-4 flex items-start gap-2.5 text-xs">
                  <span
                    className={`absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                      item.kind === 'rfid-warn'
                        ? 'bg-[#E5484D]'
                        : item.kind === 'rfid-ok'
                        ? 'bg-[#16B86A]'
                        : 'bg-[#1D56B8]'
                    }`}
                  />
                  <span className="font-mono tabular-nums text-[12px] text-[#475569] shrink-0 pt-0.5">
                    {item.time}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] truncate">
                      {item.title}
                    </div>
                    <div className="text-[13px] text-[#475569] font-mono truncate">
                      {item.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 4. ASN Management */}
      <section className="surface-solid rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#D6E3F3] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#0B398C]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F172A]">
                ASN Management ({asns.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('asn')}
              className="text-xs font-semibold text-[#1D56B8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {asns.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#475569]">
              No ASNs created yet. Open ASN Management to register inbound shipments.
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#D6E3F3] max-h-[340px] overflow-y-auto">
                {asns.map((asn) => {
                  const isSelected = asn.asnNumber === activeAsn?.asnNumber;
                  const prog = asnProgressByNumber[asn.asnNumber];
                  const detectedVal =
                    prog?.detectedCount ??
                    (isSelected
                      ? verifiedCartons
                      : asn.arrivalStatus === 'Verified' || asn.arrivalStatus === 'Committed'
                      ? asn.expectedCartonCount
                      : 0);
                  return (
                    <button
                      key={asn.id}
                      type="button"
                      onClick={() => setActiveAsnNumber(asn.asnNumber)}
                      className={`w-full p-3.5 text-left flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected ? 'bg-[#DCEBFF]/60' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-xs text-[#0F172A]">
                          {asn.asnNumber} · {asn.dockDoor}
                        </div>
                        <div className="text-[13px] text-[#475569] truncate">
                          {asn.supplier} · {detectedVal}/{asn.expectedCartonCount} arrived
                        </div>
                      </div>
                      {renderAsnStatusBadge(asn.arrivalStatus)}
                    </button>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto max-h-[360px] overflow-y-auto flex-1">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3] sticky top-0">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">ASN ID</th>
                      <th className="py-2.5 px-2.5 font-semibold">Supplier</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right">Expected</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right">Detected</th>
                      <th className="py-2.5 px-2.5 font-semibold">Dock</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6E3F3]">
                    {asns.map((asn) => {
                      const isSelected = asn.asnNumber === activeAsn?.asnNumber;
                      const prog = asnProgressByNumber[asn.asnNumber];
                      const detectedVal =
                        prog?.detectedCount ??
                        (isSelected
                          ? verifiedCartons
                          : asn.arrivalStatus === 'Verified' || asn.arrivalStatus === 'Committed'
                          ? asn.expectedCartonCount
                          : 0);
                      return (
                        <tr
                          key={asn.id}
                          onClick={() => setActiveAsnNumber(asn.asnNumber)}
                          className={`cursor-pointer transition-colors hover:bg-[#EFF5FC] ${
                            isSelected ? 'bg-[#DCEBFF]/45' : ''
                          }`}
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                            {asn.asnNumber}
                          </td>
                          <td className="py-2.5 px-2.5 text-[#334155] truncate max-w-[200px]">
                            {asn.supplier}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono tabular-nums text-right text-[#0F172A]">
                            {asn.expectedCartonCount}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono tabular-nums text-right font-semibold text-[#0F172A]">
                            {detectedVal}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[#475569] whitespace-nowrap">
                            {asn.dockDoor.replace('Dock Door ', '')}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {renderAsnStatusBadge(asn.arrivalStatus)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
      </section>
    </div>
  );
};
