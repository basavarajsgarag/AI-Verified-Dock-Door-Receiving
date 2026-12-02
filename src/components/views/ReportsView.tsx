import React from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileJson,
  Printer,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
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

  // Antenna read distribution computed strictly from live RFID events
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

  // Donut breakdown for exception categories
  const totalExc = Math.max(1, notObservedCount + extraCount + verifyCount);
  const excSegments = [
    {
      label: 'Unread / Not Observed',
      count: notObservedCount,
      pct: Math.round((notObservedCount / totalExc) * 100),
      color: '#2563EB',
    },
    {
      label: 'Extra / Unlisted Tag',
      count: extraCount,
      pct: Math.round((extraCount / totalExc) * 100),
      color: '#F97316',
    },
    {
      label: 'Verify / Stray / Hold',
      count: verifyCount,
      pct: Math.round((verifyCount / totalExc) * 100),
      color: '#EAB308',
    },
  ];
  const hasAnyExceptions = notObservedCount + extraCount + verifyCount > 0;

  const handleExportCsv = () => {
    const header =
      'ASN,EPC,ExpectedInASN,Status,Category,ReadCount,AvgRSSI_dBm,ConfidencePct,RecommendedAction';
    const rows = analyses.map((a) =>
      [
        a.asnNumber,
        a.epc,
        a.expectedInAsn ? 'YES' : 'NO',
        a.status,
        `"${a.category}"`,
        a.readCount,
        a.avgRssiDbm ?? '',
        a.confidenceScore,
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
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Reports & Receiving Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live session reconciliation for {activeAsn?.asnNumber || 'No Active ASN'} · Generated {formatUtcTime(new Date().toISOString())}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={analyses.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportRunRecordJson}
            disabled={analyses.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* 3-Card Top Metric Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">
              Live Shipments (ASNs)
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {asns.length}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">
              Session Capture Rate
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {observedExpectedRate}%
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">
              Optical Gate Direction
            </div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {passage.direction}
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row: Live Antenna Read Distribution + Exceptions Donut Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Portal Antenna Read Distribution
              </h3>
              <p className="text-xs text-slate-500">
                Live read volume and mean RSSI per portal antenna
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {rfidEvents.length} events
            </span>
          </div>

          <div className="space-y-3.5">
            {antennaBars.map((bar) => (
              <div key={bar.ant} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-slate-800">
                    ANT-{bar.ant}
                  </span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {bar.totalReads} reads ·{' '}
                    {bar.avgRssi !== null ? `${bar.avgRssi} dBm` : 'No reads'}
                  </span>
                </div>
                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all duration-200"
                    style={{
                      width: `${
                        bar.totalReads > 0
                          ? Math.round((bar.totalReads / maxAntReads) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Session Exception Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Distribution across active ASN evaluation
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 my-4">
            <svg width="120" height="120" viewBox="0 0 120 120" aria-label="Exception donut chart">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="#F1F5F9"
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
                  stroke={analyses.length > 0 ? '#10B981' : '#E2E8F0'}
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

            <div className="space-y-2.5 text-xs w-full sm:w-auto">
              {analyses.length === 0 ? (
                <div className="text-slate-500">No active verification data</div>
              ) : !hasAnyExceptions ? (
                <div className="text-emerald-700 font-semibold">
                  100% Nominal · 0 Active Exceptions
                </div>
              ) : (
                excSegments.map((seg) => (
                  <div key={seg.label} className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-2 text-slate-700">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span>{seg.label}</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {seg.pct}% ({seg.count})
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Carton-Level Reconciliation Table */}
      <section className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            Carton-Level Verification Summary
          </h3>
        </div>
        {analyses.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No verification data available. Connect your live API host to view carton reconciliation.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-3 px-5 font-semibold">EPC</th>
                  <th className="py-3 px-4 font-semibold">Classification</th>
                  <th className="py-3 px-4 font-semibold text-right">Reads</th>
                  <th className="py-3 px-4 font-semibold text-right">Avg RSSI</th>
                  <th className="py-3 px-5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analyses.map((a) => (
                  <tr key={a.epc} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-mono font-semibold text-slate-900">
                      {a.epc}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{a.category}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-800">
                      {a.readCount}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-700">
                      {a.avgRssiDbm !== null ? `${a.avgRssiDbm} dBm` : '—'}
                    </td>
                    <td className="py-3 px-5">
                      <VerificationStatusText status={a.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
