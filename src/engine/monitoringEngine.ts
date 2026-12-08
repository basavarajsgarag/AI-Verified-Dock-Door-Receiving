import {
  AiImageVerificationResult,
  AlertRuleConfig,
  ApiConnectionStatus,
  IrSensorEvent,
  OperatingMode,
  OperatorInspectionRecord,
  OperatorOverrideRecord,
  RfidReadEvent,
  SystemAlert,
} from '../types/receiving';
import { PassageInference } from './verificationEngine';

export const DEFAULT_ALERT_RULES: AlertRuleConfig = {
  rssiDriftThresholdDbm: 8,
  weakRssiMeanThresholdDbm: -68,
  aiAbstentionAlertEnabled: true,
  lowConfidenceAlertPct: 60,
  overrideRateAlertPct: 25,
  apiDisconnectAlertEnabled: true,
  reversePassageAlertEnabled: true,
};

export interface SensorDriftSummary {
  hasRfidData: boolean;
  hasDriftBaseline: boolean;
  sampleCount: number;
  recentMeanRssiDbm: number | null;
  baselineMeanRssiDbm: number | null;
  rssiDriftDbm: number | null;
  rssiDriftStatus: 'Unavailable' | 'Nominal' | 'Drift Warning' | 'Critical Drift';
  antennaCounts: Record<1 | 2 | 3 | 4, number>;
  dominantAntennaSharePct: number | null;
  incompleteIrSequences: number;
  aiInspectionCount: number;
  aiMeanConfidencePct: number | null;
  aiAbstentionRatePct: number | null;
}

export function computeSensorAndSignalDrift(params: {
  rfidEvents: RfidReadEvent[];
  irEvents: IrSensorEvent[];
  aiAnalyses: AiImageVerificationResult[];
  rules: AlertRuleConfig;
}): SensorDriftSummary {
  const { rfidEvents, irEvents, aiAnalyses, rules } = params;
  const sorted = [...rfidEvents].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const antennaCounts: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const ev of sorted) {
    antennaCounts[ev.antenna] = (antennaCounts[ev.antenna] || 0) + ev.readCount;
  }
  const totalReads = Object.values(antennaCounts).reduce((a, b) => a + b, 0);
  const maxAnt = Math.max(...Object.values(antennaCounts));
  const dominantAntennaSharePct =
    totalReads > 0 ? Math.round((maxAnt / totalReads) * 100) : null;

  let recentMeanRssiDbm: number | null = null;
  let baselineMeanRssiDbm: number | null = null;
  let rssiDriftDbm: number | null = null;
  let rssiDriftStatus: SensorDriftSummary['rssiDriftStatus'] = 'Unavailable';

  if (sorted.length > 0) {
    if (sorted.length >= 4) {
      const split = Math.floor(sorted.length / 2);
      const recentSlice = sorted.slice(0, split);
      const baselineSlice = sorted.slice(split);

      recentMeanRssiDbm = Math.round(
        recentSlice.reduce((s, e) => s + e.rssiDbm, 0) / recentSlice.length
      );
      baselineMeanRssiDbm = Math.round(
        baselineSlice.reduce((s, e) => s + e.rssiDbm, 0) / baselineSlice.length
      );
      rssiDriftDbm = recentMeanRssiDbm - baselineMeanRssiDbm;

      const dropMagnitude = Math.max(0, baselineMeanRssiDbm - recentMeanRssiDbm);
      if (
        dropMagnitude >= rules.rssiDriftThresholdDbm ||
        recentMeanRssiDbm <= rules.weakRssiMeanThresholdDbm
      ) {
        rssiDriftStatus =
          dropMagnitude >= rules.rssiDriftThresholdDbm + 4 ||
          recentMeanRssiDbm <= rules.weakRssiMeanThresholdDbm - 4
            ? 'Critical Drift'
            : 'Drift Warning';
      } else {
        rssiDriftStatus = 'Nominal';
      }
    } else {
      recentMeanRssiDbm = Math.round(
        sorted.reduce((s, e) => s + e.rssiDbm, 0) / sorted.length
      );
      rssiDriftStatus =
        recentMeanRssiDbm <= rules.weakRssiMeanThresholdDbm
          ? 'Drift Warning'
          : 'Nominal';
    }
  }

  // Count IR sequences that started with one beam without pairing with the second
  const irBySeq = new Map<string, Set<string>>();
  for (const ir of irEvents) {
    if (!irBySeq.has(ir.transitSequenceId)) {
      irBySeq.set(ir.transitSequenceId, new Set());
    }
    if (ir.state === 'Interrupted') {
      irBySeq.get(ir.transitSequenceId)!.add(ir.sensorId);
    }
  }
  let incompleteIrSequences = 0;
  for (const sensors of irBySeq.values()) {
    if (sensors.size === 1) incompleteIrSequences++;
  }

  const aiCount = aiAnalyses.length;
  const aiMeanConfidencePct =
    aiCount > 0
      ? Math.round(
          aiAnalyses.reduce((s, a) => s + a.calibratedConfidencePct, 0) / aiCount
        )
      : null;
  const aiAbstentionRatePct =
    aiCount > 0
      ? Math.round(
          (aiAnalyses.filter((a) => a.abstained).length / aiCount) * 100
        )
      : null;

  return {
    hasRfidData: sorted.length > 0,
    hasDriftBaseline: sorted.length >= 4,
    sampleCount: sorted.length,
    recentMeanRssiDbm,
    baselineMeanRssiDbm,
    rssiDriftDbm,
    rssiDriftStatus,
    antennaCounts,
    dominantAntennaSharePct,
    incompleteIrSequences,
    aiInspectionCount: aiCount,
    aiMeanConfidencePct,
    aiAbstentionRatePct,
  };
}

export function buildOverrideRecords(
  inspections: OperatorInspectionRecord[],
  aiAnalyses: AiImageVerificationResult[]
): OperatorOverrideRecord[] {
  const list: OperatorOverrideRecord[] = [];

  for (const ins of inspections) {
    if (ins.decision === 'Pending') continue;
    list.push({
      id: `ovr-insp-${ins.id}`,
      timestamp: ins.inspectedAt,
      sourceType: 'Deterministic Rule Engine',
      targetRef: `${ins.asnNumber} · ${ins.epc}`,
      operatorName: ins.operatorName,
      originalRecommendation:
        ins.originalRecommendation || `${ins.exceptionType} (Hold for Inspection)`,
      operatorDecision: ins.decision,
      overrideReason: `${ins.physicalResult} — ${ins.correctiveAction}`,
      finalOutcome:
        ins.decision === 'Approved'
          ? 'Approved for WMS Receiving'
          : 'Held / Rejected Exception',
    });
  }

  for (const ai of aiAnalyses) {
    if (!ai.operatorOverride) continue;
    list.push({
      id: `ovr-ai-${ai.id}`,
      timestamp: ai.operatorOverride.overriddenAt,
      sourceType: 'AI Visual',
      targetRef: `${ai.asnNumber || 'Unlinked'} · ${ai.fileName}`,
      operatorName: ai.operatorOverride.operatorName,
      originalRecommendation: `${ai.conditionStatus} (${ai.calibratedConfidencePct}% calibrated${
        ai.abstained ? ', Abstained' : ''
      })`,
      operatorDecision: ai.operatorOverride.decision,
      overrideReason: ai.operatorOverride.reason,
      finalOutcome: ai.operatorOverride.finalOutcome,
    });
  }

  return list.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

export function evaluateSystemAlerts(params: {
  operatingMode: OperatingMode;
  connectionStatus: ApiConnectionStatus;
  passage: PassageInference;
  drift: SensorDriftSummary;
  aiAnalyses: AiImageVerificationResult[];
  overrides: OperatorOverrideRecord[];
  rules: AlertRuleConfig;
  acknowledgedAlertIds: string[];
}): SystemAlert[] {
  const {
    operatingMode,
    connectionStatus,
    passage,
    drift,
    aiAnalyses,
    overrides,
    rules,
    acknowledgedAlertIds,
  } = params;

  const alerts: SystemAlert[] = [];
  const ackSet = new Set(acknowledgedAlertIds);
  const nowIso = new Date().toISOString();

  if (
    rules.apiDisconnectAlertEnabled &&
    operatingMode === 'live' &&
    connectionStatus.state === 'error'
  ) {
    const id = 'alert-api-disconnect';
    alerts.push({
      id,
      severity: 'Critical',
      category: 'Connectivity',
      title: 'Live API Gateway Disconnected',
      message: connectionStatus.message,
      metricValue: 'OFFLINE',
      thresholdValue: 'Connected',
      triggeredAt: nowIso,
      acknowledged: ackSet.has(id),
    });
  }

  if (rules.reversePassageAlertEnabled && passage.direction === 'Outbound / Reverse') {
    const id = 'alert-reverse-passage';
    alerts.push({
      id,
      severity: 'Critical',
      category: 'Safety Gate',
      title: 'Reverse Optical Passage Detected (IR-2 → IR-1)',
      message: passage.sequenceSummary,
      metricValue: passage.direction,
      thresholdValue: 'Inbound (IR-1 → IR-2)',
      triggeredAt: nowIso,
      acknowledged: ackSet.has(id),
    });
  }

  if (
    drift.hasRfidData &&
    (drift.rssiDriftStatus === 'Drift Warning' ||
      drift.rssiDriftStatus === 'Critical Drift')
  ) {
    const id = 'alert-rssi-drift';
    alerts.push({
      id,
      severity: drift.rssiDriftStatus === 'Critical Drift' ? 'Critical' : 'Warning',
      category: 'Signal Drift',
      title: 'UHF RFID RSSI Signal Drift Detected',
      message:
        drift.rssiDriftDbm !== null
          ? `Recent mean RSSI (${drift.recentMeanRssiDbm} dBm) shifted ${drift.rssiDriftDbm} dBm vs baseline (${drift.baselineMeanRssiDbm} dBm).`
          : `Recent mean RSSI (${drift.recentMeanRssiDbm} dBm) dropped below threshold.`,
      metricValue: `${drift.recentMeanRssiDbm} dBm`,
      thresholdValue: `≥ ${rules.weakRssiMeanThresholdDbm} dBm (Δ < ${rules.rssiDriftThresholdDbm} dBm)`,
      triggeredAt: nowIso,
      acknowledged: ackSet.has(id),
    });
  }

  const latestAi = aiAnalyses[0];
  if (
    rules.aiAbstentionAlertEnabled &&
    latestAi &&
    (latestAi.abstained || latestAi.calibratedConfidencePct < rules.lowConfidenceAlertPct)
  ) {
    const id = `alert-ai-${latestAi.id}`;
    alerts.push({
      id,
      severity: 'Warning',
      category: 'AI Validation',
      title: latestAi.abstained
        ? 'AI Visual Model Abstained — Manual Inspection Required'
        : 'Low Calibrated AI Visual Confidence',
      message:
        latestAi.abstentionReason ||
        `${latestAi.fileName} calibrated confidence (${latestAi.calibratedConfidencePct}%) is below ${rules.lowConfidenceAlertPct}%.`,
      metricValue: `${latestAi.calibratedConfidencePct}% (${latestAi.confidenceCategory})`,
      thresholdValue: `≥ ${rules.lowConfidenceAlertPct}%`,
      triggeredAt: latestAi.analyzedAt,
      acknowledged: ackSet.has(id),
    });
  }

  const totalAiDecisions = aiAnalyses.length;
  const aiOverridesCount = aiAnalyses.filter((a) => Boolean(a.operatorOverride)).length;
  const totalEvaluated = Math.max(totalAiDecisions, overrides.length);
  if (totalEvaluated >= 3) {
    const overridePct = Math.round(
      ((totalAiDecisions > 0 ? aiOverridesCount : overrides.length) / totalEvaluated) *
        100
    );
    if (overridePct >= rules.overrideRateAlertPct) {
      const id = 'alert-override-rate';
      alerts.push({
        id,
        severity: 'Warning',
        category: 'Override Rate',
        title: 'Elevated Operator Override Rate',
        message: `${overridePct}% of recent verification decisions required operator override.`,
        metricValue: `${overridePct}%`,
        thresholdValue: `< ${rules.overrideRateAlertPct}%`,
        triggeredAt: nowIso,
        acknowledged: ackSet.has(id),
      });
    }
  }

  return alerts;
}
