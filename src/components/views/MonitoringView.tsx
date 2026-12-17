import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Database,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import { AlertRuleConfig, IrSensorId } from '../../types/receiving';
import {
  ConfirmationCheckmark,
  ModuleOnboardingCard,
  SystemStatusBadge,
} from '../ui/CommonPrimitives';
import { formatShortTime, formatUtcTime } from '../ui/StatusText';

type StatusTone = 'green' | 'amber' | 'red' | 'blue' | 'neutral';

interface HealthProbeState {
  checked: boolean;
  reachable: boolean;
  aiConfigured: boolean | null;
  calibrationTemperature: number | null;
}

const TONE_BADGE_STYLES: Record<StatusTone, string> = {
  green: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]',
  amber: 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]',
  red: 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]',
  blue: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]',
  neutral: 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]',
};

const TONE_BAR_HEX: Record<StatusTone, string> = {
  green: '#16A34A',
  amber: '#D97706',
  red: '#DC2626',
  blue: '#2563EB',
  neutral: '#94A3B8',
};

const TONE_TEXT_CLASS: Record<StatusTone, string> = {
  green: 'text-[#047857]',
  amber: 'text-[#B45309]',
  red: 'text-[#B91C1C]',
  blue: 'text-[#1D4ED8]',
  neutral: 'text-[#0F172A]',
};

const StatusPill: React.FC<{
  tone: StatusTone;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}> = ({ tone, label, icon: Icon }) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[12px] font-semibold whitespace-nowrap ${TONE_BADGE_STYLES[tone]}`}
  >
    {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
    <span>{label}</span>
  </span>
);

export const MonitoringView: React.FC = () => {
  const { canPerform } = useAuth();
  const {
    systemHealth,
    connectionStatus,
    settings,
    endpointSupport,
    readerSerial,
    latestBatchReceivedAt,
    rfidEvents,
    opticalSensorMetrics,
    passage,
    sensorDrift,
    overrides,
    alerts,
    aiAnalyses,
    wmsReceipts,
    acknowledgeAlert,
    clearAcknowledgedAlerts,
    alertRules,
    updateAlertRules,
    visitedModules,
    markModuleVisited,
    setActiveNav,
    refreshAll,
    isLoading,
  } = useReceiving();

  const canConfigure = canPerform('configure_alert_rules');
  const [ruleDraft, setRuleDraft] = useState<AlertRuleConfig>(alertRules);
  const [savedRules, setSavedRules] = useState(false);
  const [alertFilter, setAlertFilter] = useState<
    'all' | 'unacknowledged' | 'critical' | 'warning'
  >('all');
  const [showOnboarding, setShowOnboarding] = useState(
    !visitedModules.includes('monitoring')
  );
  const [serviceHealth, setServiceHealth] = useState<HealthProbeState>({
    checked: false,
    reachable: false,
    aiConfigured: null,
    calibrationTemperature: null,
  });

  useEffect(() => {
    markModuleVisited('monitoring');
  }, [markModuleVisited]);

  useEffect(() => {
    setRuleDraft(alertRules);
  }, [alertRules]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as {
          ok?: boolean;
          aiConfigured?: boolean;
          calibrationTemperature?: number;
        };
      })
      .then((data) => {
        if (!active) return;
        setServiceHealth({
          checked: true,
          reachable: Boolean(data.ok),
          aiConfigured:
            typeof data.aiConfigured === 'boolean' ? data.aiConfigured : null,
          calibrationTemperature:
            typeof data.calibrationTemperature === 'number'
              ? data.calibrationTemperature
              : null,
        });
      })
      .catch(() => {
        if (!active) return;
        setServiceHealth({
          checked: true,
          reachable: false,
          aiConfigured: null,
          calibrationTemperature: null,
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isLoading]);

  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfigure) return;
    updateAlertRules(ruleDraft);
    setSavedRules(true);
    window.setTimeout(() => setSavedRules(false), 2600);
  };

  const activeAlertsCount = useMemo(
    () => alerts.filter((a) => !a.acknowledged).length,
    [alerts]
  );
  const criticalAlertsCount = useMemo(
    () => alerts.filter((a) => a.severity === 'Critical').length,
    [alerts]
  );
  const warningAlertsCount = useMemo(
    () => alerts.filter((a) => a.severity === 'Warning').length,
    [alerts]
  );

  const filteredAlerts = useMemo(
    () =>
      alerts.filter((a) => {
        if (alertFilter === 'unacknowledged') return !a.acknowledged;
        if (alertFilter === 'critical') return a.severity === 'Critical';
        if (alertFilter === 'warning') return a.severity === 'Warning';
        return true;
      }),
    [alerts, alertFilter]
  );

  const overviewStatuses = useMemo(() => {
    const overallTone: StatusTone =
      systemHealth.operationalStatus === 'OFFLINE' || systemHealth.stackLight === 'Red'
        ? 'red'
        : systemHealth.operationalStatus === 'DEGRADED' || systemHealth.stackLight === 'Amber'
        ? 'amber'
        : systemHealth.operationalStatus === 'SIMULATED'
        ? 'blue'
        : 'green';

    const alertsTone: StatusTone =
      alerts.some((a) => !a.acknowledged && a.severity === 'Critical')
        ? 'red'
        : activeAlertsCount > 0
        ? 'amber'
        : 'green';

    let rfidTone: StatusTone = 'blue';
    let rfidHeadline = 'Standby';
    let rfidDetail = 'Waiting for RFID reads';

    if (settings.operatingMode === 'live' && connectionStatus.state === 'error') {
      rfidTone = 'red';
      rfidHeadline = 'Disconnected';
      rfidDetail = connectionStatus.message;
    } else if (sensorDrift.rssiDriftStatus === 'Critical Drift') {
      rfidTone = 'red';
      rfidHeadline = 'Critical Drift';
      rfidDetail = `Mean ${sensorDrift.recentMeanRssiDbm} dBm (${sensorDrift.sampleCount} reads)`;
    } else if (sensorDrift.rssiDriftStatus === 'Drift Warning') {
      rfidTone = 'amber';
      rfidHeadline = 'Drift Warning';
      rfidDetail = `Mean ${sensorDrift.recentMeanRssiDbm} dBm (${sensorDrift.sampleCount} reads)`;
    } else if (sensorDrift.hasRfidData) {
      rfidTone = 'green';
      rfidHeadline = 'Nominal';
      rfidDetail = `Mean ${sensorDrift.recentMeanRssiDbm} dBm · ${sensorDrift.sampleCount} event(s)`;
    } else if (connectionStatus.state === 'connected') {
      rfidTone = 'blue';
      rfidHeadline = 'Connected · Idle';
      rfidDetail = 'Reader online, awaiting tag reads';
    }

    const aiAbstainedCount = aiAnalyses.filter((a) => a.abstained).length;
    const latestAi = aiAnalyses[0];
    let aiTone: StatusTone = 'blue';
    let aiHeadline = 'Standby';
    let aiDetail = 'No inspections logged';

    if (serviceHealth.checked && !serviceHealth.reachable) {
      aiTone = 'red';
      aiHeadline = 'Service Unreachable';
      aiDetail = 'Backend health probe failed';
    } else if (serviceHealth.checked && serviceHealth.aiConfigured === false) {
      aiTone = 'amber';
      aiHeadline = 'Not Configured';
      aiDetail = 'GEMINI_API_KEY not configured';
    } else if (
      latestAi &&
      (latestAi.abstained || latestAi.calibratedConfidencePct < alertRules.lowConfidenceAlertPct)
    ) {
      aiTone = 'amber';
      aiHeadline = latestAi.abstained ? 'Abstention Flag' : 'Low Confidence';
      aiDetail = `${sensorDrift.aiMeanConfidencePct ?? latestAi.calibratedConfidencePct}% mean · ${aiAbstainedCount} abstained`;
    } else if (sensorDrift.aiInspectionCount > 0) {
      aiTone = 'green';
      aiHeadline = 'Healthy';
      aiDetail = `${sensorDrift.aiMeanConfidencePct}% mean · ${sensorDrift.aiInspectionCount} inspection(s)`;
    } else if (serviceHealth.aiConfigured) {
      aiTone = 'green';
      aiHeadline = 'Ready';
      aiDetail =
        serviceHealth.calibrationTemperature !== null
          ? `Calibrated (T=${serviceHealth.calibrationTemperature})`
          : 'Vision service configured';
    }

    return {
      overallTone,
      alertsTone,
      rfidTone,
      rfidHeadline,
      rfidDetail,
      aiTone,
      aiHeadline,
      aiDetail,
    };
  }, [
    systemHealth,
    alerts,
    activeAlertsCount,
    settings.operatingMode,
    connectionStatus,
    sensorDrift,
    aiAnalyses,
    alertRules.lowConfidenceAlertPct,
    serviceHealth,
  ]);

  const antennaMetrics = useMemo(() => {
    const ports: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
    const totalBurstReads = ports.reduce(
      (sum, port) => sum + (sensorDrift.antennaCounts[port] || 0),
      0
    );

    return ports.map((port) => {
      const portEvents = rfidEvents.filter((ev) => ev.antenna === port);
      const bursts = sensorDrift.antennaCounts[port] || 0;
      const sharePct =
        totalBurstReads > 0 ? Math.round((bursts / totalBurstReads) * 100) : 0;
      const meanRssi =
        portEvents.length > 0
          ? Math.round(
              portEvents.reduce((acc, ev) => acc + ev.rssiDbm, 0) / portEvents.length
            )
          : null;
      const lastEvent = portEvents.reduce<string | null>((latest, ev) => {
        if (!latest) return ev.timestamp;
        return new Date(ev.timestamp).getTime() > new Date(latest).getTime()
          ? ev.timestamp
          : latest;
      }, null);

      let statusLabel = 'Idle';
      let tone: StatusTone = 'neutral';
      if (settings.operatingMode === 'live' && connectionStatus.state === 'error') {
        statusLabel = 'Offline';
        tone = 'red';
      } else if (portEvents.length === 0) {
        statusLabel = 'No Reads';
        tone = 'blue';
      } else if (meanRssi !== null && meanRssi <= settings.weakRssiThresholdDbm) {
        statusLabel = 'Weak Signal';
        tone = 'amber';
      } else {
        statusLabel = 'Active';
        tone = 'green';
      }

      return {
        port,
        bursts,
        eventCount: portEvents.length,
        sharePct,
        meanRssi,
        lastEvent,
        statusLabel,
        tone,
      };
    });
  }, [
    rfidEvents,
    sensorDrift.antennaCounts,
    settings.operatingMode,
    settings.weakRssiThresholdDbm,
    connectionStatus.state,
  ]);

  const irChannelCards = useMemo(() => {
    const ids: IrSensorId[] = ['IR-1', 'IR-2', 'IR-3'];
    return ids.map((id) => {
      const ch = opticalSensorMetrics.sensors[id];
      let tone: StatusTone = 'neutral';
      let statusLabel = 'Standby';

      if (settings.operatingMode === 'live' && connectionStatus.state === 'error') {
        tone = 'red';
        statusLabel = 'Offline';
      } else if (ch.currentState === 'Interrupted') {
        tone = passage.direction === 'Outbound / Reverse' ? 'red' : 'amber';
        statusLabel = 'Interrupted';
      } else if (ch.currentState === 'Cleared') {
        tone = 'green';
        statusLabel = 'Beam Clear';
      } else if (
        settings.operatingMode === 'live' &&
        connectionStatus.state === 'connected' &&
        !endpointSupport.sensors
      ) {
        tone = 'blue';
        statusLabel = 'UHF-Only';
      } else {
        tone = 'blue';
        statusLabel = 'Idle';
      }

      return {
        ...ch,
        tone,
        statusLabel,
      };
    });
  }, [
    opticalSensorMetrics.sensors,
    settings.operatingMode,
    connectionStatus.state,
    endpointSupport.sensors,
    passage.direction,
  ]);

  const readerCardStatus = useMemo(() => {
    if (settings.operatingMode === 'live' && connectionStatus.state === 'error') {
      return { tone: 'red' as StatusTone, label: 'Disconnected' };
    }
    if (settings.operatingMode === 'live' && connectionStatus.state === 'connected') {
      return { tone: 'green' as StatusTone, label: 'Online' };
    }
    if (settings.operatingMode === 'live' && connectionStatus.state === 'connecting') {
      return { tone: 'amber' as StatusTone, label: 'Connecting' };
    }
    if (settings.operatingMode === 'demo') {
      return { tone: 'blue' as StatusTone, label: 'Simulated' };
    }
    return { tone: 'amber' as StatusTone, label: 'Unconfigured' };
  }, [settings.operatingMode, connectionStatus.state]);

  const wmsCardStatus = useMemo(() => {
    if (settings.operatingMode === 'live' && connectionStatus.state === 'error') {
      return {
        tone: 'red' as StatusTone,
        label: 'API Error',
        detail: 'Cannot reach gateway WMS endpoint',
      };
    }
    if (
      settings.operatingMode === 'live' &&
      connectionStatus.state === 'connected' &&
      endpointSupport.wms
    ) {
      return {
        tone: 'green' as StatusTone,
        label: 'Connected',
        detail: `${wmsReceipts.length} receipt(s) synced`,
      };
    }
    if (settings.operatingMode === 'live' && connectionStatus.state === 'connected') {
      return {
        tone: 'blue' as StatusTone,
        label: 'Local Commit',
        detail: `${wmsReceipts.length} local receipt(s) · Gateway read-only`,
      };
    }
    if (settings.operatingMode === 'demo') {
      return {
        tone: 'blue' as StatusTone,
        label: 'Demo Queue',
        detail: `${wmsReceipts.length} simulated receipt(s)`,
      };
    }
    return {
      tone: 'amber' as StatusTone,
      label: 'Standby',
      detail: `${wmsReceipts.length} local receipt(s) stored`,
    };
  }, [settings.operatingMode, connectionStatus.state, endpointSupport.wms, wmsReceipts.length]);

  const overrideStats = useMemo(() => {
    const approved = overrides.filter((o) => o.operatorDecision === 'Approved').length;
    const rejected = overrides.filter((o) => o.operatorDecision === 'Rejected').length;
    const totalAiDecisions = aiAnalyses.length;
    const aiOverridesCount = aiAnalyses.filter((a) => Boolean(a.operatorOverride)).length;
    const totalEvaluated = Math.max(totalAiDecisions, overrides.length);
    const ratePct =
      totalEvaluated > 0
        ? Math.round(
            ((totalAiDecisions > 0 ? aiOverridesCount : overrides.length) /
              totalEvaluated) *
              100
          )
        : 0;
    const tone: StatusTone =
      totalEvaluated >= 3 && ratePct >= alertRules.overrideRateAlertPct
        ? 'amber'
        : overrides.length > 0
        ? 'green'
        : 'blue';

    return { approved, rejected, ratePct, totalEvaluated, tone };
  }, [overrides, aiAnalyses, alertRules.overrideRateAlertPct]);

  const abstentionCount = useMemo(
    () => aiAnalyses.filter((a) => a.abstained).length,
    [aiAnalyses]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold text-[#0F172A] tracking-tight">
              Monitoring &amp; Alerts
            </h2>
            <SystemStatusBadge
              status={systemHealth.operationalStatus}
              detailLabel={systemHealth.statusLabel}
            />
          </div>
          <p className="text-xs text-[#475569] mt-1">
            Industrial dock telemetry, hardware channel readiness, drift thresholds, and operator override audit trail.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={isLoading}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#1D4ED8] ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isLoading ? 'Refreshing...' : 'Refresh Telemetry'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('settings')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
            <span>Back to Settings</span>
          </button>
        </div>
      </div>

      {showOnboarding && (
        <ModuleOnboardingCard
          title="Operational Reliability & Override Monitoring"
          description="Monitor hardware telemetry health, signal drift, AI validation checks, and human-in-the-loop overrides in real time."
          onDismiss={() => setShowOnboarding(false)}
          steps={[
            'System Health & Hardware panels surface live UHF reader, antenna, IR gate, AI, and WMS connectivity.',
            'Alerts trigger automatically on API disconnect, reverse IR passage, RSSI drift, or AI abstentions.',
            'Operator Override Audit records every manual disposition with original recommendation, reason, and outcome.',
          ]}
        />
      )}

      {/* 1. Compact System Health Overview */}
      <section aria-label="System Health Overview" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-[#D6E3F3] px-4 py-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">Overall Status</span>
            <StatusPill
              tone={overviewStatuses.overallTone}
              label={systemHealth.operationalStatus}
              icon={
                overviewStatuses.overallTone === 'red'
                  ? WifiOff
                  : overviewStatuses.overallTone === 'amber'
                  ? AlertTriangle
                  : Activity
              }
            />
          </div>
          <div className="mt-2.5">
            <div className={`text-lg font-bold tracking-tight ${TONE_TEXT_CLASS[overviewStatuses.overallTone]}`}>
              Stack Light: {systemHealth.stackLight}
            </div>
            <div className="text-[12px] text-[#475569] mt-0.5 truncate">
              {systemHealth.statusLabel}
              {connectionStatus.latencyMs !== null ? ` · ${connectionStatus.latencyMs} ms` : ''}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#D6E3F3] px-4 py-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">Active Alerts</span>
            <StatusPill
              tone={overviewStatuses.alertsTone}
              label={activeAlertsCount === 0 ? 'Clear' : `${activeAlertsCount} Open`}
              icon={activeAlertsCount === 0 ? CheckCircle2 : Bell}
            />
          </div>
          <div className="mt-2.5">
            <div className="text-lg font-bold tabular-nums tracking-tight text-[#0F172A]">
              {activeAlertsCount}{' '}
              <span className="text-xs font-normal text-[#475569]">
                / {alerts.length} total
              </span>
            </div>
            <div className="text-[12px] text-[#475569] mt-0.5 font-mono tabular-nums">
              {criticalAlertsCount} Critical · {warningAlertsCount} Warning
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#D6E3F3] px-4 py-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">RFID Signal Health</span>
            <StatusPill
              tone={overviewStatuses.rfidTone}
              label={overviewStatuses.rfidHeadline}
              icon={Radio}
            />
          </div>
          <div className="mt-2.5">
            <div className={`text-lg font-bold font-mono tabular-nums tracking-tight ${TONE_TEXT_CLASS[overviewStatuses.rfidTone]}`}>
              {sensorDrift.recentMeanRssiDbm !== null
                ? `${sensorDrift.recentMeanRssiDbm} dBm`
                : '—'}
            </div>
            <div className="text-[12px] text-[#475569] mt-0.5 truncate">
              {overviewStatuses.rfidDetail}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#D6E3F3] px-4 py-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">AI Verification Health</span>
            <StatusPill
              tone={overviewStatuses.aiTone}
              label={overviewStatuses.aiHeadline}
              icon={Sparkles}
            />
          </div>
          <div className="mt-2.5">
            <div className={`text-lg font-bold font-mono tabular-nums tracking-tight ${TONE_TEXT_CLASS[overviewStatuses.aiTone]}`}>
              {sensorDrift.aiMeanConfidencePct !== null
                ? `${sensorDrift.aiMeanConfidencePct}%`
                : serviceHealth.aiConfigured
                ? 'Ready'
                : 'Standby'}
            </div>
            <div className="text-[12px] text-[#475569] mt-0.5 truncate">
              {overviewStatuses.aiDetail}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Hardware & Service Monitoring */}
      <section className="bg-white rounded-xl border border-[#D6E3F3] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#D6E3F3] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Hardware &amp; Subsystem Monitoring
            </h3>
          </div>
          <div className="text-[12px] text-[#475569] font-mono tabular-nums">
            {settings.dockDoorId} · Reader {settings.readerId}
            {latestBatchReceivedAt ? ` · Last Sync ${formatShortTime(latestBatchReceivedAt)}` : ''}
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Core Services: UHF Reader, AI Service, WMS Connection */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-[12px] font-semibold text-[#475569]">
              Core Reader &amp; Service Links
            </div>
            <div className="rounded-lg border border-[#E2E8F0] divide-y divide-[#E2E8F0] bg-white">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                    <Wifi className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <span className="truncate">UHF RFID Reader ({settings.readerId})</span>
                  </div>
                  <div className="text-[12px] text-[#475569] font-mono tabular-nums truncate mt-0.5">
                    {readerSerial ? `SN ${readerSerial}` : settings.operatingMode === 'demo' ? 'Local Simulator' : 'No Serial'}
                    {connectionStatus.latencyMs !== null ? ` · ${connectionStatus.latencyMs} ms` : ''}
                  </div>
                </div>
                <StatusPill tone={readerCardStatus.tone} label={readerCardStatus.label} />
              </div>

              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <span>AI Service</span>
                  </div>
                  <div className="text-[12px] text-[#475569] font-mono tabular-nums truncate mt-0.5">
                    {serviceHealth.checked
                      ? serviceHealth.aiConfigured
                        ? `Vision API Ready${serviceHealth.calibrationTemperature !== null ? ` · T=${serviceHealth.calibrationTemperature}` : ''}`
                        : 'API Key Unconfigured'
                      : 'Checking /api/health...'}
                  </div>
                </div>
                <StatusPill
                  tone={
                    !serviceHealth.checked
                      ? 'blue'
                      : !serviceHealth.reachable
                      ? 'red'
                      : serviceHealth.aiConfigured
                      ? 'green'
                      : 'amber'
                  }
                  label={
                    !serviceHealth.checked
                      ? 'Checking'
                      : !serviceHealth.reachable
                      ? 'Offline'
                      : serviceHealth.aiConfigured
                      ? 'Online'
                      : 'Key Missing'
                  }
                />
              </div>

              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <span>WMS Connection</span>
                  </div>
                  <div className="text-[12px] text-[#475569] truncate mt-0.5">
                    {wmsCardStatus.detail}
                  </div>
                </div>
                <StatusPill tone={wmsCardStatus.tone} label={wmsCardStatus.label} />
              </div>
            </div>
          </div>

          {/* UHF Antennas ANT1-ANT4 */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-[#475569]">UHF Antennas (ANT1–ANT4)</span>
              <span className="font-mono tabular-nums text-[#64748B]">
                Weak ≤ {settings.weakRssiThresholdDbm} dBm
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {antennaMetrics.map((ant) => (
                <div
                  key={ant.port}
                  className="rounded-lg border border-[#E2E8F0] px-3 py-2.5 bg-white flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold font-mono text-[#0F172A]">
                      ANT{ant.port}
                    </span>
                    <StatusPill tone={ant.tone} label={ant.statusLabel} />
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-[12px] font-mono tabular-nums">
                    <span className="font-semibold text-[#0F172A]">
                      {ant.meanRssi !== null ? `${ant.meanRssi} dBm` : '— dBm'}
                    </span>
                    <span className="text-[#475569]">{ant.bursts} reads ({ant.sharePct}%)</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.max(ant.bursts > 0 ? 6 : 0, ant.sharePct))}%`,
                        backgroundColor: TONE_BAR_HEX[ant.tone],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Optical Gate IR-1, IR-2, IR-3 */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-[#475569]">Optical Gate Sensors (IR-1–IR-3)</span>
              <span className="font-mono text-[#64748B] truncate">
                Dir: {passage.direction}
              </span>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] divide-y divide-[#E2E8F0] bg-white">
              {irChannelCards.map((ir) => (
                <div
                  key={ir.sensorId}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] truncate">
                      <span className="font-mono font-bold mr-1.5">{ir.sensorId}</span>
                      <span className="text-[#475569] font-normal">· {ir.sensorLabel}</span>
                    </div>
                    <div className="text-[12px] text-[#475569] font-mono tabular-nums mt-0.5">
                      {ir.interruptedCount} trigger(s) · {ir.clearedCount} clear
                      {ir.lastEventAt ? ` · ${formatShortTime(ir.lastEventAt)}` : ''}
                    </div>
                  </div>
                  <StatusPill tone={ir.tone} label={ir.statusLabel} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Monitoring Metrics (RSSI Drift, Antenna Concentration, AI Confidence, Abstention Rate, Operator Overrides) */}
      <section aria-label="Monitoring Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* RSSI Drift */}
        <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">RSSI Drift</span>
            <StatusPill
              tone={
                sensorDrift.rssiDriftStatus === 'Critical Drift'
                  ? 'red'
                  : sensorDrift.rssiDriftStatus === 'Drift Warning'
                  ? 'amber'
                  : sensorDrift.rssiDriftStatus === 'Nominal'
                  ? 'green'
                  : 'blue'
              }
              label={sensorDrift.rssiDriftStatus}
            />
          </div>
          <div className="mt-2.5">
            <div
              className={`text-2xl font-bold font-mono tabular-nums tracking-tight ${
                sensorDrift.rssiDriftStatus === 'Critical Drift'
                  ? 'text-[#B91C1C]'
                  : sensorDrift.rssiDriftStatus === 'Drift Warning'
                  ? 'text-[#B45309]'
                  : sensorDrift.rssiDriftStatus === 'Nominal'
                  ? 'text-[#047857]'
                  : 'text-[#0F172A]'
              }`}
            >
              {sensorDrift.hasDriftBaseline && sensorDrift.rssiDriftDbm !== null
                ? `${sensorDrift.rssiDriftDbm > 0 ? '+' : ''}${sensorDrift.rssiDriftDbm} dBm`
                : '—'}
            </div>
            <div className="text-[12px] text-[#475569] mt-1 font-mono tabular-nums">
              {sensorDrift.hasDriftBaseline
                ? `Recent ${sensorDrift.recentMeanRssiDbm} vs Base ${sensorDrift.baselineMeanRssiDbm} dBm`
                : sensorDrift.hasRfidData
                ? `${sensorDrift.sampleCount}/4 reads for baseline`
                : 'Awaiting RFID stream'}
            </div>
          </div>
        </div>

        {/* Antenna Concentration */}
        <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">Antenna Concentration</span>
            <StatusPill
              tone={
                sensorDrift.dominantAntennaSharePct === null
                  ? 'blue'
                  : sensorDrift.dominantAntennaSharePct >= 80
                  ? 'amber'
                  : 'green'
              }
              label={
                sensorDrift.dominantAntennaSharePct === null
                  ? 'No Data'
                  : sensorDrift.dominantAntennaSharePct >= 80
                  ? 'Skewed'
                  : 'Balanced'
              }
            />
          </div>
          <div className="mt-2.5">
            <div className="text-2xl font-bold font-mono tabular-nums tracking-tight text-[#0F172A]">
              {sensorDrift.dominantAntennaSharePct !== null
                ? `${sensorDrift.dominantAntennaSharePct}%`
                : '—'}
            </div>
            <div className="text-[12px] text-[#475569] mt-1 font-mono tabular-nums truncate">
              A1:{sensorDrift.antennaCounts[1]} · A2:{sensorDrift.antennaCounts[2]} · A3:{sensorDrift.antennaCounts[3]} · A4:{sensorDrift.antennaCounts[4]}
            </div>
          </div>
        </div>

        {/* AI Confidence */}
        <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">AI Confidence</span>
            <StatusPill
              tone={
                sensorDrift.aiMeanConfidencePct === null
                  ? 'blue'
                  : sensorDrift.aiMeanConfidencePct < alertRules.lowConfidenceAlertPct
                  ? 'amber'
                  : 'green'
              }
              label={
                sensorDrift.aiMeanConfidencePct === null
                  ? 'No Runs'
                  : sensorDrift.aiMeanConfidencePct < alertRules.lowConfidenceAlertPct
                  ? 'Below Floor'
                  : 'Calibrated'
              }
            />
          </div>
          <div className="mt-2.5">
            <div
              className={`text-2xl font-bold font-mono tabular-nums tracking-tight ${
                sensorDrift.aiMeanConfidencePct !== null &&
                sensorDrift.aiMeanConfidencePct < alertRules.lowConfidenceAlertPct
                  ? 'text-[#B45309]'
                  : sensorDrift.aiMeanConfidencePct !== null
                  ? 'text-[#047857]'
                  : 'text-[#0F172A]'
              }`}
            >
              {sensorDrift.aiMeanConfidencePct !== null
                ? `${sensorDrift.aiMeanConfidencePct}%`
                : '—'}
            </div>
            <div className="text-[12px] text-[#475569] mt-1 font-mono tabular-nums">
              {sensorDrift.aiInspectionCount} visual inspection(s) · Floor {alertRules.lowConfidenceAlertPct}%
            </div>
          </div>
        </div>

        {/* Abstention Rate */}
        <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">Abstention Rate</span>
            <StatusPill
              tone={
                sensorDrift.aiAbstentionRatePct === null
                  ? 'blue'
                  : sensorDrift.aiAbstentionRatePct > 0
                  ? 'amber'
                  : 'green'
              }
              label={
                sensorDrift.aiAbstentionRatePct === null
                  ? 'No Runs'
                  : sensorDrift.aiAbstentionRatePct > 0
                  ? 'Flagged'
                  : '0% Abstained'
              }
            />
          </div>
          <div className="mt-2.5">
            <div
              className={`text-2xl font-bold font-mono tabular-nums tracking-tight ${
                (sensorDrift.aiAbstentionRatePct ?? 0) > 0
                  ? 'text-[#B45309]'
                  : 'text-[#0F172A]'
              }`}
            >
              {sensorDrift.aiAbstentionRatePct !== null
                ? `${sensorDrift.aiAbstentionRatePct}%`
                : '—'}
            </div>
            <div className="text-[12px] text-[#475569] mt-1 font-mono tabular-nums">
              {abstentionCount} abstained · {sensorDrift.incompleteIrSequences} incomplete IR
            </div>
          </div>
        </div>

        {/* Operator Overrides */}
        <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">Operator Overrides</span>
            <StatusPill
              tone={overrideStats.tone}
              label={
                overrideStats.totalEvaluated >= 3 &&
                overrideStats.ratePct >= alertRules.overrideRateAlertPct
                  ? `${overrideStats.ratePct}% High`
                  : `${overrideStats.ratePct}% Rate`
              }
            />
          </div>
          <div className="mt-2.5">
            <div className="text-2xl font-bold font-mono tabular-nums tracking-tight text-[#0F172A]">
              {overrides.length}
            </div>
            <div className="text-[12px] text-[#475569] mt-1 font-mono tabular-nums">
              {overrideStats.approved} Approved · {overrideStats.rejected} Rejected
            </div>
          </div>
        </div>
      </section>

      {/* 4. Alerts Table & Filters */}
      <section className="bg-white rounded-xl border border-[#D6E3F3] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D6E3F3] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              System Alerts ({filteredAlerts.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter alerts"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0]"
            >
              {(
                [
                  { id: 'all', label: `All (${alerts.length})` },
                  { id: 'unacknowledged', label: `Active (${activeAlertsCount})` },
                  { id: 'critical', label: `Critical (${criticalAlertsCount})` },
                  { id: 'warning', label: `Warning (${warningAlertsCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAlertFilter(tab.id)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    alertFilter === tab.id
                      ? 'bg-[#0B398C] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {alerts.some((a) => a.acknowledged) && (
              <button
                type="button"
                onClick={clearAcknowledgedAlerts}
                className="min-h-[34px] px-3 py-1 rounded-lg border border-[#D6E3F3] bg-white text-xs font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
              >
                Reset Acknowledgments
              </button>
            )}
          </div>
        </div>

        {filteredAlerts.length === 0 ? (
          <div className="px-5 py-6 flex items-center gap-2.5 text-xs text-[#475569]">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" aria-hidden="true" />
            <span>
              {alerts.length === 0
                ? 'No threshold alerts currently triggered under active monitoring conditions.'
                : 'No alerts match the selected filter.'}
            </span>
          </div>
        ) : (
          <>
            {/* Mobile Alert Cards */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {filteredAlerts.map((alert) => {
                const sevTone: StatusTone =
                  alert.severity === 'Critical'
                    ? 'red'
                    : alert.severity === 'Warning'
                    ? 'amber'
                    : 'blue';
                return (
                  <div key={alert.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-[12px] font-semibold text-[#475569]">
                          {alert.id} · {alert.category}
                        </div>
                        <div className="font-bold text-[#0F172A] mt-0.5">{alert.title}</div>
                      </div>
                      <StatusPill
                        tone={sevTone}
                        label={alert.severity}
                        icon={alert.severity === 'Critical' ? ShieldAlert : AlertTriangle}
                      />
                    </div>
                    <p className="text-[#475569] leading-relaxed">{alert.message}</p>
                    <div className="grid grid-cols-2 gap-2 text-[12px] font-mono tabular-nums text-[#475569] pt-1">
                      <div>
                        <span className="text-[#64748B]">Threshold: </span>
                        <span className="text-[#0F172A]">{alert.thresholdValue || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B]">Observed: </span>
                        <span className="text-[#0F172A]">{alert.metricValue || '—'}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                      <span className="font-mono tabular-nums text-[12px] text-[#475569]">
                        {formatUtcTime(alert.triggeredAt)}
                      </span>
                      {!alert.acknowledged ? (
                        <button
                          type="button"
                          onClick={() => acknowledgeAlert(alert.id)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D6E3F3] bg-white text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                          <span>Acknowledge</span>
                        </button>
                      ) : (
                        <StatusPill tone="green" label="Acknowledged" icon={CheckCircle2} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Alerts Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Alert ID</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Category</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Severity</th>
                    <th className="py-2.5 px-4 font-semibold">Description</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Triggered Time</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Threshold</th>
                    <th className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">
                      Acknowledgment Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredAlerts.map((alert) => {
                    const sevTone: StatusTone =
                      alert.severity === 'Critical'
                        ? 'red'
                        : alert.severity === 'Warning'
                        ? 'amber'
                        : 'blue';
                    return (
                      <tr key={alert.id} className="align-top hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3 px-4 font-mono text-[#0F172A] font-semibold whitespace-nowrap">
                          {alert.id}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-[#0F172A] font-medium">
                          {alert.category}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusPill
                            tone={sevTone}
                            label={alert.severity}
                            icon={alert.severity === 'Critical' ? ShieldAlert : AlertTriangle}
                          />
                        </td>
                        <td className="py-3 px-4 min-w-[260px]">
                          <div className="font-semibold text-[#0F172A]">{alert.title}</div>
                          <div className="text-[#475569] mt-0.5 leading-snug">{alert.message}</div>
                          {alert.metricValue && (
                            <div className="text-[12px] font-mono tabular-nums text-[#64748B] mt-1">
                              Observed: <span className="text-[#0F172A]">{alert.metricValue}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-[#475569] whitespace-nowrap">
                          {formatUtcTime(alert.triggeredAt)}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                          {alert.thresholdValue || '—'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {!alert.acknowledged ? (
                            <button
                              type="button"
                              onClick={() => acknowledgeAlert(alert.id)}
                              className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-[#D6E3F3] bg-white text-[#0F172A] font-semibold hover:bg-[#EFF6FF] hover:border-[#BFDBFE] cursor-pointer whitespace-nowrap transition-colors"
                            >
                              <Check className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                              <span>Acknowledge</span>
                            </button>
                          ) : (
                            <StatusPill tone="green" label="Acknowledged" icon={CheckCircle2} />
                          )}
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

      {/* 5. Operator Override Audit Log */}
      <section className="bg-white rounded-xl border border-[#D6E3F3] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D6E3F3] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Operator Override Audit Log ({overrides.length})
            </h3>
          </div>
          {overrides.length > 0 && (
            <div className="flex items-center gap-2 text-[12px] font-mono tabular-nums text-[#475569]">
              <span className="text-[#047857] font-semibold">{overrideStats.approved} Approved</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#B91C1C] font-semibold">{overrideStats.rejected} Rejected</span>
            </div>
          )}
        </div>

        {overrides.length === 0 ? (
          <div className="px-5 py-6 text-xs text-[#475569]">
            No operator overrides or disposition decisions have been logged yet. Overrides submitted from physical inspection or AI visual inspection appear here with original recommendations and final outcomes.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {overrides.map((ovr) => (
                <div key={ovr.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-[#0F172A] truncate">
                        {ovr.targetRef}
                      </div>
                      <div className="text-[12px] text-[#475569] mt-0.5">
                        {ovr.sourceType} · {formatUtcTime(ovr.timestamp)}
                      </div>
                    </div>
                    <StatusPill
                      tone={ovr.operatorDecision === 'Approved' ? 'green' : 'red'}
                      label={ovr.operatorDecision}
                      icon={ovr.operatorDecision === 'Approved' ? CheckCircle2 : XCircle}
                    />
                  </div>
                  <div className="text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Original:</span>{' '}
                    {ovr.originalRecommendation}
                  </div>
                  <div className="text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Reason:</span>{' '}
                    {ovr.overrideReason}
                  </div>
                  <div className="flex items-center justify-between text-[12px] pt-1.5 border-t border-[#E2E8F0]">
                    <span className="font-semibold text-[#0F172A]">{ovr.finalOutcome}</span>
                    <span className="text-[#475569]">By {ovr.operatorName}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Timestamp</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Source</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Target Reference</th>
                    <th className="py-2.5 px-3 font-semibold">Original Recommendation</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Decision &amp; Operator</th>
                    <th className="py-2.5 px-3 font-semibold">Override Reason</th>
                    <th className="py-2.5 px-4 font-semibold">Final Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {overrides.map((ovr) => (
                    <tr key={ovr.id} className="align-top hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums text-[#475569] whitespace-nowrap">
                        {formatUtcTime(ovr.timestamp)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusPill
                          tone={ovr.sourceType === 'AI Visual' ? 'blue' : 'neutral'}
                          label={ovr.sourceType}
                        />
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                        {ovr.targetRef}
                      </td>
                      <td className="py-3 px-3 text-[#475569]">
                        {ovr.originalRecommendation}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusPill
                          tone={ovr.operatorDecision === 'Approved' ? 'green' : 'red'}
                          label={ovr.operatorDecision}
                          icon={ovr.operatorDecision === 'Approved' ? CheckCircle2 : XCircle}
                        />
                        <div className="text-[12px] text-[#475569] mt-1">
                          {ovr.operatorName}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#475569]">{ovr.overrideReason}</td>
                      <td className="py-3 px-4 font-semibold text-[#0F172A]">
                        {ovr.finalOutcome}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* 6. Configurable Alert Trigger Conditions */}
      <section className="bg-white rounded-xl border border-[#D6E3F3] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Alert Configuration &amp; Drift Thresholds
              </h3>
              <p className="text-xs text-[#475569]">
                {canConfigure
                  ? 'Adjust automated notification thresholds across RSSI drift, AI confidence, and operator override rate.'
                  : 'Read-only view for Operators. Contact a Manager or Admin to modify alert rules.'}
              </p>
            </div>
          </div>
          {savedRules && <ConfirmationCheckmark label="Alert Rules Saved" />}
        </div>

        <form
          onSubmit={handleSaveRules}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs"
        >
          <div>
            <label
              htmlFor="rule-rssi-drift"
              className="block font-semibold text-[#0F172A] mb-1.5"
            >
              RSSI Drift Alert (dBm drop)
            </label>
            <input
              id="rule-rssi-drift"
              type="number"
              min={2}
              max={25}
              disabled={!canConfigure}
              value={ruleDraft.rssiDriftThresholdDbm}
              onChange={(e) =>
                setRuleDraft({
                  ...ruleDraft,
                  rssiDriftThresholdDbm: Number(e.target.value) || 8,
                })
              }
              className="w-full min-h-[40px] rounded-lg border border-[#D6E3F3] bg-white px-3 py-2 font-mono tabular-nums text-[#0F172A] disabled:bg-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div>
            <label
              htmlFor="rule-weak-rssi"
              className="block font-semibold text-[#0F172A] mb-1.5"
            >
              Weak Mean RSSI Floor (dBm)
            </label>
            <input
              id="rule-weak-rssi"
              type="number"
              min={-95}
              max={-40}
              disabled={!canConfigure}
              value={ruleDraft.weakRssiMeanThresholdDbm}
              onChange={(e) =>
                setRuleDraft({
                  ...ruleDraft,
                  weakRssiMeanThresholdDbm: Number(e.target.value) || -68,
                })
              }
              className="w-full min-h-[40px] rounded-lg border border-[#D6E3F3] bg-white px-3 py-2 font-mono tabular-nums text-[#0F172A] disabled:bg-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div>
            <label
              htmlFor="rule-low-conf"
              className="block font-semibold text-[#0F172A] mb-1.5"
            >
              AI Confidence Alert Floor (%)
            </label>
            <input
              id="rule-low-conf"
              type="number"
              min={30}
              max={95}
              disabled={!canConfigure}
              value={ruleDraft.lowConfidenceAlertPct}
              onChange={(e) =>
                setRuleDraft({
                  ...ruleDraft,
                  lowConfidenceAlertPct: Number(e.target.value) || 60,
                })
              }
              className="w-full min-h-[40px] rounded-lg border border-[#D6E3F3] bg-white px-3 py-2 font-mono tabular-nums text-[#0F172A] disabled:bg-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div>
            <label
              htmlFor="rule-ovr-rate"
              className="block font-semibold text-[#0F172A] mb-1.5"
            >
              Override Rate Alert (%)
            </label>
            <input
              id="rule-ovr-rate"
              type="number"
              min={5}
              max={90}
              disabled={!canConfigure}
              value={ruleDraft.overrideRateAlertPct}
              onChange={(e) =>
                setRuleDraft({
                  ...ruleDraft,
                  overrideRateAlertPct: Number(e.target.value) || 25,
                })
              }
              className="w-full min-h-[40px] rounded-lg border border-[#D6E3F3] bg-white px-3 py-2 font-mono tabular-nums text-[#0F172A] disabled:bg-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-[#0F172A] min-h-[36px] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canConfigure}
                checked={ruleDraft.aiAbstentionAlertEnabled}
                onChange={(e) =>
                  setRuleDraft({
                    ...ruleDraft,
                    aiAbstentionAlertEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded border-[#D6E3F3] text-[#0B398C] focus:ring-[#2563EB]"
              />
              <span>Notify on AI Abstention / Needs Check</span>
            </label>
            <label className="inline-flex items-center gap-2 text-[#0F172A] min-h-[36px] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canConfigure}
                checked={ruleDraft.apiDisconnectAlertEnabled}
                onChange={(e) =>
                  setRuleDraft({
                    ...ruleDraft,
                    apiDisconnectAlertEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded border-[#D6E3F3] text-[#0B398C] focus:ring-[#2563EB]"
              />
              <span>Notify on Live API Disconnect</span>
            </label>
            <label className="inline-flex items-center gap-2 text-[#0F172A] min-h-[36px] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canConfigure}
                checked={ruleDraft.reversePassageAlertEnabled}
                onChange={(e) =>
                  setRuleDraft({
                    ...ruleDraft,
                    reversePassageAlertEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded border-[#D6E3F3] text-[#0B398C] focus:ring-[#2563EB]"
              />
              <span>Notify on Reverse Optical Gate Passage</span>
            </label>

            {canConfigure && (
              <button
                type="submit"
                className="sm:ml-auto min-h-[40px] px-5 py-2 rounded-lg bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer whitespace-nowrap transition-colors"
              >
                Save Alert Rules
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
};
