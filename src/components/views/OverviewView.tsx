import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Layers,
  Play,
  PlusCircle,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import { SCENARIO_CATALOG } from '../../data/seedData';
import { useReceiving } from '../../context/ReceivingContext';
import { DockPortalIllustration } from '../PortalSchematic';
import {
  formatShortTime,
  SimulatedNoticeBanner,
} from '../ui/StatusText';

export const OverviewView: React.FC = () => {
  const {
    asns,
    activeAsn,
    activeScenario,
    analyses,
    exceptions,
    wmsReceipts,
    irEvents,
    rfidEvents,
    passage,
    stackLight,
    overallSummary,
    runScenario,
    setActiveNav,
    setActiveAsnNumber,
    isStreaming,
    toggleStream,
    isSimulatingTransition,
  } = useReceiving();

  const totalExpected = activeAsn?.expectedCartonCount ?? 0;
  const detectedExpected = analyses.filter(
    (a) => a.expectedInAsn && a.readCount > 0
  ).length;
  const requireVerification = analyses.filter(
    (a) => a.status === 'Verify Required' || a.status === 'Not Observed'
  ).length;
  const extraCartons = analyses.filter((a) => a.status === 'Extra').length;
  const completedReceipts = wmsReceipts.length;
  const progressPct =
    totalExpected > 0 ? Math.round((detectedExpected / totalExpected) * 100) : 0;

  const stackStyles =
    stackLight === 'Green'
      ? {
          card: 'bg-emerald-50/80 border-emerald-200',
          iconBg: 'bg-emerald-500 text-white',
          title: 'Portal Ready · Inbound Verified',
          Icon: CheckCircle2,
        }
      : stackLight === 'Red'
      ? {
          card: 'bg-red-50/80 border-red-200',
          iconBg: 'bg-red-600 text-white',
          title: 'Reverse Passage Hold',
          Icon: ShieldAlert,
        }
      : {
          card: 'bg-amber-50/80 border-amber-200',
          iconBg: 'bg-amber-500 text-white',
          title: 'Verification Required',
          Icon: AlertTriangle,
        };

  const StackIcon = stackStyles.Icon;

  return (
    <div className="space-y-6">
      {/* Hero Banner matching reference aesthetic */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200/80 bg-gradient-to-r from-[#EEF4FF] via-[#F7FAFF] to-[#DFECFF] p-6 sm:p-7 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              AI-Verified Dock-Door Receiving
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-xl">
              Smarter Receiving. Greater Accuracy. Real-time ASN reconciliation powered by simulated UHF RFID reads, IR direction gates, and explainable verification rules.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveNav('verification')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Inspect Verification Matrix</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={toggleStream}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  isStreaming
                    ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isStreaming ? 'Pause Simulated Stream' : 'Start Simulated Stream'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <DockPortalIllustration
              compact
              passage={passage}
              irEvents={irEvents}
              recentReads={rfidEvents}
            />
          </div>
        </div>
      </section>

      {/* 5-Card KPI Strip with Reference Icon Accents */}
      <section aria-label="Receiving Key Metrics">
        {isSimulatingTransition ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="bg-white border border-slate-200/80 rounded-xl p-4 h-24 animate-pulse"
              >
                <div className="h-3 bg-slate-200 rounded w-24 mb-3" />
                <div className="h-7 bg-slate-200 rounded w-12" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Expected Cartons */}
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Box className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 truncate">
                  Expected ({activeAsn?.asnNumber || '—'})
                </div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {totalExpected}
                </div>
              </div>
            </div>

            {/* Detected Cartons + Progress Bar */}
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-500 truncate">
                  Detected Cartons
                </div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {detectedExpected} / {totalExpected}
                </div>
                <div className="mt-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Requiring Verification */}
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 truncate">
                  Verify Required
                </div>
                <div
                  className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${
                    requireVerification > 0 ? 'text-amber-700' : 'text-slate-900'
                  }`}
                >
                  {requireVerification}
                </div>
              </div>
            </div>

            {/* Extra Cartons */}
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <PlusCircle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 truncate">
                  Extra Cartons
                </div>
                <div
                  className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${
                    extraCartons > 0 ? 'text-blue-700' : 'text-slate-900'
                  }`}
                >
                  {extraCartons}
                </div>
              </div>
            </div>

            {/* Completed Sandbox Receipts */}
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-3.5 col-span-2 lg:col-span-1">
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 truncate">
                  Completed Receipts
                </div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {completedReceipts}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Recent Activity + Portal Status Summary Card (Reference Layout) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Portal Activity
            </h3>
            <button
              type="button"
              onClick={() => setActiveNav('rfid')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {rfidEvents.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 flex-1 flex items-center justify-center">
              No RFID events captured in current session. Trigger a scenario below to simulate portal reads.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 flex-1">
              {rfidEvents.slice(0, 5).map((ev) => (
                <li
                  key={ev.id}
                  className="px-5 py-3 text-xs flex items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono font-semibold text-slate-900">
                      {ev.epc}
                    </span>
                    <span className="text-slate-600 truncate">
                      Detected at Dock Door 04 on ANT-{ev.antenna} ({ev.rssiDbm} dBm · {ev.readCount} reads)
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                    {formatShortTime(ev.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className={`lg:col-span-4 border rounded-xl p-6 flex flex-col items-center justify-center text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${stackStyles.card}`}
        >
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center mb-3 ${stackStyles.iconBg}`}
          >
            <StackIcon className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">{stackStyles.title}</h3>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed max-w-xs">
            {overallSummary}
          </p>
          <div className="mt-4 text-[11px] font-mono text-slate-500">
            Simulated Mode · IR Gate: {passage.direction}
          </div>
        </section>
      </div>

      {/* Scenario Simulator */}
      <section className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Receiving Scenario Simulator (ASN-1001)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Simulate normal receipt, unread carton occlusion, extra unlisted carton, stationary stray read, or reverse pallet passage.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          {SCENARIO_CATALOG.map((sc) => {
            const isSelected = activeScenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => runScenario(sc.id)}
                disabled={isSimulatingTransition}
                className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-blue-50/70 border-blue-600 text-slate-900'
                    : 'bg-slate-50/50 border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    {sc.shortLabel}
                  </span>
                  <Play
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-blue-600' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="text-[11px] leading-snug text-slate-600 line-clamp-2">
                  {sc.expectedOutcome}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom 2-Column Grid: Recent Shipments + Exception Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Shipments (ASNs)
            </h3>
            <button
              type="button"
              onClick={() => setActiveNav('asn')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              Manage ASNs →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-3 px-5 font-semibold">ASN #</th>
                  <th className="py-3 px-4 font-semibold">Supplier</th>
                  <th className="py-3 px-4 font-semibold text-right">Expected Cartons</th>
                  <th className="py-3 px-5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {asns.map((asn) => (
                  <tr
                    key={asn.id}
                    onClick={() => setActiveAsnNumber(asn.asnNumber)}
                    className={`hover:bg-slate-50/80 cursor-pointer ${
                      asn.asnNumber === activeAsn?.asnNumber ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <td className="py-3 px-5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {asn.asnNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-700 truncate max-w-[200px]">
                      {asn.supplier}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-800">
                      {asn.expectedCartonCount}
                    </td>
                    <td className="py-3 px-5 text-slate-700 whitespace-nowrap font-medium">
                      {asn.arrivalStatus}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Exception Summary
            </h3>
            <button
              type="button"
              onClick={() => setActiveNav('exceptions')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              View Queue →
            </button>
          </div>
          {exceptions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 flex-1 flex flex-col justify-center">
              <div className="font-semibold text-slate-700">
                No active receiving exceptions
              </div>
              <p className="mt-1">
                All expected EPCs matched inbound portal telemetry for {activeAsn?.asnNumber}.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-64">
              {exceptions.slice(0, 5).map((exc) => (
                <li key={exc.id} className="px-5 py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {exc.epc} · {exc.type}
                    </span>
                    <span className="font-semibold text-amber-700">
                      {exc.status}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-snug">{exc.summary}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <SimulatedNoticeBanner
        title="Simulated Demo Environment"
        description="All RFID portal events, optical break-beam sequences, AI recommendations, and WMS sandbox commits use local demo data. No live hardware or production WMS is connected."
      />
    </div>
  );
};
