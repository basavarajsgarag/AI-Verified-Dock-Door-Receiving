import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Download,
  FileJson,
  HelpCircle,
  Package,
  PlusCircle,
  Printer,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import { useAppearance } from '../../context/AppearanceContext';
import { useReceiving } from '../../context/ReceivingContext';
import { formatBrandTagline } from '../../engine/appearanceSettings';
import { IrSensorId, VerificationStatus } from '../../types/receiving';
import {
  ApiConnectionBanner,
  downloadTextFile,
  formatShortTime,
  formatUtcTime,
} from '../ui/StatusText';

type CartonFilter = 'ALL' | 'Received' | 'Not Observed' | 'Extra' | 'Verify Required';

type NeutralTone = 'blue' | 'green' | 'red' | 'neutral';

const TONE_BADGE_CLASSES: Record<NeutralTone, string> = {
  blue: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]',
  green: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]',
  red: 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]',
  neutral: 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]',
};

const TONE_TEXT_CLASSES: Record<NeutralTone, string> = {
  blue: 'text-[#1D4ED8]',
  green: 'text-[#047857]',
  red: 'text-[#B91C1C]',
  neutral: 'text-[#0F172A]',
};

const StatusChip: React.FC<{
  tone: NeutralTone;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}> = ({ tone, label, icon: Icon }) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[12px] font-semibold whitespace-nowrap ${TONE_BADGE_CLASSES[tone]}`}
  >
    {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
    <span>{label}</span>
  </span>
);

const CartonStatusBadge: React.FC<{ status: VerificationStatus }> = ({ status }) => {
  if (status === 'Received') {
    return <StatusChip tone="green" label="Received" icon={CheckCircle2} />;
  }
  if (status === 'Extra') {
    return <StatusChip tone="blue" label="Extra" icon={PlusCircle} />;
  }
  if (status === 'Verify Required') {
    return <StatusChip tone="red" label="Verify Required" icon={ShieldAlert} />;
  }
  return <StatusChip tone="neutral" label="Not Observed" icon={HelpCircle} />;
};

function getAsnStatusTone(status: string): NeutralTone {
  if (status === 'Verified' || status === 'Committed') return 'green';
  if (status === 'Verification Required') return 'red';
  if (status === 'In Receiving') return 'blue';
  return 'neutral';
}

export const ReportsView: React.FC = () => {
  const { appearance } = useAppearance();
  const branding = appearance.branding;
  const companyTitle = branding.companyName.trim() || 'Aperture Studio';
  const brandTagline = formatBrandTagline(branding) || 'Dock-Door Receiving';

  const {
    asns,
    asnProgressByNumber,
    activeAsn,
    analyses,
    exceptions,
    rfidEvents,
    irEvents,
    passage,
    objectDetectionMetrics,
    opticalSensorMetrics,
    sensorDrift,
    wmsReceipts,
    auditLogs,
    settings,
    connectionStatus,
    endpointSupport,
    isLoading,
    refreshAll,
    setActiveNav,
  } = useReceiving();

  const [cartonFilter, setCartonFilter] = useState<CartonFilter>('ALL');

  const hasTelemetrySupport =
    settings.operatingMode === 'demo' ||
    connectionStatus.state === 'connected' ||
    rfidEvents.length > 0;

  const hasActiveAsnTelemetry = Boolean(activeAsn) && hasTelemetrySupport;

  const expectedTotal = objectDetectionMetrics.totalExpected;
  const receivedCount = analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Received'
  ).length;
  const notObservedCount = objectDetectionMetrics.unreadExpected;
  const extraCount = objectDetectionMetrics.extraEpcs;
  const verifyCount = analyses.filter(
    (a) => a.status === 'Verify Required'
  ).length;
  const duplicateReadsCount = objectDetectionMetrics.duplicateReads;
  const observedExpectedRate = objectDetectionMetrics.detectionRatePct;

  const strayTagEventsCount = useMemo(() => {
    const strayFromExceptions = exceptions.filter(
      (e) => e.type === 'Possible Stray Read'
    ).length;
    if (strayFromExceptions > 0) return strayFromExceptions;
    return analyses.filter(
      (a) =>
        a.stationaryPersistenceDetected ||
        a.category === 'Possible Stray Read (Stationary)'
    ).length;
  }, [exceptions, analyses]);

  // RFID Antenna Analytics (ANT-1..ANT-4)
  const antennaStats = useMemo(() => {
    const ports: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
    const raw = ports.map((ant) => {
      const events = rfidEvents.filter((r) => r.antenna === ant);
      const totalReads = events.reduce((sum, r) => sum + (r.readCount || 1), 0);
      const avgRssi =
        events.length > 0
          ? Math.round(events.reduce((s, r) => s + r.rssiDbm, 0) / events.length)
          : null;
      return { ant, eventCount: events.length, totalReads, avgRssi };
    });
    const sumAntReads = raw.reduce((acc, a) => acc + a.totalReads, 0);
    const maxAntReads = Math.max(0, ...raw.map((a) => a.totalReads));
    return {
      rows: raw.map((item) => ({
        ...item,
        sharePct:
          sumAntReads > 0 ? Math.round((item.totalReads / sumAntReads) * 100) : null,
        barWidthPct:
          maxAntReads > 0 ? Math.round((item.totalReads / maxAntReads) * 100) : 0,
      })),
      sumAntReads,
      maxAntReads,
    };
  }, [rfidEvents]);

  // Exception Analysis
  const exceptionItems = useMemo(() => {
    const rows = [
      {
        id: 'unread',
        label: 'Unread / Not Observed',
        count: notObservedCount,
        color: '#64748B',
        tone: 'neutral' as NeutralTone,
      },
      {
        id: 'extra',
        label: 'Extra / Unlisted Tags',
        count: extraCount,
        color: '#2563EB',
        tone: 'blue' as NeutralTone,
      },
      {
        id: 'verify',
        label: 'Verification Required',
        count: verifyCount,
        color: '#DC2626',
        tone: 'red' as NeutralTone,
      },
      {
        id: 'duplicate',
        label: 'Duplicate Reads',
        count: duplicateReadsCount,
        color: '#1D4ED8',
        tone: 'blue' as NeutralTone,
      },
      {
        id: 'stray',
        label: 'Stray Tag Events',
        count: strayTagEventsCount,
        color: '#475569',
        tone: 'neutral' as NeutralTone,
      },
    ];
    const totalCount = rows.reduce((s, r) => s + r.count, 0);
    const maxCount = Math.max(0, ...rows.map((r) => r.count));
    return {
      rows: rows.map((r) => ({
        ...r,
        sharePct: totalCount > 0 ? Math.round((r.count / totalCount) * 100) : null,
        barWidthPct: maxCount > 0 ? Math.round((r.count / maxCount) * 100) : 0,
      })),
      totalCount,
    };
  }, [
    notObservedCount,
    extraCount,
    verifyCount,
    duplicateReadsCount,
    strayTagEventsCount,
  ]);

  // Carton-level filter counts & filtered list
  const cartonFilterCounts = useMemo(
    () => ({
      ALL: analyses.length,
      Received: analyses.filter((a) => a.status === 'Received').length,
      'Not Observed': analyses.filter((a) => a.status === 'Not Observed').length,
      Extra: analyses.filter((a) => a.status === 'Extra').length,
      'Verify Required': analyses.filter((a) => a.status === 'Verify Required').length,
    }),
    [analyses]
  );

  const filteredAnalyses = useMemo(() => {
    if (cartonFilter === 'ALL') return analyses;
    return analyses.filter((a) => a.status === cartonFilter);
  }, [analyses, cartonFilter]);

  // Optical Gate duplicate/incomplete sequence summary from existing irEvents & sensorDrift
  const opticalDataAvailable =
    irEvents.length > 0 &&
    (settings.operatingMode === 'demo' ||
      connectionStatus.state === 'connected' ||
      endpointSupport.sensors);

  const opticalDuplicateTriggerCount = useMemo(() => {
    if (irEvents.length === 0) return 0;
    const seenPerSeqSensor = new Set<string>();
    let dups = 0;
    for (const ev of irEvents) {
      if (ev.state !== 'Interrupted') continue;
      const key = `${ev.transitSequenceId || 'default'}:${ev.sensorId}`;
      if (seenPerSeqSensor.has(key)) {
        dups += 1;
      } else {
        seenPerSeqSensor.add(key);
      }
    }
    return dups;
  }, [irEvents]);

  // Shipment Performance rows built from existing asns + asnProgressByNumber
  const shipmentRows = useMemo(() => {
    return asns.map((asn) => {
      const progress = asnProgressByNumber[asn.asnNumber];
      const expected = progress?.expectedCount ?? asn.expectedCartonCount;
      const isActive = asn.asnNumber === activeAsn?.asnNumber;
      const isFinalized =
        asn.arrivalStatus === 'Committed' || asn.arrivalStatus === 'Verified';
      const hasCounts = hasTelemetrySupport || isFinalized;

      const received = hasCounts ? progress?.arrivedCount ?? 0 : null;
      const missing = hasCounts ? progress?.missingCount ?? 0 : null;
      const extra =
        isActive && hasTelemetrySupport
          ? progress?.extraCount ?? extraCount
          : isFinalized
          ? 0
          : null;
      const completionPct =
        hasCounts && expected > 0 && received !== null
          ? Math.min(100, Math.round((received / expected) * 100))
          : null;

      return {
        asn,
        isActive,
        expected,
        received,
        missing,
        extra,
        status: progress?.derivedStatus || asn.arrivalStatus,
        completionPct,
      };
    });
  }, [asns, asnProgressByNumber, activeAsn?.asnNumber, hasTelemetrySupport, extraCount]);

  const handleExportCsv = () => {
    const summaryLines = [
      `# Report Title=AI-Verified Dock-Door Receiving Report`,
      `# Company=${companyTitle}; Brand=${brandTagline}; GeneratedAt=${new Date().toISOString()}`,
      `# ActiveASN=${activeAsn?.asnNumber || 'Not Available'}; DockDoor=${settings.dockDoorId}; Reader=${settings.readerId}; Mode=${settings.operatingMode}`,
      `# Expected=${hasActiveAsnTelemetry ? expectedTotal : 'Not Available'}; Received=${hasActiveAsnTelemetry ? receivedCount : 'Not Available'}; Unread=${hasActiveAsnTelemetry ? notObservedCount : 'Not Available'}; Extra=${hasActiveAsnTelemetry ? extraCount : 'Not Available'}; VerifyRequired=${hasActiveAsnTelemetry ? verifyCount : 'Not Available'}; CaptureRatePct=${hasActiveAsnTelemetry ? observedExpectedRate : 'Not Available'}`,
      `# TotalRfidReads=${antennaStats.sumAntReads}; OpticalDirection=${opticalDataAvailable ? opticalSensorMetrics.movementDirection : 'Not Available'}; OpticalSequence=${opticalDataAvailable ? opticalSensorMetrics.activationSequenceLabel : 'Not Available'}; OpticalTriggers=${opticalDataAvailable ? opticalSensorMetrics.totalInterruptions : 'Not Available'}`,
    ];

    const header = [
      'EPC / Tag ID',
      'ASN Number',
      'Expected Status',
      'RFID Read Count',
      'Average RSSI (dBm)',
      'Classification',
      'Rule Check',
      'AI Recommendation',
      'Final Verification Status',
    ].join(',');

    const rows = analyses.map((a) =>
      [
        a.epc,
        a.asnNumber,
        a.expectedInAsn ? 'Expected' : 'Unlisted',
        hasTelemetrySupport ? a.readCount : 'Not Available',
        a.avgRssiDbm !== null ? a.avgRssiDbm : 'Not Available',
        `"${a.category.replace(/"/g, '""')}"`,
        `"${a.ruleCheckSummary.replace(/"/g, '""')}"`,
        `"${a.recommendedAction.replace(/"/g, '""')}"`,
        `"${a.status}"`,
      ].join(',')
    );

    downloadTextFile(
      `dock-receiving-report-${activeAsn?.asnNumber || 'session'}.csv`,
      [...summaryLines, header, ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportRunRecordJson = () => {
    const runRecord = {
      exportedAt: new Date().toISOString(),
      branding: {
        companyName: companyTitle,
        brandName: branding.brandName,
        brandSubtitle: branding.brandSubtitle,
      },
      apiHost: settings.apiHost,
      setup: {
        operatingMode: settings.operatingMode,
        dockDoor: settings.dockDoorId,
        readerId: settings.readerId,
        sessionId: settings.activeSessionId,
        dedupWindowSeconds: settings.dedupWindowSeconds,
        weakRssiThresholdDbm: settings.weakRssiThresholdDbm,
      },
      receivingSummary: {
        activeAsn: activeAsn?.asnNumber || null,
        totalExpectedCartons: hasActiveAsnTelemetry ? expectedTotal : null,
        successfullyReceivedCartons: hasActiveAsnTelemetry ? receivedCount : null,
        unreadNotObservedCartons: hasActiveAsnTelemetry ? notObservedCount : null,
        extraUnlistedCartons: hasActiveAsnTelemetry ? extraCount : null,
        verificationRequiredCount: hasActiveAsnTelemetry ? verifyCount : null,
        overallCaptureRatePct: hasActiveAsnTelemetry ? observedExpectedRate : null,
      },
      shipmentPerformance: shipmentRows.map((row) => ({
        asnNumber: row.asn.asnNumber,
        supplier: row.asn.supplier,
        dockDoor: row.asn.dockDoor,
        expectedCartons: row.expected,
        receivedCartons: row.received,
        missingCartons: row.missing,
        extraCartons: row.extra,
        verificationStatus: row.status,
        receivingCompletionPct: row.completionPct,
      })),
      rfidAnalytics: {
        totalRfidEvents: rfidEvents.length,
        totalHardwareReads: antennaStats.sumAntReads,
        antennas: antennaStats.rows.map((a) => ({
          antenna: `ANT-${a.ant}`,
          totalReads: a.totalReads,
          avgRssiDbm: a.avgRssi,
          readDistributionPct: a.sharePct,
        })),
      },
      exceptionAnalysis: {
        unreadNotObserved: notObservedCount,
        extraUnlistedTags: extraCount,
        duplicateReads: duplicateReadsCount,
        verificationRequired: verifyCount,
        strayTagEvents: strayTagEventsCount,
      },
      opticalGateAndMovement: {
        available: opticalDataAvailable,
        sensorTriggerCount: opticalDataAvailable
          ? opticalSensorMetrics.totalInterruptions
          : null,
        movementDirection: opticalDataAvailable
          ? opticalSensorMetrics.movementDirection
          : null,
        activationSequence: opticalDataAvailable
          ? opticalSensorMetrics.activationSequenceLabel
          : null,
        uniqueCartonsDetected: hasTelemetrySupport
          ? opticalSensorMetrics.uniqueCartonCount
          : null,
        incompleteSequences: opticalDataAvailable
          ? sensorDrift.incompleteIrSequences
          : null,
        duplicateSensorTriggers: opticalDataAvailable
          ? opticalDuplicateTriggerCount
          : null,
        channels: opticalSensorMetrics.sensorList,
      },
      irPassageInference: passage,
      objectDetectionMetrics,
      analyses,
      wmsReceiptsCount: wmsReceipts.length,
      recentAuditLogs: auditLogs.slice(0, 20),
    };

    downloadTextFile(
      `receiving-report-${activeAsn?.asnNumber || 'live'}.json`,
      JSON.stringify(runRecord, null, 2),
      'application/json'
    );
  };

  const generatedAtLabel = formatUtcTime(new Date().toISOString());

  return (
    <div className="space-y-5">
      <div className="no-print">
        <ApiConnectionBanner
          status={connectionStatus}
          operatingMode={settings.operatingMode}
          onOpenSettings={() => setActiveNav('settings')}
          onRetry={() => void refreshAll()}
          isLoading={isLoading}
        />
      </div>

      {/* Header & Export Toolbar */}
      <header className="bg-white rounded-xl border border-[#D6E3F3] px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0 overflow-hidden">
            {branding.companyLogoDataUrl ? (
              <img
                src={branding.companyLogoDataUrl}
                alt={`${companyTitle} logo`}
                className="w-8 h-8 object-contain"
              />
            ) : (
              <svg viewBox="0 0 32 32" fill="none" className="w-6 h-6" aria-hidden="true">
                <path
                  d="M16 4L5 27H11.5L16 16.5L20.5 27H27L16 4Z"
                  fill="var(--ws-brand-primary, #0B398C)"
                />
                <path
                  d="M16 4L16 16.5L20.5 27H27L16 4Z"
                  fill="var(--ws-brand-secondary, #2864C7)"
                />
                <path
                  d="M12.2 20.5H19.8L18.2 24H13.8L12.2 20.5Z"
                  fill="var(--ws-brand-primary, #0B398C)"
                />
              </svg>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1D4ED8] truncate">
              {companyTitle} · {brandTagline}
            </div>
            <h2 className="text-xl font-bold text-[#0F172A] tracking-tight">
              Receiving Analytics &amp; Verification Reports
            </h2>
            <div className="text-xs text-[#475569] mt-0.5 font-mono tabular-nums truncate">
              Active ASN: {activeAsn?.asnNumber || 'Not Available'} · {settings.dockDoorId} · Generated {generatedAtLabel}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={analyses.length === 0 && asns.length === 0}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportRunRecordJson}
            disabled={analyses.length === 0 && asns.length === 0}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
          >
            <FileJson className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B398C] text-xs font-semibold text-white hover:bg-[#082C6E] cursor-pointer whitespace-nowrap transition-colors"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Report</span>
          </button>
        </div>
      </header>

      {/* 2. Receiving Summary (6 KPI Metrics) */}
      <section aria-label="Receiving Summary">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-[#475569]">Total Expected Cartons</div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
              {activeAsn ? expectedTotal : <span className="text-sm font-sans font-semibold text-[#64748B]">Not Available</span>}
            </div>
            <div className="text-[12px] text-[#64748B] mt-1 truncate">
              {activeAsn ? activeAsn.asnNumber : 'No active ASN'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-[#475569]">Successfully Received</div>
            <div className={`mt-2 text-2xl font-bold font-mono tabular-nums ${hasActiveAsnTelemetry ? 'text-[#047857]' : 'text-[#64748B]'}`}>
              {hasActiveAsnTelemetry ? receivedCount : <span className="text-sm font-sans font-semibold">Not Available</span>}
            </div>
            <div className="text-[12px] text-[#64748B] mt-1 truncate">
              Expected tags confirmed
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-[#475569]">Unread / Not Observed</div>
            <div className={`mt-2 text-2xl font-bold font-mono tabular-nums ${hasActiveAsnTelemetry && notObservedCount > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'}`}>
              {hasActiveAsnTelemetry ? notObservedCount : <span className="text-sm font-sans font-semibold text-[#64748B]">Not Available</span>}
            </div>
            <div className="text-[12px] text-[#64748B] mt-1 truncate">
              Expected without read
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-[#475569]">Extra / Unlisted Cartons</div>
            <div className={`mt-2 text-2xl font-bold font-mono tabular-nums ${hasActiveAsnTelemetry && extraCount > 0 ? 'text-[#1D4ED8]' : 'text-[#0F172A]'}`}>
              {hasActiveAsnTelemetry ? extraCount : <span className="text-sm font-sans font-semibold text-[#64748B]">Not Available</span>}
            </div>
            <div className="text-[12px] text-[#64748B] mt-1 truncate">
              Not on active manifest
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-[#475569]">Verification Required</div>
            <div className={`mt-2 text-2xl font-bold font-mono tabular-nums ${hasActiveAsnTelemetry && verifyCount > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'}`}>
              {hasActiveAsnTelemetry ? verifyCount : <span className="text-sm font-sans font-semibold text-[#64748B]">Not Available</span>}
            </div>
            <div className="text-[12px] text-[#64748B] mt-1 truncate">
              Manual / signal hold
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#D6E3F3] p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-[#475569]">Overall Capture Rate</div>
            <div
              className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
                !hasActiveAsnTelemetry
                  ? 'text-[#64748B]'
                  : observedExpectedRate >= 100
                  ? 'text-[#047857]'
                  : observedExpectedRate > 0
                  ? 'text-[#1D4ED8]'
                  : 'text-[#B91C1C]'
              }`}
            >
              {hasActiveAsnTelemetry ? (
                `${observedExpectedRate}%`
              ) : (
                <span className="text-sm font-sans font-semibold">Not Available</span>
              )}
            </div>
            <div className="text-[12px] text-[#64748B] mt-1 font-mono tabular-nums truncate">
              {hasActiveAsnTelemetry
                ? `${objectDetectionMetrics.uniqueExpectedDetected}/${expectedTotal} expected EPCs`
                : 'Awaiting telemetry'}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Shipment Performance */}
      <section className="bg-white rounded-xl border border-[#D6E3F3] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Shipment Performance ({shipmentRows.length})
            </h3>
          </div>
          <span className="text-xs text-[#475569] font-mono tabular-nums">
            {wmsReceipts.length} WMS receipt(s) committed
          </span>
        </div>

        {shipmentRows.length === 0 ? (
          <div className="px-5 py-6 text-xs text-[#475569]">
            Not Available — no ASN manifests have been loaded into the current workspace.
          </div>
        ) : (
          <>
            {/* Mobile Shipment Cards */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {shipmentRows.map((row) => {
                const statusTone = getAsnStatusTone(row.status);
                return (
                  <div key={row.asn.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-[#0F172A]">
                          {row.asn.asnNumber}
                        </span>
                        {row.isActive && (
                          <span className="ml-2 text-[11px] font-semibold text-[#1D4ED8]">
                            Active
                          </span>
                        )}
                        <div className="text-[12px] text-[#475569]">
                          {row.asn.supplier} · {row.asn.dockDoor}
                        </div>
                      </div>
                      <StatusChip tone={statusTone} label={row.status} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-[12px]">
                      <div>Expected: <strong>{row.expected}</strong></div>
                      <div>Received: <strong>{row.received ?? 'Not Available'}</strong></div>
                      <div>Missing: <strong>{row.missing ?? 'Not Available'}</strong></div>
                      <div>Extra: <strong>{row.extra ?? 'Not Available'}</strong></div>
                    </div>
                    <div className="pt-1">
                      <div className="flex items-center justify-between text-[12px] font-mono tabular-nums mb-1">
                        <span className="text-[#475569]">Completion</span>
                        <span className="font-semibold text-[#0F172A]">
                          {row.completionPct !== null ? `${row.completionPct}%` : 'Not Available'}
                        </span>
                      </div>
                      {row.completionPct !== null && (
                        <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${row.completionPct}%`,
                              backgroundColor:
                                row.status === 'Verification Required'
                                  ? '#DC2626'
                                  : row.completionPct >= 100
                                  ? '#16A34A'
                                  : '#2563EB',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Shipment Performance Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-2.5 px-5 font-semibold whitespace-nowrap">ASN Number</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Expected</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Received</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Missing</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Extra</th>
                    <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Verification Status</th>
                    <th className="py-2.5 px-5 font-semibold text-right whitespace-nowrap">
                      Receiving Completion
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {shipmentRows.map((row) => {
                    const statusTone = getAsnStatusTone(row.status);
                    return (
                      <tr key={row.asn.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3 px-5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#0F172A]">
                              {row.asn.asnNumber}
                            </span>
                            {row.isActive && (
                              <span className="text-[11px] font-semibold text-[#1D4ED8]">
                                Active Dock
                              </span>
                            )}
                          </div>
                          <div className="text-[12px] text-[#475569]">
                            {row.asn.supplier} · {row.asn.dockDoor}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0F172A]">
                          {row.expected}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#047857]">
                          {row.received !== null ? row.received : <span className="text-[#64748B] font-sans font-normal">Not Available</span>}
                        </td>
                        <td className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${row.missing && row.missing > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'}`}>
                          {row.missing !== null ? row.missing : <span className="text-[#64748B] font-sans font-normal">Not Available</span>}
                        </td>
                        <td className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${row.extra && row.extra > 0 ? 'text-[#1D4ED8]' : 'text-[#0F172A]'}`}>
                          {row.extra !== null ? row.extra : <span className="text-[#64748B] font-sans font-normal">Not Available</span>}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <StatusChip tone={statusTone} label={row.status} />
                        </td>
                        <td className="py-3 px-5 whitespace-nowrap">
                          {row.completionPct !== null ? (
                            <div className="flex items-center justify-end gap-2.5">
                              <div className="w-24 h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${row.completionPct}%`,
                                    backgroundColor:
                                      row.status === 'Verification Required'
                                        ? '#DC2626'
                                        : row.completionPct >= 100
                                        ? '#16A34A'
                                        : '#2563EB',
                                  }}
                                />
                              </div>
                              <span className="w-10 text-right font-mono tabular-nums font-semibold text-[#0F172A]">
                                {row.completionPct}%
                              </span>
                            </div>
                          ) : (
                            <div className="text-right text-[#64748B]">Not Available</div>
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

      {/* 4 & 5. RFID Analytics + Exception Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 4. RFID Analytics (Portal Antenna Read Distribution) */}
        <section className="lg:col-span-7 bg-white rounded-xl border border-[#D6E3F3] p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F172A]">
                RFID Analytics · Antenna Read Distribution
              </h3>
            </div>
            <div className="text-xs font-mono tabular-nums text-[#475569]">
              {hasTelemetrySupport
                ? `${antennaStats.sumAntReads} total reads · ${rfidEvents.length} event(s)`
                : 'Not Available'}
            </div>
          </div>

          {!hasTelemetrySupport && rfidEvents.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B]">
              Not Available — connect a live RFID gateway or enable telemetry to view ANT-1 through ANT-4 distribution.
            </div>
          ) : (
            <>
              {/* Antenna-wise Comparison Chart with Readable Scale Axis */}
              <div className="space-y-3">
                <div className="space-y-3">
                  {antennaStats.rows.map((bar) => {
                    const isWeak =
                      bar.avgRssi !== null &&
                      bar.avgRssi <= settings.weakRssiThresholdDbm;
                    const barColor = isWeak ? '#DC2626' : '#2563EB';
                    return (
                      <div key={bar.ant} className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-bold text-[#0F172A]">
                            ANT-{bar.ant}
                          </span>
                          <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
                            <span className="font-semibold text-[#0F172A]">
                              {bar.totalReads} reads
                            </span>
                            <span className="text-[#475569]">
                              {bar.sharePct !== null ? `${bar.sharePct}%` : '0%'}
                            </span>
                            <span
                              className={`font-semibold ${
                                bar.avgRssi === null
                                  ? 'text-[#64748B] font-sans font-normal'
                                  : isWeak
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#047857]'
                              }`}
                            >
                              {bar.avgRssi !== null
                                ? `${bar.avgRssi} dBm`
                                : 'Not Available'}
                            </span>
                          </div>
                        </div>
                        <div className="h-3.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-md overflow-hidden">
                          <div
                            className="h-full rounded-sm transition-all duration-200"
                            style={{
                              width: `${bar.barWidthPct}%`,
                              backgroundColor: barColor,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Clear Scale Axis Reference */}
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#64748B] border-t border-[#E2E8F0] pt-1.5">
                  <span>0 reads</span>
                  <span>{Math.round(antennaStats.maxAntReads * 0.25)}</span>
                  <span>{Math.round(antennaStats.maxAntReads * 0.5)}</span>
                  <span>{Math.round(antennaStats.maxAntReads * 0.75)}</span>
                  <span>{antennaStats.maxAntReads} max reads</span>
                </div>
              </div>

              {/* Compact Tabular Antenna Readout */}
              <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Antenna</th>
                      <th className="py-2 px-3 font-semibold text-right">Total RFID Reads</th>
                      <th className="py-2 px-3 font-semibold text-right">Average RSSI</th>
                      <th className="py-2 px-3 font-semibold text-right">Distribution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {antennaStats.rows.map((row) => (
                      <tr key={row.ant}>
                        <td className="py-2 px-3 font-mono font-semibold text-[#0F172A]">
                          ANT-{row.ant}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                          {row.totalReads}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums ${
                            row.avgRssi === null
                              ? 'text-[#64748B] font-sans'
                              : row.avgRssi <= settings.weakRssiThresholdDbm
                              ? 'text-[#B91C1C] font-semibold'
                              : 'text-[#047857] font-semibold'
                          }`}
                        >
                          {row.avgRssi !== null ? `${row.avgRssi} dBm` : 'Not Available'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#475569]">
                          {row.sharePct !== null ? `${row.sharePct}%` : 'Not Available'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* 5. Exception Analysis */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-[#D6E3F3] p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F172A]">
                Session Exception Breakdown
              </h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#475569]">
              {hasActiveAsnTelemetry
                ? `${exceptionItems.totalCount} total event(s)`
                : 'Not Available'}
            </span>
          </div>

          {!hasActiveAsnTelemetry ? (
            <div className="py-8 text-center text-xs text-[#64748B]">
              Not Available — select an active ASN with live or session telemetry to evaluate exceptions.
            </div>
          ) : (
            <div className="space-y-3 flex-1 flex flex-col justify-between">
              {exceptionItems.totalCount === 0 && (
                <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#047857]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>0 Receiving Exceptions Detected · Session Nominal</span>
                </div>
              )}

              <div className="space-y-3">
                {exceptionItems.rows.map((item) => (
                  <div key={item.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#0F172A]">{item.label}</span>
                      <span className={`font-mono tabular-nums font-semibold ${item.count > 0 ? TONE_TEXT_CLASSES[item.tone] : 'text-[#64748B]'}`}>
                        {item.count}
                        {exceptionItems.totalCount > 0 && item.sharePct !== null
                          ? ` (${item.sharePct}%)`
                          : ''}
                      </span>
                    </div>
                    <div className="h-2.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-md overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all duration-200"
                        style={{
                          width: `${item.barWidthPct}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-[12px] text-[#475569] border-t border-[#E2E8F0] pt-2.5 flex items-center justify-between font-mono tabular-nums">
                <span>Within-Window Deduped:</span>
                <span className="font-semibold text-[#0F172A]">
                  {objectDetectionMetrics.withinWindowDuplicateReads} burst(s)
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 7. Optical Gate and Movement Report */}
      <section className="bg-white rounded-xl border border-[#D6E3F3] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Optical Gate &amp; Movement Report
            </h3>
          </div>
          <span className="text-xs text-[#475569]">
            {opticalDataAvailable
              ? opticalSensorMetrics.sequenceNote
              : 'Not Available — no optical IR gate events recorded in this session'}
          </span>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="text-[12px] text-[#475569] font-medium">Sensor Trigger Count</div>
              <div className="text-base font-bold font-mono tabular-nums text-[#0F172A] mt-0.5">
                {opticalDataAvailable ? opticalSensorMetrics.totalInterruptions : 'Not Available'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="text-[12px] text-[#475569] font-medium">Movement Direction</div>
              <div
                className={`text-base font-bold mt-0.5 ${
                  !opticalDataAvailable
                    ? 'text-[#64748B] font-normal text-sm'
                    : passage.direction === 'Outbound / Reverse'
                    ? 'text-[#B91C1C]'
                    : passage.direction === 'Inbound'
                    ? 'text-[#047857]'
                    : 'text-[#1D4ED8]'
                }`}
              >
                {opticalDataAvailable
                  ? `${opticalSensorMetrics.movementDirection} (${passage.direction})`
                  : 'Not Available'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="text-[12px] text-[#475569] font-medium">Activation Sequence</div>
              <div className="text-sm font-bold font-mono text-[#0F172A] mt-1 truncate">
                {opticalDataAvailable
                  ? opticalSensorMetrics.activationSequenceLabel
                  : 'Not Available'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="text-[12px] text-[#475569] font-medium">Unique Cartons Detected</div>
              <div className="text-base font-bold font-mono tabular-nums text-[#0F172A] mt-0.5">
                {hasTelemetrySupport ? opticalSensorMetrics.uniqueCartonCount : 'Not Available'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="text-[12px] text-[#475569] font-medium">Incomplete / Duplicate Seq</div>
              <div
                className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                  opticalDataAvailable &&
                  (sensorDrift.incompleteIrSequences > 0 || opticalDuplicateTriggerCount > 0)
                    ? 'text-[#B91C1C]'
                    : 'text-[#0F172A]'
                }`}
              >
                {opticalDataAvailable
                  ? `${sensorDrift.incompleteIrSequences} inc · ${opticalDuplicateTriggerCount} dup`
                  : 'Not Available'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(['IR-1', 'IR-2', 'IR-3'] as IrSensorId[]).map((sensorId) => {
              const ch = opticalSensorMetrics.sensors[sensorId];
              const hasChannelEvents = ch.totalEvents > 0;
              const tone: NeutralTone = !hasChannelEvents
                ? 'neutral'
                : ch.currentState === 'Interrupted'
                ? 'red'
                : 'green';
              const stateText = !hasChannelEvents
                ? 'Not Available'
                : ch.currentState;
              return (
                <div
                  key={sensorId}
                  className="rounded-lg border border-[#E2E8F0] px-3.5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] truncate">
                      <span className="font-mono font-bold mr-1.5">{ch.sensorId}</span>
                      <span className="text-[#475569] font-normal">· {ch.sensorLabel}</span>
                    </div>
                    <div className="text-[12px] font-mono tabular-nums text-[#475569] mt-0.5">
                      {hasChannelEvents
                        ? `${ch.interruptedCount} interrupted · ${ch.clearedCount} cleared · ${formatShortTime(ch.lastEventAt)}`
                        : 'No optical triggers recorded'}
                    </div>
                  </div>
                  <StatusChip tone={tone} label={stateText} />
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Carton-Level Verification Report */}
      <section className="bg-white rounded-xl border border-[#D6E3F3] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Carton-Level Verification Report ({filteredAnalyses.length})
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              EPC-by-EPC deterministic rule evaluation, RF telemetry, and recommended action.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter carton verification rows"
            className="no-print inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0]"
          >
            {(
              [
                { id: 'ALL', label: `All (${cartonFilterCounts.ALL})` },
                { id: 'Received', label: `Received (${cartonFilterCounts.Received})` },
                { id: 'Not Observed', label: `Missing (${cartonFilterCounts['Not Observed']})` },
                { id: 'Extra', label: `Extra (${cartonFilterCounts.Extra})` },
                {
                  id: 'Verify Required',
                  label: `Verify Required (${cartonFilterCounts['Verify Required']})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCartonFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  cartonFilter === tab.id
                    ? 'bg-[#0B398C] text-white'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/80'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {analyses.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#475569]">
            Not Available — select an active ASN and connect your live API host or session telemetry to view carton-level verification.
          </div>
        ) : filteredAnalyses.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#475569]">
            No cartons match the selected filter.
          </div>
        ) : (
          <>
            {/* Mobile Carton Summary Cards */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {filteredAnalyses.map((a) => (
                <div key={`${a.asnNumber}-${a.epc}`} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-[#0F172A] truncate">
                        {a.epc}
                      </div>
                      <div className="text-[12px] text-[#475569] font-mono">
                        {a.asnNumber} · {a.expectedInAsn ? 'Expected' : 'Unlisted'}
                      </div>
                    </div>
                    <CartonStatusBadge status={a.status} />
                  </div>
                  <div className="text-[#0F172A] font-medium">{a.category}</div>
                  <div className="text-[#475569]">{a.ruleCheckSummary}</div>
                  <div className="text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Recommendation:</span>{' '}
                    {a.recommendedAction}
                  </div>
                  <div className="flex items-center justify-between font-mono tabular-nums text-[12px] text-[#475569] pt-1 border-t border-[#E2E8F0]">
                    <span>
                      Reads: {hasTelemetrySupport ? a.readCount : 'Not Available'}
                    </span>
                    <span>
                      Avg RSSI:{' '}
                      {a.avgRssiDbm !== null ? `${a.avgRssiDbm} dBm` : 'Not Available'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold whitespace-nowrap">EPC / Tag ID</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">ASN Number</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Expected Status</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">RFID Reads</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Avg RSSI</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Classification</th>
                    <th className="py-2.5 px-3 font-semibold">Rule Check</th>
                    <th className="py-2.5 px-3 font-semibold">AI Recommendation</th>
                    <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Final Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredAnalyses.map((a) => (
                    <tr
                      key={`${a.asnNumber}-${a.epc}`}
                      className="align-top hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                        {a.epc}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#0F172A] whitespace-nowrap">
                        {a.asnNumber}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusChip
                          tone={a.expectedInAsn ? 'blue' : 'neutral'}
                          label={a.expectedInAsn ? 'Expected' : 'Unlisted'}
                        />
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-[#0F172A] whitespace-nowrap">
                        {hasTelemetrySupport ? (
                          a.readCount
                        ) : (
                          <span className="text-[#64748B] font-sans">Not Available</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-[#475569] whitespace-nowrap">
                        {a.avgRssiDbm !== null ? (
                          `${a.avgRssiDbm} dBm`
                        ) : (
                          <span className="text-[#64748B] font-sans">Not Available</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#0F172A] whitespace-nowrap">
                        {a.category}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#475569] min-w-[180px]">
                        {a.ruleCheckSummary}
                      </td>
                      <td className="py-3 px-3 text-[#475569] min-w-[200px]">
                        {a.recommendedAction}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <CartonStatusBadge status={a.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
