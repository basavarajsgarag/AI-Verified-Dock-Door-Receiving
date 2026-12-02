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
  downloadTextFile,
  formatUtcTime,
  SimulatedNoticeBanner,
  VerificationStatusText,
} from '../ui/StatusText';

export const ReportsView: React.FC = () => {
  const {
    asns,
    activeAsn,
    activeScenario,
    analyses,
    rfidEvents,
    irEvents,
    passage,
    wmsReceipts,
    auditLogs,
    settings,
  } = useReceiving();

  const receivedCount = analyses.filter((a) => a.status === 'Received').length;
  const notObservedCount = analyses.filter((a) => a.status === 'Not Observed').length;
  const extraCount = analyses.filter((a) => a.status === 'Extra').length;
  const verifyCount = analyses.filter((a) => a.status === 'Verify Required').length;

  const expectedTotal = activeAsn?.expectedCartonCount || 0;
  const observedExpectedRate =
    expectedTotal > 0 ? Math.round((receivedCount / expectedTotal) * 100) : 0;

  // Simulated 7-day receiving trend chart points grounded in session count
  const trendData = [
    { day: 'Mon', val: 11 },
    { day: 'Tue', val: 8 },
    { day: 'Wed', val: 12 },
    { day: 'Thu', val: 11 },
    { day: 'Fri', val: 12 },
    { day: 'Sat', val: 12 + wmsReceipts.length },
    { day: 'Sun', val: 14 + wmsReceipts.length },
  ];
  const maxTrend = Math.max(16, ...trendData.map((d) => d.val));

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
      runIdentifier: `DEMO-03-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-SIM`,
      isSimulated: true,
      scenario: activeScenario,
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
      sandboxReceiptsCount: wmsReceipts.length,
      recentAuditLogs: auditLogs.slice(0, 20),
    };
    downloadTextFile(
      `trial-run-record-${activeAsn?.asnNumber || 'demo'}.json`,
      JSON.stringify(runRecord, null, 2),
      'application/json'
    );
  };

  // Compute SVG polyline coordinates for trend chart
  const chartW = 420;
  const chartH = 160;
  const padX = 28;
  const padY = 20;
  const points = trendData.map((d, idx) => {
    const x =
      padX + (idx * (chartW - padX * 2)) / Math.max(1, trendData.length - 1);
    const y = chartH - padY - (d.val / maxTrend) * (chartH - padY * 2);
    return { ...d, x, y };
  });
  const polylinePath = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath = `M ${points[0].x},${chartH - padY} L ${points
    .map((p) => `${p.x},${p.y}`)
    .join(' L ')} L ${points[points.length - 1].x},${chartH - padY} Z`;

  // Donut stroke calculations
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Reports & Receiving Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Simulated session reconciliation for {activeAsn?.asnNumber || 'Active ASN'} · Generated {formatUtcTime(new Date().toISOString())}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportRunRecordJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Export Run JSON</span>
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

      {/* 3-Card Top Metric Row (Reference Middle-Right Layout) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">
              Active & Historical ASNs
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
              Session Capture Rate (Simulated)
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

      {/* Charts Row: Receiving Trend Line Chart + Exceptions Donut Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Simulated Receiving Throughput Trend
              </h3>
              <p className="text-xs text-slate-500">
                Daily verified pallets in sandbox trial window
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">Last 7 Days</span>
          </div>

          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-auto"
            role="img"
            aria-label="Line chart showing simulated receiving trend over 7 days"
          >
            <defs>
              <linearGradient id="trendArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            {[0, 0.33, 0.66, 1].map((t) => {
              const y = padY + t * (chartH - padY * 2);
              return (
                <line
                  key={t}
                  x1={padX}
                  y1={y}
                  x2={chartW - padX}
                  y2={y}
                  stroke="#F1F5F9"
                  strokeWidth="1"
                />
              );
            })}
            <path d={areaPath} fill="url(#trendArea)" />
            <polyline
              fill="none"
              stroke="#2563EB"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePath}
            />
            {points.map((p, idx) => (
              <g key={p.day}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={idx === points.length - 1 ? 4.5 : 3.5}
                  fill="#2563EB"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <text
                  x={p.x}
                  y={chartH - 4}
                  fontSize="10"
                  textAnchor="middle"
                  fill="#64748B"
                >
                  {p.day}
                </text>
              </g>
            ))}
          </svg>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Session Exception Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Distribution across current ASN evaluation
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
                  stroke="#10B981"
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
              {!hasAnyExceptions ? (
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

          <div className="text-[11px] text-slate-400 border-t border-slate-100 pt-2.5">
            Simulated rules-engine metrics · Not live production telemetry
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
      </section>

      <SimulatedNoticeBanner
        title="Simulated Reporting Notice"
        description="Exports and charts represent simulated dock-door trial data for evaluation."
      />
    </div>
  );
};
