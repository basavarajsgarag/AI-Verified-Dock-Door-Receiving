import React from 'react';
import {
  Download,
  FileJson,
  Printer,
} from 'lucide-react';
import { useAppearance } from '../../context/AppearanceContext';
import { useReceiving } from '../../context/ReceivingContext';
import { formatBrandTagline } from '../../engine/appearanceSettings';
import { KpiMetricCard } from '../ui/CommonPrimitives';
import {
  ApiConnectionBanner,
  downloadTextFile,
  formatUtcTime,
  VerificationStatusText,
} from '../ui/StatusText';

export const ReportsView: React.FC = () => {
  const { appearance } = useAppearance();
  const branding = appearance.branding;
  const companyTitle = branding.companyName.trim() || 'Aperture Studio';
  const brandTagline = formatBrandTagline(branding) || 'Dock-Door Receiving';
  const {
    asns,
    activeAsn,
    analyses,
    rfidEvents,
    irEvents,
    passage,
    objectDetectionMetrics,
    opticalSensorMetrics,
    wmsReceipts,
    auditLogs,
    settings,
    connectionStatus,
    isLoading,
    refreshAll,
    setActiveNav,
  } = useReceiving();

  const receivedCount = analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Received'
  ).length;
  const notObservedCount = objectDetectionMetrics.unreadExpected;
  const extraCount = objectDetectionMetrics.extraEpcs;
  const verifyCount = analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Verify Required'
  ).length;

  const expectedTotal = objectDetectionMetrics.totalExpected;
  const uniqueExpectedDetected = objectDetectionMetrics.uniqueExpectedDetected;
  const observedExpectedRate = objectDetectionMetrics.detectionRatePct;

  const hasTelemetrySupport =
    settings.operatingMode === 'demo' ||
    connectionStatus.state === 'connected' ||
    rfidEvents.length > 0;

  const antennaBars = ([1, 2, 3, 4] as const).map((ant) => {
    const events = rfidEvents.filter((r) => r.antenna === ant);
    const totalReads = events.reduce((sum, r) => sum + r.readCount, 0);
    const avgRssi =
      events.length > 0
        ? Math.round(events.reduce((s, r) => s + r.rssiDbm, 0) / events.length)
        : null;
    return { ant, totalReads, avgRssi };
  });
  const maxAntReads = Math.max(1, ...antennaBars.map((a) => a.totalReads));
  const sumAntReads = antennaBars.reduce((acc, a) => acc + a.totalReads, 0);

  const totalExc = Math.max(1, notObservedCount + extraCount + verifyCount);
  const excSegments = [
    {
      label: 'Unread / Not Observed',
      count: notObservedCount,
      pct: Math.round((notObservedCount / totalExc) * 100),
      color: appearance.graphColors.missing,
    },
    {
      label: 'Extra / Unlisted Tag',
      count: extraCount,
      pct: Math.round((extraCount / totalExc) * 100),
      color: appearance.graphColors.exception,
    },
    {
      label: 'Verify / Stray / Hold',
      count: verifyCount,
      pct: Math.round((verifyCount / totalExc) * 100),
      color: appearance.graphColors.reviewHold,
    },
  ];
  const hasAnyExceptions = notObservedCount + extraCount + verifyCount > 0;

  const handleExportCsv = () => {
    const summaryComment = [
      `# Company=${companyTitle}`,
      `Brand=${brandTagline}`,
      `ASN=${activeAsn?.asnNumber || 'NONE'}`,
      `Expected=${expectedTotal}`,
      `UniqueExpectedDetected=${uniqueExpectedDetected}`,
      `UniqueTotalDetected=${objectDetectionMetrics.uniqueDetectedEpcs}`,
      `Unread=${notObservedCount}`,
      `Extra=${extraCount}`,
      `DuplicateReads=${objectDetectionMetrics.duplicateReads}`,
      `SessionCaptureRatePct=${observedExpectedRate}`,
      `OpticalDirection=${opticalSensorMetrics.movementDirection}`,
      `OpticalSequence=${opticalSensorMetrics.activationSequenceLabel}`,
      `OpticalTriggers=${opticalSensorMetrics.totalInterruptions}`,
    ].join('; ');
    const header =
      'ASN,EPC,ExpectedInASN,Status,Category,ReadCount,AvgRSSI_dBm,RuleCheckSummary,TransitSignalProfile,RecommendedAction';
    const rows = analyses.map((a) =>
      [
        a.asnNumber,
        a.epc,
        a.expectedInAsn ? 'YES' : 'NO',
        a.status,
        `"${a.category}"`,
        a.readCount,
        a.avgRssiDbm ?? '',
        `"${a.ruleCheckSummary}"`,
        `"${a.transitSignalProfile}"`,
        `"${a.recommendedAction.replace(/"/g, '""')}"`,
      ].join(',')
    );
    downloadTextFile(
      `dock-receiving-report-${activeAsn?.asnNumber || 'session'}.csv`,
      [summaryComment, header, ...rows].join('\n'),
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
        dockDoor: settings.dockDoorId,
        readerId: settings.readerId,
        sessionId: settings.activeSessionId,
        dedupWindowSeconds: settings.dedupWindowSeconds,
        weakRssiThresholdDbm: settings.weakRssiThresholdDbm,
      },
      asn: activeAsn,
      irPassageInference: passage,
      opticalSensorMetrics,
      objectDetectionMetrics,
      verificationSummary: {
        expectedTotal,
        uniqueExpectedDetected,
        uniqueDetectedEpcs: objectDetectionMetrics.uniqueDetectedEpcs,
        receivedCount,
        notObservedCount,
        extraCount,
        duplicateReads: objectDetectionMetrics.duplicateReads,
        sessionCaptureRatePct: observedExpectedRate,
        verifyCount,
      },
      analyses,
      rawRfidEventCount: rfidEvents.length,
      irEventCount: irEvents.length,
      wmsReceiptsCount: wmsReceipts.length,
      recentAuditLogs: auditLogs.slice(0, 20),
    };
    downloadTextFile(
      `receiving-report-${activeAsn?.asnNumber || 'live'}.json`,
      JSON.stringify(runRecord, null, 2),
      'application/json'
    );
  };

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;

  return (
    <div className="space-y-6">
      <ApiConnectionBanner
        status={connectionStatus}
        operatingMode={settings.operatingMode}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#EBF3FF] border border-[#C5DAFA] flex items-center justify-center shrink-0 overflow-hidden">
            {branding.companyLogoDataUrl ? (
              <img
                src={branding.companyLogoDataUrl}
                alt={`${companyTitle} logo`}
                className="w-8 h-8 object-contain"
              />
            ) : (
              <svg viewBox="0 0 32 32" fill="none" className="w-6 h-6" aria-hidden="true">
                <path d="M16 4L5 27H11.5L16 16.5L20.5 27H27L16 4Z" fill="var(--ws-brand-primary, #0B398C)" />
                <path d="M16 4L16 16.5L20.5 27H27L16 4Z" fill="var(--ws-brand-secondary, #2864C7)" />
                <path d="M12.2 20.5H19.8L18.2 24H13.8L12.2 20.5Z" fill="var(--ws-brand-primary, #0B398C)" />
              </svg>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0B398C] truncate">
              {companyTitle} · {brandTagline}
            </div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              Reports &amp; Receiving Analytics
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Live session reconciliation for {activeAsn?.asnNumber || 'No Active ASN'} · Generated {formatUtcTime(new Date().toISOString())}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={analyses.length === 0}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportRunRecordJson}
            disabled={analyses.length === 0}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer disabled:opacity-50 transition-colors"
          >
            <FileJson className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B398C] text-xs font-semibold text-white hover:bg-[#082C6E] cursor-pointer transition-colors"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* 3-Card Top Metric Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiMetricCard
          surface="solid"
          accentTone="orange"
          label="Live Shipments (ASNs)"
          available={asns.length > 0}
          value={asns.length}
          subtext="Queued ASN manifests"
          unavailableReason="No ASN manifests available in this session."
        />

        <KpiMetricCard
          surface="solid"
          accentTone="green"
          label="Session Capture Rate"
          available={Boolean(activeAsn) && hasTelemetrySupport}
          value={`${observedExpectedRate}%`}
          subtext={`${uniqueExpectedDetected}/${expectedTotal} unique expected · ${notObservedCount} unread · ${extraCount} extra · ${objectDetectionMetrics.duplicateReads} dup reads`}
          unavailableReason={
            !activeAsn
              ? 'Select an ASN manifest to calculate carton capture rate.'
              : 'Live telemetry offline; capture rate hidden until data resumes.'
          }
          valueColorClass="text-[#0E834B]"
        />

        <KpiMetricCard
          surface="solid"
          accentTone="purple"
          label="Optical Gate Direction"
          available={hasTelemetrySupport}
          value={
            opticalSensorMetrics.movementDirection !== 'Idle'
              ? `${opticalSensorMetrics.movementDirection} (${passage.direction})`
              : passage.direction
          }
          subtext={`Seq: ${opticalSensorMetrics.activationSequenceLabel} · ${opticalSensorMetrics.totalInterruptions} IR trigger(s) · ${opticalSensorMetrics.uniqueCartonCount} unique RFID tag(s)`}
          unavailableReason="Live telemetry offline; optical gate direction unavailable."
        />
      </div>

      {/* Stacked Directly-Labeled Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 surface-solid rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Portal Antenna Read Distribution
              </h3>
              <p className="text-xs text-[#475569]">
                Directly labeled read volume, share %, and mean RSSI per portal antenna
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#475569] tabular-nums">
              {rfidEvents.length} events
            </span>
          </div>

          <div className="space-y-4">
            {antennaBars.map((bar) => {
              const barPct =
                bar.totalReads > 0 ? Math.round((bar.totalReads / maxAntReads) * 100) : 0;
              const sharePct =
                sumAntReads > 0 ? Math.round((bar.totalReads / sumAntReads) * 100) : 0;
              return (
                <div key={bar.ant} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-[#0F172A]">
                      ANT-{bar.ant}
                    </span>
                    <span className="font-mono tabular-nums text-[#0F172A] font-semibold">
                      {bar.totalReads} reads ({sharePct}%) ·{' '}
                      <span className="text-[#475569] font-normal">
                        {bar.avgRssi !== null ? `${bar.avgRssi} dBm` : 'No reads'}
                      </span>
                    </span>
                  </div>
                  <div className="h-3 bg-[#EFF5FC] border border-[#D6E3F3] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${barPct}%`,
                        backgroundImage: `linear-gradient(to right, ${appearance.graphColors.expected}, ${appearance.graphColors.observed})`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 surface-solid rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Session Exception Breakdown
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Directly labeled distribution across active ASN evaluation
            </p>
          </div>

          <div className="flex flex-col items-center gap-5 my-4">
            <svg width="128" height="128" viewBox="0 0 120 120" aria-label="Exception donut chart">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="#EFF5FC"
                strokeWidth="18"
              />
              {hasAnyExceptions ? (
                excSegments.map((seg) => {
                  const dashLen = (seg.count / totalExc) * circumference;
                  const dashArray = `${dashLen} ${circumference - dashLen}`;
                  const dashOffset = -runningOffset;
                  runningOffset += dashLen;
                  if (seg.count === 0) return null;
                  return (
                    <circle
                      key={seg.label}
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 60 60)"
                    />
                  );
                })
              ) : (
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke={analyses.length > 0 ? appearance.graphColors.verified : '#D6E3F3'}
                  strokeWidth="18"
                />
              )}
              <text
                x="60"
                y="64"
                textAnchor="middle"
                fontSize="14"
                fontWeight="700"
                fill="#0F172A"
              >
                {hasAnyExceptions ? notObservedCount + extraCount + verifyCount : 0}
              </text>
            </svg>

            <div className="space-y-2.5 text-xs w-full">
              {analyses.length === 0 ? (
                <div className="text-center text-[#475569]">No active verification data</div>
              ) : !hasAnyExceptions ? (
                <div className="text-center text-[#0E834B] font-semibold">
                  100% Nominal · 0 Active Exceptions
                </div>
              ) : (
                excSegments.map((seg) => (
                  <div
                    key={seg.label}
                    className="flex items-center justify-between gap-4 px-3 py-2 rounded-xl bg-[#EFF5FC] border border-[#D6E3F3]"
                  >
                    <span className="flex items-center gap-2 text-[#0F172A] font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span>{seg.label}</span>
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#0F172A]">
                      {seg.pct}% ({seg.count})
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Carton-Level Reconciliation Summary */}
      <section className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D6E3F3]">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Carton-Level Verification Summary
          </h3>
        </div>
        {analyses.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#475569]">
            No verification data available. Connect your live API host to view carton reconciliation.
          </div>
        ) : (
          <>
            {/* Mobile Carton Summary Cards */}
            <div className="md:hidden divide-y divide-[#D6E3F3]">
              {analyses.map((a) => (
                <div key={a.epc} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#0F172A]">{a.epc}</span>
                    <VerificationStatusText status={a.status} />
                  </div>
                  <div className="text-[#475569]">{a.category}</div>
                  <div className="flex items-center justify-between font-mono tabular-nums text-[13px] text-[#475569]">
                    <span>{a.readCount} reads · {a.avgRssiDbm !== null ? `${a.avgRssiDbm} dBm` : '—'}</span>
                    <span>{a.ruleCheckSummary}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3]">
                  <tr>
                    <th className="py-3 px-5 font-semibold">EPC</th>
                    <th className="py-3 px-4 font-semibold">Classification</th>
                    <th className="py-3 px-4 font-semibold text-right">Reads</th>
                    <th className="py-3 px-4 font-semibold text-right">Avg RSSI</th>
                    <th className="py-3 px-4 font-semibold">Rule Check</th>
                    <th className="py-3 px-5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E3F3]">
                  {analyses.map((a) => (
                    <tr key={a.epc} className="hover:bg-[#EFF5FC]/70">
                      <td className="py-3 px-5 font-mono font-semibold text-[#0F172A]">
                        {a.epc}
                      </td>
                      <td className="py-3 px-4 text-[#475569]">{a.category}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#0F172A]">
                        {a.readCount}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#475569]">
                        {a.avgRssiDbm !== null ? `${a.avgRssiDbm} dBm` : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#475569]">
                        {a.ruleCheckSummary}
                      </td>
                      <td className="py-3 px-5">
                        <VerificationStatusText status={a.status} />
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
