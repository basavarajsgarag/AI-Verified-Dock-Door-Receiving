import React from 'react';
import {
  Download,
  FileJson,
  Printer,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { KpiMetricCard } from '../ui/CommonPrimitives';
import {
  ApiConnectionBanner,
  downloadTextFile,
  formatUtcTime,
  VerificationStatusText,
} from '../ui/StatusText';

export const ReportsView: React.FC = () => {
  const {
    asns,
    activeAsn,
    analyses,
    rfidEvents,
    irEvents,
    passage,
    wmsReceipts,
    auditLogs,
    settings,
    connectionStatus,
    isLoading,
    refreshAll,
    setActiveNav,
  } = useReceiving();

  const receivedCount = analyses.filter((a) => a.status === 'Received').length;
  const notObservedCount = analyses.filter((a) => a.status === 'Not Observed').length;
  const extraCount = analyses.filter((a) => a.status === 'Extra').length;
  const verifyCount = analyses.filter((a) => a.status === 'Verify Required').length;

  const expectedTotal = activeAsn?.expectedCartonCount || 0;
  const observedExpectedRate =
    expectedTotal > 0 ? Math.round((receivedCount / expectedTotal) * 100) : 0;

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
      color: '#FF5A1F',
    },
    {
      label: 'Extra / Unlisted Tag',
      count: extraCount,
      pct: Math.round((extraCount / totalExc) * 100),
      color: '#5141A8',
    },
    {
      label: 'Verify / Stray / Hold',
      count: verifyCount,
      pct: Math.round((verifyCount / totalExc) * 100),
      color: '#F2A900',
    },
  ];
  const hasAnyExceptions = notObservedCount + extraCount + verifyCount > 0;

  const handleExportCsv = () => {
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
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportRunRecordJson = () => {
    const runRecord = {
      exportedAt: new Date().toISOString(),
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
      verificationSummary: {
        expectedTotal,
        receivedCount,
        notObservedCount,
        extraCount,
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
        <div>
          <h2 className="text-xl font-bold text-[#252525]">
            Reports &amp; Receiving Analytics
          </h2>
          <p className="text-xs text-[#777777] mt-0.5">
            Live session reconciliation for {activeAsn?.asnNumber || 'No Active ASN'} · Generated {formatUtcTime(new Date().toISOString())}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={analyses.length === 0}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#EBECEF] bg-white text-xs font-semibold text-[#252525] hover:bg-[#F7F7F9] cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#777777]" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportRunRecordJson}
            disabled={analyses.length === 0}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#EBECEF] bg-white text-xs font-semibold text-[#252525] hover:bg-[#F7F7F9] cursor-pointer disabled:opacity-50 transition-colors"
          >
            <FileJson className="w-3.5 h-3.5 text-[#777777]" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FF5A1F] text-xs font-semibold text-white hover:bg-[#E54B12] cursor-pointer transition-colors"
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
          subtext={`${receivedCount} of ${expectedTotal} expected cartons verified`}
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
          value={passage.direction}
          subtext={passage.status}
          unavailableReason="Live telemetry offline; optical gate direction unavailable."
        />
      </div>

      {/* Stacked Directly-Labeled Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 surface-solid rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#252525]">
                Portal Antenna Read Distribution
              </h3>
              <p className="text-xs text-[#777777]">
                Directly labeled read volume, share %, and mean RSSI per portal antenna
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#777777] tabular-nums">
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
                    <span className="font-mono font-bold text-[#252525]">
                      ANT-{bar.ant}
                    </span>
                    <span className="font-mono tabular-nums text-[#252525] font-semibold">
                      {bar.totalReads} reads ({sharePct}%) ·{' '}
                      <span className="text-[#777777] font-normal">
                        {bar.avgRssi !== null ? `${bar.avgRssi} dBm` : 'No reads'}
                      </span>
                    </span>
                  </div>
                  <div className="h-3 bg-[#F7F7F9] border border-[#EBECEF] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#FF5A1F] to-[#FF8A54] rounded-full transition-all duration-200"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 surface-solid rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#252525]">
              Session Exception Breakdown
            </h3>
            <p className="text-xs text-[#777777] mt-0.5">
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
                stroke="#F7F7F9"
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
                  stroke={analyses.length > 0 ? '#16B86A' : '#EBECEF'}
                  strokeWidth="18"
                />
              )}
              <text
                x="60"
                y="64"
                textAnchor="middle"
                fontSize="14"
                fontWeight="700"
                fill="#252525"
              >
                {hasAnyExceptions ? notObservedCount + extraCount + verifyCount : 0}
              </text>
            </svg>

            <div className="space-y-2.5 text-xs w-full">
              {analyses.length === 0 ? (
                <div className="text-center text-[#777777]">No active verification data</div>
              ) : !hasAnyExceptions ? (
                <div className="text-center text-[#0E834B] font-semibold">
                  100% Nominal · 0 Active Exceptions
                </div>
              ) : (
                excSegments.map((seg) => (
                  <div
                    key={seg.label}
                    className="flex items-center justify-between gap-4 px-3 py-2 rounded-xl bg-[#F7F7F9] border border-[#EBECEF]"
                  >
                    <span className="flex items-center gap-2 text-[#252525] font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span>{seg.label}</span>
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#252525]">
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
        <div className="px-5 py-4 border-b border-[#EBECEF]">
          <h3 className="text-sm font-semibold text-[#252525]">
            Carton-Level Verification Summary
          </h3>
        </div>
        {analyses.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#777777]">
            No verification data available. Connect your live API host to view carton reconciliation.
          </div>
        ) : (
          <>
            {/* Mobile Carton Summary Cards */}
            <div className="md:hidden divide-y divide-[#EBECEF]">
              {analyses.map((a) => (
                <div key={a.epc} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#252525]">{a.epc}</span>
                    <VerificationStatusText status={a.status} />
                  </div>
                  <div className="text-[#777777]">{a.category}</div>
                  <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-[#777777]">
                    <span>{a.readCount} reads · {a.avgRssiDbm !== null ? `${a.avgRssiDbm} dBm` : '—'}</span>
                    <span>{a.ruleCheckSummary}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F7F9] text-[#777777] border-b border-[#EBECEF]">
                  <tr>
                    <th className="py-3 px-5 font-semibold">EPC</th>
                    <th className="py-3 px-4 font-semibold">Classification</th>
                    <th className="py-3 px-4 font-semibold text-right">Reads</th>
                    <th className="py-3 px-4 font-semibold text-right">Avg RSSI</th>
                    <th className="py-3 px-4 font-semibold">Rule Check</th>
                    <th className="py-3 px-5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBECEF]">
                  {analyses.map((a) => (
                    <tr key={a.epc} className="hover:bg-[#F7F7F9]/70">
                      <td className="py-3 px-5 font-mono font-semibold text-[#252525]">
                        {a.epc}
                      </td>
                      <td className="py-3 px-4 text-[#777777]">{a.category}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#252525]">
                        {a.readCount}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#777777]">
                        {a.avgRssiDbm !== null ? `${a.avgRssiDbm} dBm` : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#777777]">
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
