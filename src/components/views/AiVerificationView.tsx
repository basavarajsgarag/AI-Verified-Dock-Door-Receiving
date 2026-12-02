import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { EpcVerificationAnalysis } from '../../types/receiving';
import { DockPortalIllustration } from '../PortalSchematic';
import {
  formatShortTime,
  SimulatedNoticeBanner,
  VerificationStatusText,
} from '../ui/StatusText';

export const AiVerificationView: React.FC = () => {
  const {
    activeAsn,
    analyses,
    passage,
    irEvents,
    rfidEvents,
    stackLight,
    overallSummary,
    setActiveNav,
    setSelectedInspectionEpc,
    simulateTargetedRescan,
  } = useReceiving();

  const [selectedEpc, setSelectedEpc] = useState<string | null>(null);

  const focusedAnalysis: EpcVerificationAnalysis | undefined =
    analyses.find((a) => a.epc === selectedEpc) || analyses[0];

  const expectedCount = activeAsn?.expectedCartonCount || 0;
  const receivedCount = analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Received'
  ).length;
  const notObservedCount = analyses.filter(
    (a) => a.status === 'Not Observed' || a.status === 'Verify Required'
  ).length;
  const progressPct =
    expectedCount > 0 ? Math.round((receivedCount / expectedCount) * 100) : 0;

  const step1Done = rfidEvents.length > 0;
  const step2Done = analyses.length > 0;
  const step3Done = stackLight === 'Green';

  return (
    <div className="space-y-6">
      <SimulatedNoticeBanner
        title="Simulated Rules-Based AI Verification Engine"
        description="Recommendations are computed deterministically from simulated antenna diversity, RSSI thresholds, IR optical passage timing, and persistence windows. An absent RFID read never proves physical absence."
      />

      {/* Receiving Portal Hero Card (Reference Middle-Left Composition) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          {/* 3-Step Receiving Progress Tracker */}
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            {[
              { label: 'Scan Cartons', done: step1Done },
              { label: 'Verify Tags', done: step2Done },
              { label: 'Complete', done: step3Done },
            ].map((step, idx) => (
              <React.Fragment key={step.label}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      step.done
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}
                  >
                    {step.done ? '✓' : idx + 1}
                  </div>
                  <span
                    className={`text-xs font-semibold truncate ${
                      step.done ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                {idx < 2 && (
                  <div className="flex-1 h-px bg-slate-200 mx-2 hidden sm:block" />
                )}
              </React.Fragment>
            ))}
          </div>

          <div className="mt-4 bg-slate-50/70 rounded-lg border border-slate-100 p-3">
            <DockPortalIllustration
              passage={passage}
              irEvents={irEvents}
              recentReads={rfidEvents}
            />
          </div>
        </div>

        {/* Right ASN Progress Card (Reference Middle-Left Right Panel) */}
        <div className="xl:col-span-4 bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-mono text-slate-900">
                {activeAsn?.asnNumber || 'No ASN'}
              </h2>
              <span className="text-xs font-semibold text-slate-500">
                Stack: {stackLight}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-500 font-medium">Progress</span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  {receivedCount} / {expectedCount}
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2 text-xs">
              <div className="flex items-center gap-2 text-slate-800 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{receivedCount} Expected Tags Verified</span>
              </div>
              <div className="flex items-center gap-2 text-slate-800 font-medium">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{notObservedCount} Require Verification</span>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
              {overallSummary}
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setActiveNav('wms')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
            >
              <span>Open WMS Sandbox Preview</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('exceptions')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
            >
              <span>Review Exceptions Queue</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Split: Per-EPC Table + Explainable Rule Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                ASN vs. Observed Telemetry Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Click any EPC row to inspect signal metrics and explainable rule rationale
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {analyses.length} EPC(s)
            </span>
          </div>

          {analyses.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Select an ASN or run a simulation scenario to view AI verification analysis.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4 font-semibold">EPC</th>
                    <th className="py-3 px-3 font-semibold">ASN</th>
                    <th className="py-3 px-3 font-semibold text-right">Reads</th>
                    <th className="py-3 px-3 font-semibold">Antennas</th>
                    <th className="py-3 px-3 font-semibold text-right">Avg RSSI</th>
                    <th className="py-3 px-3 font-semibold text-right">Confidence</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analyses.map((row) => {
                    const isFocused = focusedAnalysis?.epc === row.epc;
                    return (
                      <tr
                        key={row.epc}
                        onClick={() => setSelectedEpc(row.epc)}
                        className={`cursor-pointer hover:bg-slate-50/80 ${
                          isFocused ? 'bg-blue-50/50' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {row.epc}
                        </td>
                        <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                          {row.expectedInAsn ? 'Expected' : 'Unlisted'}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-800">
                          {row.readCount}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {row.uniqueAntennas.length > 0
                            ? row.uniqueAntennas.map((a) => `A${a}`).join(', ')
                            : 'None'}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-700 whitespace-nowrap">
                          {row.avgRssiDbm !== null ? `${row.avgRssiDbm} dBm` : '—'}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-800">
                          {row.confidenceScore}%
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <VerificationStatusText status={row.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Explainable AI Reasoning Panel */}
        <div className="xl:col-span-5 bg-white border border-slate-200/80 rounded-xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
          {focusedAnalysis ? (
            <>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    {focusedAnalysis.modelLabel}
                  </div>
                  <h3 className="text-base font-bold font-mono text-slate-900 mt-0.5">
                    {focusedAnalysis.epc} · {focusedAnalysis.category}
                  </h3>
                </div>
                <VerificationStatusText status={focusedAnalysis.status} />
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs bg-slate-50/80 border border-slate-200/80 rounded-lg p-3">
                <div>
                  <div className="text-slate-500">Transit Prob.</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {focusedAnalysis.passageProbability}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">IR Window Match</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {focusedAnalysis.withinPassageWindow ? 'Aligned' : 'Outside / None'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">First Seen</div>
                  <div className="font-mono tabular-nums text-slate-800 mt-0.5 truncate">
                    {focusedAnalysis.firstSeen
                      ? formatShortTime(focusedAnalysis.firstSeen)
                      : 'No reads'}
                  </div>
                </div>
              </div>

              {focusedAnalysis.status === 'Not Observed' && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2.5 text-xs text-amber-950">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      Uncertainty Guardrail: Unread ≠ Physically Missing
                    </div>
                    <p className="mt-0.5 text-amber-900">
                      {focusedAnalysis.uncertaintyNote}
                    </p>
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">
                  Explainable Rule Evidence
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                  {focusedAnalysis.explanationFactors.map((factor, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {factor}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg p-3 text-xs space-y-1">
                <div className="font-semibold text-slate-900">
                  Simulated AI Recommendation
                </div>
                <p className="text-slate-700 leading-relaxed">
                  {focusedAnalysis.recommendedAction}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                {focusedAnalysis.status === 'Not Observed' && (
                  <button
                    type="button"
                    onClick={() => simulateTargetedRescan(focusedAnalysis.epc)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>Simulate Handheld Rescan</span>
                  </button>
                )}

                {focusedAnalysis.status !== 'Received' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedInspectionEpc(focusedAnalysis.epc);
                      setActiveNav('inspection');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Send to Operator Inspection</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500 py-8 text-center">
              Select an EPC from the table to view AI reasoning.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
