import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Box,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FlaskConical,
  LineChart,
  Radio,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Truck,
  Warehouse,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import { evaluateAiModelPerformance } from '../../engine/modelEvaluation';
import {
  ConfidenceBadge,
  KpiMetricCard,
  ModuleOnboardingCard,
  SystemStatusBadge,
} from '../ui/CommonPrimitives';
import {
  ApiConnectionBanner,
  formatShortTime,
  formatUtcTime,
  VerificationStatusText,
} from '../ui/StatusText';

import BANNER_DOCK_IMG from '../../assets/images/banner_warehouse_dock_1796741875412.jpg';
import ISOMETRIC_DOCK_IMG from '../../assets/images/isometric_dock_portal_1796741874858.jpg';
import CARTON_INSPECTION_IMG from '../../assets/images/ai_carton_inspection_1796741876433.jpg';

export const OverviewView: React.FC = () => {
  const { canAccessNav } = useAuth();
  const {
    asns,
    activeAsn,
    analyses,
    exceptions,
    alerts,
    rfidEvents,
    deduplicatedRfidEvents,
    aiAnalyses,
    auditLogs,
    passage,
    stackLight,
    overallSummary,
    systemHealth,
    settings,
    setActiveNav,
    setActiveAsnNumber,
    openInspectionForEpc,
    connectionStatus,
    isLoading,
    refreshAll,
    latestBatchCount,
    historyBatchCount,
    visitedModules,
    markModuleVisited,
  } = useReceiving();

  const [showOnboarding, setShowOnboarding] = useState(
    !visitedModules.includes('overview')
  );
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);
  const [isoImgFailed, setIsoImgFailed] = useState(false);
  const [cartonImgFailed, setCartonImgFailed] = useState(false);

  useEffect(() => {
    markModuleVisited('overview');
  }, [markModuleVisited]);

  const expectedCartons = activeAsn?.expectedCartonCount || 0;
  const totalExpectedCartons = useMemo(
    () => asns.reduce((sum, asn) => sum + (asn.expectedCartonCount || 0), 0),
    [asns]
  );
  const verifiedCartons = analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Received'
  ).length;
  const notObservedCount = analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Not Observed'
  ).length;
  const verifyRequiredCount = analyses.filter(
    (a) => a.status === 'Verify Required'
  ).length;

  const progressPct =
    expectedCartons > 0
      ? Math.min(100, Math.round((verifiedCartons / expectedCartons) * 100))
      : 0;
  const openExceptions = exceptions.filter((e) => !e.resolved);
  const openExceptionsCount = openExceptions.length;
  const activeAlertsCount = alerts.filter((a) => !a.acknowledged).length;

  const uniqueDetectedTags = useMemo(
    () => new Set(deduplicatedRfidEvents.map((e) => e.epc)).size,
    [deduplicatedRfidEvents]
  );

  const isDemoMode = settings.operatingMode === 'demo';
  const isLiveConnected = !isDemoMode && connectionStatus.state === 'connected';
  const isLiveOffline =
    !isDemoMode &&
    (connectionStatus.state === 'error' || connectionStatus.state === 'unconfigured');

  const hasTelemetrySupport =
    isDemoMode || isLiveConnected || rfidEvents.length > 0;
  const hasReceivingKpiData = Boolean(activeAsn) && hasTelemetrySupport;
  const kpiUnavailableReason = !activeAsn
    ? 'Create or select an ASN manifest in ASN Management to compute carton reconciliation metrics.'
    : 'Live API host is offline or connecting. Receiving KPIs are hidden until telemetry resumes.';

  const modelReport = useMemo(() => evaluateAiModelPerformance(), []);
  const latestAi = aiAnalyses[0];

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
      Math.round((Math.max(0, expectedCartons - notObservedCount) / expectedCartons) * 100),
      progressPct,
    ];
  }, [hasReceivingKpiData, expectedCartons, verifiedCartons, notObservedCount, progressPct]);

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
    const width = 340;
    const height = 136;
    const padX = 16;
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
        label: 'Review & Commit to WMS',
        target: 'wms' as const,
        summary: 'All expected cartons verified inbound and ready for WMS receipt sign-off.',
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

  // Dock-Door 01..04 tiles derived from configured active dockDoorId, ASNs, and real API health
  const dockBayStatuses = useMemo(() => {
    const bays = ['01', '02', '03', '04'];
    const activeDoorNum = settings.dockDoorId.replace(/\D/g, '').padStart(2, '0');

    return bays.map((bay) => {
      const isPrimaryPortal = bay === activeDoorNum;
      const bayAsns = asns.filter((a) =>
        a.dockDoor.replace(/\D/g, '').padStart(2, '0') === bay
      );
      const hasOpenExc = exceptions.some(
        (e) =>
          !e.resolved &&
          bayAsns.some((a) => a.asnNumber === e.asnNumber)
      );

      if (isPrimaryPortal) {
        if (isLiveOffline) {
          return { bay, status: 'Offline', tone: 'red' as const };
        }
        if (isDemoMode) {
          return { bay, status: 'Simulated', tone: 'purple' as const };
        }
        if (stackLight === 'Red') {
          return { bay, status: 'Fault', tone: 'red' as const };
        }
        if (stackLight === 'Amber') {
          return { bay, status: 'Hold', tone: 'amber' as const };
        }
        return { bay, status: 'Healthy', tone: 'green' as const };
      }

      if (isLiveOffline) {
        return { bay, status: 'Offline', tone: 'red' as const };
      }
      if (hasOpenExc) {
        return { bay, status: 'Degraded', tone: 'amber' as const };
      }
      if (bayAsns.length > 0) {
        return {
          bay,
          status: isDemoMode ? 'Simulated' : 'Online',
          tone: isDemoMode ? ('purple' as const) : ('green' as const),
        };
      }
      return { bay, status: 'Idle', tone: 'neutral' as const };
    });
  }, [asns, exceptions, settings.dockDoorId, isLiveOffline, isDemoMode, stackLight]);

  const isOnlineHealthy = isLiveConnected && stackLight === 'Green';
  const isFaultState = stackLight === 'Red' || isLiveOffline;
  const isAmberHoldState = stackLight === 'Amber' && !isDemoMode && !isLiveOffline;

  const renderAsnStatusBadge = (status: string) => {
    if (status === 'Verified' || status === 'Committed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-[#0E834B] text-[11px] font-semibold whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    }
    if (status === 'Verification Required') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#FBE2A8] bg-[#FEF7E6] text-[#9A6B00] text-[11px] font-semibold whitespace-nowrap">
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Exception</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#DCD6FF] bg-[#F0EDFF] text-[#5141A8] text-[11px] font-semibold whitespace-nowrap">
        <Activity className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  };

  // Model accuracy ring geometry
  const selAcc = modelReport.calibratedModel.selectiveAccuracy;
  const selAccPct = Number((selAcc.estimate * 100).toFixed(1));
  const ringR = 36;
  const ringCirc = 2 * Math.PI * ringR;
  const ringDash = (selAccPct / 100) * ringCirc;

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
        <div className="absolute inset-0 bg-gradient-to-r from-[#FFFFFF] via-[#F7F7F9] to-[#FFF0E8]">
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
            className="absolute inset-0 bg-gradient-to-r from-white via-white/95 sm:via-white/88 to-white/10"
          />
        </div>

        <div className="relative z-10 w-full px-5 sm:px-6 py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-xl min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#FF5A1F] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Warehouse className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-lg sm:text-2xl font-bold text-[#252525] tracking-tight">
                AI-Verified Dock-Door Receiving
              </h2>
              <p className="text-xs sm:text-[13px] text-[#555555] leading-snug">
                Real-time RFID, AI verification and warehouse visibility ·{' '}
                <span className="font-semibold text-[#252525]">{settings.dockDoorId}</span>
                {activeAsn ? ` · ${activeAsn.asnNumber} (${activeAsn.supplier})` : ''}
              </p>
              <div className="pt-1.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveNav(nextAction.target)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-4 py-1.5 rounded-full bg-[#FF5A1F] text-white text-xs font-semibold hover:bg-[#E54B12] transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                >
                  <span>{nextAction.label}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {canAccessNav('monitoring') && (
                  <button
                    type="button"
                    onClick={() => setActiveNav('monitoring')}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full border border-[#EBECEF] bg-white/95 text-xs font-semibold text-[#252525] hover:bg-[#F7F7F9] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#5141A8]" aria-hidden="true" />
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
            'Monitor 3D dock portal reads in Live Monitoring, reconcile in RFID Verification, or inspect cargo in AI Verification.',
          ]}
        />
      )}

      {/* 2. Four KPI Cards: Active Shipments, Expected Cartons, Detected RFID Tags, Receiving Efficiency */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
          subtext={`${rfidEvents.length} raw reads · ${latestBatchCount} latest snapshot`}
          unavailableReason="Live API host offline. RFID read counts resume once telemetry connects."
          sparkBars={antennaSparkBars}
        />

        <KpiMetricCard
          icon={ShieldCheck}
          accentTone="purple"
          label="Receiving Efficiency"
          available={hasReceivingKpiData}
          value={`${progressPct}%`}
          subtext={`${verifiedCartons} of ${expectedCartons} expected EPCs verified`}
          unavailableReason={kpiUnavailableReason}
          sparkBars={efficiencySparkBars}
        />
      </div>

      {/* 3. Warehouse Overview (3D Dock + Stack Light) + Receiving Activity + Recent Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Warehouse Overview + Dock Door 04 Stack Light */}
        <section className="lg:col-span-5 surface-solid rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-[#FF5A1F]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#252525]">Warehouse Overview</h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('sensors')}
              className="text-xs font-semibold text-[#5141A8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>View Details</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            {/* Isometric 3D Warehouse Loading Dock & RFID Portal Visual */}
            <div className="sm:col-span-7 relative rounded-xl overflow-hidden border border-[#EBECEF] bg-[#F7F7F9] aspect-[4/3]">
              {!isoImgFailed ? (
                <img
                  src={ISOMETRIC_DOCK_IMG}
                  alt="Isometric 3D view of warehouse dock doors 01 through 04 with freight truck, RFID portal arches, pallets, and forklifts"
                  referrerPolicy="no-referrer"
                  onError={() => setIsoImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-xs text-[#777777]">
                  <Warehouse className="w-7 h-7 text-[#FF5A1F] mb-1.5" />
                  <span className="font-semibold text-[#252525]">Dock Doors 01–04</span>
                </div>
              )}

              {/* Honest real-state status badge overlay */}
              <div className="absolute top-2.5 left-2.5">
                {isOnlineHealthy ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF9F1]/95 border border-[#BCEAD3] text-[#0E834B] text-[11px] font-semibold shadow-2xs">
                    <Activity className="w-3 h-3" aria-hidden="true" />
                    <span>Live View</span>
                  </span>
                ) : isDemoMode ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F0EDFF]/95 border border-[#DCD6FF] text-[#5141A8] text-[11px] font-semibold shadow-2xs">
                    <FlaskConical className="w-3 h-3" aria-hidden="true" />
                    <span>Simulated</span>
                  </span>
                ) : isAmberHoldState ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF7E6]/95 border border-[#FBE2A8] text-[#9A6B00] text-[11px] font-semibold shadow-2xs">
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                    <span>Hold Active</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDECEC]/95 border border-[#F8C4C6] text-[#B92D32] text-[11px] font-semibold shadow-2xs">
                    <WifiOff className="w-3 h-3" aria-hidden="true" />
                    <span>Offline</span>
                  </span>
                )}
              </div>
            </div>

            {/* Dock Door 04 Status & Physical Stack Light */}
            <div className="sm:col-span-5 flex flex-col justify-between gap-3">
              <div className="text-xs font-semibold text-[#252525]">
                {settings.dockDoorId} Status
              </div>

              <div className="flex items-center gap-3">
                {/* 3-Lamp Stack Light Housing */}
                <div
                  className="bg-[#252525] rounded-xl px-2 py-2 flex flex-col items-center gap-1.5 border border-[#3F3F46] shrink-0 shadow-xs"
                  role="img"
                  aria-label={`Stack light status: ${stackLight}`}
                >
                  <span
                    className={`w-4 h-4 rounded-full transition-opacity ${
                      stackLight === 'Red'
                        ? 'bg-[#E5484D] shadow-[0_0_8px_#E5484D]'
                        : 'bg-[#E5484D]/25'
                    }`}
                  />
                  <span
                    className={`w-4 h-4 rounded-full transition-opacity ${
                      stackLight === 'Amber'
                        ? 'bg-[#F2A900] shadow-[0_0_8px_#F2A900]'
                        : 'bg-[#F2A900]/25'
                    }`}
                  />
                  <span
                    className={`w-4 h-4 rounded-full transition-opacity ${
                      stackLight === 'Green'
                        ? 'bg-[#16B86A] shadow-[0_0_8px_#16B86A]'
                        : 'bg-[#16B86A]/25'
                    }`}
                  />
                </div>

                <div className="min-w-0">
                  <div
                    className={`text-base font-bold leading-tight ${
                      stackLight === 'Green'
                        ? 'text-[#0E834B]'
                        : stackLight === 'Red'
                        ? 'text-[#B92D32]'
                        : 'text-[#9A6B00]'
                    }`}
                  >
                    {isOnlineHealthy
                      ? 'Healthy'
                      : isDemoMode
                      ? 'Simulated'
                      : isFaultState
                      ? 'Fault / Offline'
                      : 'Hold Active'}
                  </div>
                  <div className="text-[11px] text-[#777777] mt-0.5 leading-snug">
                    {isOnlineHealthy
                      ? 'All Systems OK'
                      : isDemoMode
                      ? 'Demo Rules Active'
                      : systemHealth.statusLabel}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#EBECEF] text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#777777]">RFID Reader</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      isLiveConnected
                        ? 'bg-[#EAF9F1] text-[#0E834B]'
                        : isDemoMode
                        ? 'bg-[#F0EDFF] text-[#5141A8]'
                        : 'bg-[#FDECEC] text-[#B92D32]'
                    }`}
                  >
                    {isLiveConnected ? 'Online' : isDemoMode ? 'Simulated' : 'Offline'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#777777]">Antenna (4 Ports)</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      isLiveConnected
                        ? 'bg-[#EAF9F1] text-[#0E834B]'
                        : isDemoMode
                        ? 'bg-[#F0EDFF] text-[#5141A8]'
                        : 'bg-[#FDECEC] text-[#B92D32]'
                    }`}
                  >
                    {isLiveConnected ? 'Online' : isDemoMode ? 'Active' : 'Offline'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#777777]">API Connection</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      isLiveConnected
                        ? 'bg-[#EAF9F1] text-[#0E834B]'
                        : isDemoMode
                        ? 'bg-[#F0EDFF] text-[#5141A8]'
                        : 'bg-[#FDECEC] text-[#B92D32]'
                    }`}
                  >
                    {isLiveConnected
                      ? 'Connected'
                      : isDemoMode
                      ? 'Demo'
                      : 'Disconnected'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Receiving Activity Area Chart */}
        <section className="lg:col-span-4 surface-solid rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Activity className="w-4 h-4 text-[#FF5A1F] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#252525] truncate">
                Receiving Activity
              </h3>
            </div>
            <SystemStatusBadge status={systemHealth.operationalStatus} size="sm" />
          </div>

          {!chartGeometry ? (
            <div className="py-10 text-center text-xs text-[#777777] space-y-1">
              <Radio className="w-5 h-5 text-[#A0A0A0] mx-auto" aria-hidden="true" />
              <div className="font-semibold text-[#252525]">No Telemetry Trend Yet</div>
              <p>Connect Live API or select an ASN to view receiving read curves.</p>
            </div>
          ) : (
            <div className="mt-3 flex-1 flex flex-col justify-between">
              <div className="relative">
                <svg
                  viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                  className="w-full h-36 overflow-visible"
                  role="img"
                  aria-label="Receiving tag activity curve"
                >
                  <defs>
                    <linearGradient id="receivingAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FF5A1F" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#FF5A1F" stopOpacity="0.02" />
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
                        stroke="#EBECEF"
                        strokeDasharray="3 3"
                      />
                    );
                  })}

                  <path d={chartGeometry.areaPath} fill="url(#receivingAreaGrad)" />
                  <path
                    d={chartGeometry.linePath}
                    fill="none"
                    stroke="#FF5A1F"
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
                            stroke="#FF5A1F"
                            strokeDasharray="3 3"
                            strokeOpacity="0.45"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isFocused ? 5 : 3}
                          fill={isFocused ? '#FF5A1F' : '#FFFFFF'}
                          stroke="#FF5A1F"
                          strokeWidth="2"
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* Active Point Callout */}
                {chartGeometry.coords[activePointIndex] && (
                  <div className="mt-1 flex items-center justify-between text-[11px] bg-[#F7F7F9] border border-[#EBECEF] rounded-lg px-3 py-1.5">
                    <span className="text-[#777777]">
                      {rfidEvents.length > 0 ? 'Cumulative reads' : 'Expected cartons'}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[#252525]">
                      {chartGeometry.coords[activePointIndex].reads} ·{' '}
                      <span className="text-[#FF5A1F]">
                        {chartGeometry.coords[activePointIndex].detailTime}
                      </span>
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#777777] pt-2">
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
        <section className="lg:col-span-3 surface-solid rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EBECEF]">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-[#FF5A1F] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#252525] truncate">
                Recent Activity Feed
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('rfid')}
              className="text-xs font-semibold text-[#5141A8] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#777777] flex-1 flex flex-col items-center justify-center">
              <Radio className="w-5 h-5 text-[#A0A0A0] mb-1.5" aria-hidden="true" />
              <div className="font-semibold text-[#252525]">No recent events</div>
              <p className="mt-0.5">RFID detections and audits will appear here.</p>
            </div>
          ) : (
            <div className="relative flex-1 pt-3 space-y-3">
              <div
                aria-hidden="true"
                className="absolute left-[4px] top-5 bottom-4 w-px bg-[#EBECEF]"
              />
              {recentActivity.map((item) => (
                <div key={item.id} className="relative pl-4 flex items-start gap-2.5 text-xs">
                  <span
                    className={`absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                      item.kind === 'rfid-warn'
                        ? 'bg-[#E5484D]'
                        : item.kind === 'rfid-ok'
                        ? 'bg-[#16B86A]'
                        : 'bg-[#5141A8]'
                    }`}
                  />
                  <span className="font-mono tabular-nums text-[10.5px] text-[#777777] shrink-0 pt-0.5">
                    {item.time}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[#252525] truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[#777777] font-mono truncate">
                      {item.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 4. ASN Management + AI Verification + Model Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* ASN Management Compact Table */}
        <section className="lg:col-span-5 surface-solid rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#EBECEF] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#FF5A1F]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#252525]">
                ASN Management ({asns.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('asn')}
              className="text-xs font-semibold text-[#5141A8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {asns.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#777777]">
              No ASNs created yet. Open ASN Management to register inbound shipments.
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#EBECEF]">
                {asns.slice(0, 4).map((asn) => {
                  const isSelected = asn.asnNumber === activeAsn?.asnNumber;
                  return (
                    <button
                      key={asn.id}
                      type="button"
                      onClick={() => setActiveAsnNumber(asn.asnNumber)}
                      className={`w-full p-3.5 text-left flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected ? 'bg-[#FFF0E8]/60' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-xs text-[#252525]">
                          {asn.asnNumber} · {asn.dockDoor}
                        </div>
                        <div className="text-[11px] text-[#777777] truncate">
                          {asn.supplier} · {asn.expectedCartonCount} cartons
                        </div>
                      </div>
                      {renderAsnStatusBadge(asn.arrivalStatus)}
                    </button>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto flex-1">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F7F9] text-[#777777] border-b border-[#EBECEF]">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">ASN ID</th>
                      <th className="py-2.5 px-2.5 font-semibold">Supplier</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right">Expected</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right">Detected</th>
                      <th className="py-2.5 px-2.5 font-semibold">Dock</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBECEF]">
                    {asns.slice(0, 4).map((asn) => {
                      const isSelected = asn.asnNumber === activeAsn?.asnNumber;
                      const detectedVal = isSelected
                        ? verifiedCartons
                        : asn.arrivalStatus === 'Verified' || asn.arrivalStatus === 'Committed'
                        ? asn.expectedCartonCount
                        : '—';
                      return (
                        <tr
                          key={asn.id}
                          onClick={() => setActiveAsnNumber(asn.asnNumber)}
                          className={`cursor-pointer transition-colors hover:bg-[#F7F7F9] ${
                            isSelected ? 'bg-[#FFF0E8]/45' : ''
                          }`}
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#252525] whitespace-nowrap">
                            {asn.asnNumber}
                          </td>
                          <td className="py-2.5 px-2.5 text-[#555555] truncate max-w-[120px]">
                            {asn.supplier}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono tabular-nums text-right text-[#252525]">
                            {asn.expectedCartonCount}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono tabular-nums text-right font-semibold text-[#252525]">
                            {detectedVal}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[#777777] whitespace-nowrap">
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

        {/* AI Verification Panel (Separate from deterministic RFID rules) */}
        <section className="lg:col-span-4 surface-solid rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ScanSearch className="w-4 h-4 text-[#FF5A1F] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#252525] truncate">
                AI Verification
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('ai-verification')}
              className="text-xs font-semibold text-[#5141A8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>View Details</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center flex-1">
            <div className="sm:col-span-5 rounded-xl overflow-hidden border border-[#EBECEF] bg-[#F7F7F9] aspect-[4/3]">
              {!cartonImgFailed || latestAi?.imagePreviewUrl ? (
                <img
                  src={latestAi?.imagePreviewUrl || CARTON_INSPECTION_IMG}
                  alt={
                    latestAi
                      ? `Cargo visual inspection image ${latestAi.fileName}`
                      : 'Corrugated carton with shipping barcode and RFID smart label on warehouse roller conveyor'
                  }
                  referrerPolicy="no-referrer"
                  onError={() => setCartonImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <ScanSearch className="w-6 h-6 text-[#5141A8]" aria-hidden="true" />
                </div>
              )}
            </div>

            {latestAi ? (
              <div className="sm:col-span-7 space-y-2 text-xs">
                <ConfidenceBadge
                  category={latestAi.confidenceCategory}
                  calibratedPct={latestAi.calibratedConfidencePct}
                  abstained={latestAi.abstained}
                />
                <div className="space-y-1.5 text-[11px] text-[#252525]">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" />
                    <span className="truncate">Condition: {latestAi.conditionStatus}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" />
                    <span className="truncate">Wrap: {latestAi.palletWrapStatus}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" />
                    <span className="tabular-nums">
                      Visible Cartons: {latestAi.visibleCartonEstimate}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="sm:col-span-7 space-y-2 text-xs">
                <div className="font-semibold text-[#252525]">
                  Visual Cargo Inspection Ready
                </div>
                <p className="text-[11px] text-[#777777] leading-relaxed">
                  Separate from deterministic RFID/ASN rules. Upload a pallet or carton photo to inspect wrap integrity and label clarity.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveNav('ai-verification')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FF5A1F] text-white text-[11px] font-semibold hover:bg-[#E54B12] transition-colors cursor-pointer"
                >
                  <span>Run Inspection</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Model Performance Panel (Real grouped split metrics & 95% CIs) */}
        <section className="lg:col-span-3 surface-solid rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <LineChart className="w-4 h-4 text-[#FF5A1F] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#252525] truncate">
                Model Performance
              </h3>
            </div>
            {canAccessNav('model-performance') && (
              <button
                type="button"
                onClick={() => setActiveNav('model-performance')}
                className="text-xs font-semibold text-[#5141A8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>View Report</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-4">
            <svg
              width="88"
              height="88"
              viewBox="0 0 88 88"
              className="shrink-0"
              aria-label={`Model selective accuracy ${selAccPct}%`}
            >
              <circle
                cx="44"
                cy="44"
                r={ringR}
                fill="none"
                stroke="#EBECEF"
                strokeWidth="8"
              />
              <circle
                cx="44"
                cy="44"
                r={ringR}
                fill="none"
                stroke="#5141A8"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${ringDash} ${ringCirc - ringDash}`}
                transform="rotate(-90 44 44)"
              />
              <text
                x="44"
                y="42"
                textAnchor="middle"
                fontSize="14"
                fontWeight="700"
                fill="#252525"
              >
                {selAccPct}%
              </text>
              <text
                x="44"
                y="55"
                textAnchor="middle"
                fontSize="8.5"
                fill="#777777"
              >
                Accuracy
              </text>
            </svg>

            <div className="space-y-1.5 text-[11px] min-w-0">
              <div>
                <div className="text-[#777777]">95% CI</div>
                <div className="font-mono font-bold tabular-nums text-[#252525]">
                  ({(selAcc.lower * 100).toFixed(1)}% – {(selAcc.upper * 100).toFixed(1)}%)
                </div>
              </div>
              <div>
                <div className="text-[#777777]">Hold-Out Sample Size</div>
                <div className="font-mono font-bold tabular-nums text-[#252525]">
                  {modelReport.testSampleCount} pallets (ECE {modelReport.calibratedModel.ece})
                </div>
              </div>
              <div>
                <div className="text-[#777777]">Model Version</div>
                <div className="font-mono font-semibold text-[#5141A8] truncate">
                  {modelReport.metadata.modelVersion}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[#EBECEF] flex items-center justify-between text-[10.5px] text-[#777777]">
            <span>
              Temp T={modelReport.fittedTemperature} · Overlap {modelReport.groupOverlapCount}
            </span>
            <span className="font-semibold text-[#252525]">
              {modelReport.evaluationStatus}
            </span>
          </div>
        </section>
      </div>

      {/* 5. Exceptions & Inspection + Dock-Door Monitoring + System Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Exceptions & Inspection Table */}
        <section className="lg:col-span-5 surface-solid rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#EBECEF] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F2A900]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#252525]">
                Exceptions &amp; Inspection ({openExceptionsCount})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('exceptions')}
              className="text-xs font-semibold text-[#5141A8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {exceptions.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#777777] flex-1 flex flex-col items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-[#16B86A] mb-1.5" aria-hidden="true" />
              <div className="font-semibold text-[#252525]">No active exceptions</div>
              <p className="mt-0.5">All observed EPC tags match expected ASN thresholds.</p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#EBECEF]">
                {exceptions.slice(0, 3).map((exc) => (
                  <div key={exc.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-[#252525] truncate">
                        {exc.epc} · {exc.asnNumber}
                      </div>
                      <div className="text-[11px] text-[#777777] truncate">{exc.type}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openInspectionForEpc(exc.epc)}
                      className="px-3 py-1 rounded-full bg-[#F0EDFF] border border-[#DCD6FF] text-[#5141A8] text-xs font-semibold hover:bg-[#E4DFFF] cursor-pointer shrink-0"
                    >
                      Inspect
                    </button>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto flex-1">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F7F9] text-[#777777] border-b border-[#EBECEF]">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">ASN ID</th>
                      <th className="py-2.5 px-2.5 font-semibold">EPC ID</th>
                      <th className="py-2.5 px-2.5 font-semibold">Reason</th>
                      <th className="py-2.5 px-2.5 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBECEF]">
                    {exceptions.slice(0, 3).map((exc) => (
                      <tr key={exc.id} className="hover:bg-[#F7F7F9]">
                        <td className="py-2.5 px-4 font-mono text-[#777777] whitespace-nowrap">
                          {exc.asnNumber}
                        </td>
                        <td className="py-2.5 px-2.5 font-mono font-semibold text-[#252525] whitespace-nowrap">
                          {exc.epc}
                        </td>
                        <td className="py-2.5 px-2.5 text-[#555555] truncate max-w-[130px]">
                          {exc.type}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <VerificationStatusText status={exc.status} />
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openInspectionForEpc(exc.epc)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#DCD6FF] bg-[#F0EDFF] text-[#5141A8] hover:bg-[#5141A8] hover:text-white text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            <ClipboardCheck className="w-3 h-3" aria-hidden="true" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* Dock-Door Monitoring Bays */}
        <section className="lg:col-span-4 surface-solid rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Warehouse className="w-4 h-4 text-[#FF5A1F] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#252525] truncate">
                Dock-Door Monitoring
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('sensors')}
              className="text-xs font-semibold text-[#5141A8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>3D Portal</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {dockBayStatuses.map((bay) => {
              const cls =
                bay.tone === 'green'
                  ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                  : bay.tone === 'amber'
                  ? 'bg-[#FEF7E6] border-[#FBE2A8] text-[#9A6B00]'
                  : bay.tone === 'red'
                  ? 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                  : bay.tone === 'purple'
                  ? 'bg-[#F0EDFF] border-[#DCD6FF] text-[#5141A8]'
                  : 'bg-[#F7F7F9] border-[#EBECEF] text-[#777777]';
              return (
                <div
                  key={bay.bay}
                  className={`rounded-xl border px-2.5 py-3 text-center ${cls}`}
                >
                  <div className="text-sm font-bold font-mono tabular-nums text-[#252525]">
                    {bay.bay}
                  </div>
                  <div className="text-[11px] font-semibold mt-0.5 truncate">
                    {bay.status}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-[#777777] leading-snug truncate">
            {overallSummary}
          </p>
        </section>

        {/* System Status Tiles */}
        <section className="lg:col-span-3 surface-solid rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#FF5A1F] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#252525] truncate">
                System Status
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={isLoading}
              title="Refresh system telemetry"
              aria-label="Refresh system telemetry"
              className="p-1.5 rounded-lg border border-[#EBECEF] bg-white text-[#777777] hover:text-[#252525] hover:bg-[#F7F7F9] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-center text-[11px]">
            <div
              className={`rounded-xl border p-2.5 ${
                isLiveConnected
                  ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                  : isDemoMode
                  ? 'bg-[#F0EDFF] border-[#DCD6FF] text-[#5141A8]'
                  : 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
              }`}
            >
              {isLiveConnected ? (
                <Wifi className="w-4 h-4 mx-auto mb-1" aria-hidden="true" />
              ) : isDemoMode ? (
                <FlaskConical className="w-4 h-4 mx-auto mb-1" aria-hidden="true" />
              ) : (
                <WifiOff className="w-4 h-4 mx-auto mb-1" aria-hidden="true" />
              )}
              <div className="font-semibold text-[#252525]">Live Data</div>
              <div>
                {isLiveConnected ? 'Connected' : isDemoMode ? 'Simulated' : 'Offline'}
              </div>
            </div>

            <div className="rounded-xl border border-[#DCD6FF] bg-[#F0EDFF] text-[#5141A8] p-2.5">
              <ScanSearch className="w-4 h-4 mx-auto mb-1" aria-hidden="true" />
              <div className="font-semibold text-[#252525]">AI Services</div>
              <div>{aiAnalyses.length > 0 ? 'Active' : 'Ready'}</div>
            </div>

            <div
              className={`rounded-xl border p-2.5 ${
                isLiveConnected
                  ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                  : isDemoMode
                  ? 'bg-[#F7F7F9] border-[#EBECEF] text-[#777777]'
                  : 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
              }`}
            >
              <Activity className="w-4 h-4 mx-auto mb-1" aria-hidden="true" />
              <div className="font-semibold text-[#252525]">API Status</div>
              <div>
                {isLiveConnected
                  ? 'Connected'
                  : isDemoMode
                  ? 'Standby'
                  : 'Disconnected'}
              </div>
            </div>

            <div
              className={`rounded-xl border p-2.5 ${
                isDemoMode
                  ? 'bg-[#FEF7E6] border-[#FBE2A8] text-[#9A6B00]'
                  : 'bg-[#F7F7F9] border-[#EBECEF] text-[#777777]'
              }`}
            >
              <FlaskConical className="w-4 h-4 mx-auto mb-1" aria-hidden="true" />
              <div className="font-semibold text-[#252525]">Simulated</div>
              <div>{isDemoMode ? 'Active' : 'Disabled'}</div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
