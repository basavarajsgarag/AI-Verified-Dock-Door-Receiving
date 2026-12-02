import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Layers,
  PlusCircle,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { DockPortalIllustration } from '../PortalSchematic';
import { ApiConnectionBanner, formatShortTime } from '../ui/StatusText';

export const OverviewView: React.FC = () => {
  const {
    asns,
    activeAsn,
    analyses,
    exceptions,
    wmsReceipts,
    irEvents,
    rfidEvents,
    passage,
    stackLight,
    overallSummary,
    setActiveNav,
    setActiveAsnNumber,
    settings,
    toggleAutoPoll,
    connectionStatus,
    isLoading,
    refreshAll,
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
    connectionStatus.state === 'connecting'
      ? {
          card: 'bg-blue-50/60 border-blue-200',
          iconBg: 'bg-blue-600 text-white',
          title: 'Connecting to Live Gateway',
          Icon: Radio,
        }
      : connectionStatus.state !== 'connected'
      ? {
          card: 'bg-slate-50 border-slate-200',
          iconBg: 'bg-slate-400 text-white',
          title:
            connectionStatus.state === 'error'
              ? 'API Host Unreachable'
              : 'Awaiting Live API Host',
          Icon: AlertTriangle,
        }
      : stackLight === 'Green'
      ? {
          card: 'bg-[#F0FDF6] border-[#B6F0D0]',
          iconBg: 'bg-[#00A86B] text-white',
          title: activeAsn
            ? 'Portal Ready · Inbound Verified'
            : 'Portal Ready · Inbound Stream Active',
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
      <ApiConnectionBanner
        status={connectionStatus}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200/80 bg-gradient-to-r from-[#EEF4FF] via-[#F7FAFF] to-[#DFECFF] p-6 sm:p-7 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              AI-Verified Dock-Door Receiving
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-xl">
              Smarter Receiving. Greater Accuracy. Live ASN reconciliation powered by UHF RFID portal telemetry, IR direction gates, and explainable verification rules.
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
                onClick={toggleAutoPoll}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  settings.autoPoll
                    ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{settings.autoPoll ? 'Pause Live Polling' : 'Resume Live Polling'}</span>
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

      {/* 5-Card KPI Strip */}
      <section aria-label="Receiving Key Metrics">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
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
      </section>

      {/* Recent Activity + Portal Status Summary */}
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
              {connectionStatus.state === 'connected'
                ? 'No RFID read events received from the live API host yet.'
                : 'Connect a live API host in Settings to stream RFID portal reads.'}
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
                      Detected on ANT-{ev.antenna} ({ev.rssiDbm} dBm · {ev.readCount} reads)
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
          className={`lg:col-span-4 border rounded-xl px-6 py-8 flex flex-col items-center justify-center text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${stackStyles.card}`}
        >
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${stackStyles.iconBg}`}
          >
            <StackIcon className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="text-[15px] font-bold text-slate-900 tracking-tight">
            {stackStyles.title}
          </h3>
          <p className="text-[13px] text-slate-600 mt-1.5 leading-relaxed max-w-[290px]">
            {connectionStatus.state === 'connected'
              ? overallSummary
              : connectionStatus.message}
          </p>
          <div className="mt-4 text-xs font-mono text-slate-500">
            Live Gateway · IR Gate: {passage.direction}
          </div>
        </section>
      </div>

      {/* Recent Shipments + Exception Summary */}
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
          {asns.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <div className="font-semibold text-slate-700">
                No ASN manifests created yet
              </div>
              <p>
                {rfidEvents.length > 0
                  ? `${rfidEvents.length} live UHF RFID tag read(s) received from gateway. Create an ASN with expected EPCs to verify inbound cartons.`
                  : 'Create an ASN manifest in ASN Management to begin verifying live UHF RFID reads.'}
              </p>
              <button
                type="button"
                onClick={() => setActiveNav('asn')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer"
              >
                Create ASN →
              </button>
            </div>
          ) : (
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
          )}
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
                {activeAsn
                  ? `All expected EPCs matched portal telemetry for ${activeAsn.asnNumber}.`
                  : 'Exceptions will appear once live ASN and telemetry data arrive.'}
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
    </div>
  );
};
