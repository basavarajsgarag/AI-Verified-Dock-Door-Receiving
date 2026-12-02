import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import {
  PhysicalInspectionOutcome,
  RescanOutcome,
} from '../../types/receiving';
import { ApiConnectionBanner, formatUtcTime } from '../ui/StatusText';

const PHYSICAL_OUTCOMES: PhysicalInspectionOutcome[] = [
  'Confirmed Present',
  'Confirmed Missing / Short Ship',
  'Confirmed Extra / Unlisted',
  'Damaged / Relabelled',
  'False Read / Adjacent Rack',
];

const RESCAN_OUTCOMES: RescanOutcome[] = [
  'Handheld Scan Matched',
  'Handheld Scan Unreadable',
  'Not Rescanned',
];

export const OperatorInspectionView: React.FC = () => {
  const {
    activeAsn,
    analyses,
    exceptions,
    inspections,
    submitInspection,
    selectedInspectionEpc,
    setSelectedInspectionEpc,
    setActiveNav,
    connectionStatus,
    isLoading,
    refreshAll,
  } = useReceiving();

  const candidateEpcs = Array.from(
    new Set([
      ...analyses.map((a) => a.epc),
      ...(activeAsn?.expectedEpcs || []),
    ])
  );

  const [epc, setEpc] = useState(
    selectedInspectionEpc ||
      exceptions.find((e) => !e.resolved)?.epc ||
      candidateEpcs[0] ||
      ''
  );
  const [physicalResult, setPhysicalResult] =
    useState<PhysicalInspectionOutcome>('Confirmed Present');
  const [rescanResult, setRescanResult] =
    useState<RescanOutcome>('Handheld Scan Matched');
  const [manualBarcode, setManualBarcode] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [comments, setComments] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (selectedInspectionEpc) {
      setEpc(selectedInspectionEpc);
      setSelectedInspectionEpc(null);
    } else if (!epc && candidateEpcs.length > 0) {
      setEpc(candidateEpcs[0]);
    }
  }, [selectedInspectionEpc, setSelectedInspectionEpc, candidateEpcs, epc]);

  const matchedAnalysis = analyses.find((a) => a.epc === epc);
  const matchedException = exceptions.find((e) => e.epc === epc);

  const handleDecision = async (decision: 'Approved' | 'Rejected') => {
    if (!activeAsn) {
      setFormError('No active ASN selected from the live API host.');
      return;
    }
    if (!epc.trim() || !operatorName.trim() || !correctiveAction.trim()) {
      setFormError('EPC, Operator Name, and Corrective Action are required.');
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await submitInspection({
        asnNumber: activeAsn.asnNumber,
        epc: epc.trim().toUpperCase(),
        exceptionType: matchedException?.type || matchedAnalysis?.category || 'Manual Audit',
        physicalResult,
        rescanResult,
        manualBarcode: manualBarcode.trim(),
        correctiveAction: correctiveAction.trim(),
        comments: comments.trim(),
        operatorName: operatorName.trim(),
        decision,
      });
      setComments('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <ApiConnectionBanner
        status={connectionStatus}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Record Physical Inspection
              </h2>
              <p className="text-xs text-slate-500">
                Target ASN:{' '}
                <span className="font-mono font-semibold">
                  {activeAsn?.asnNumber || 'None'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('wms')}
              className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
            >
              Go to WMS Integration
            </button>
          </div>

          {formError && (
            <div className="px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {formError}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Target EPC Identifier
                </label>
                {candidateEpcs.length > 0 ? (
                  <select
                    value={epc}
                    onChange={(e) => setEpc(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {candidateEpcs.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={epc}
                    onChange={(e) => setEpc(e.target.value)}
                    placeholder="EPC001"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                )}
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Operator Name / ID
                </label>
                <input
                  type="text"
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  placeholder="Operator name"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {matchedAnalysis && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-700">
                <div className="font-semibold text-slate-900">
                  Verification Assessment: {matchedAnalysis.category} ({matchedAnalysis.status})
                </div>
                <div className="mt-0.5">{matchedAnalysis.recommendedAction}</div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Physical Inspection Result
                </label>
                <select
                  value={physicalResult}
                  onChange={(e) =>
                    setPhysicalResult(e.target.value as PhysicalInspectionOutcome)
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {PHYSICAL_OUTCOMES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Handheld / Portal Rescan Result
                </label>
                <select
                  value={rescanResult}
                  onChange={(e) => setRescanResult(e.target.value as RescanOutcome)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {RESCAN_OUTCOMES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Barcode / Manual Carton Identification
              </label>
              <input
                type="text"
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                placeholder="Enter barcode or SSCC"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Corrective Action
              </label>
              <input
                type="text"
                value={correctiveAction}
                onChange={(e) => setCorrectiveAction(e.target.value)}
                placeholder="Describe physical audit and corrective action"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Inspection Comments
              </label>
              <textarea
                rows={2}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Optional notes on tag placement, shielding, or supplier discrepancy..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDecision('Approved')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Approve Carton / Override</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDecision('Rejected')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-60"
              >
                <XCircle className="w-4 h-4" />
                <span>Reject / Hold Exception</span>
              </button>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Recorded Operator Inspections ({inspections.length})
            </h3>
          </div>

          {inspections.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              <div className="font-semibold text-slate-800 text-sm">
                No inspections recorded
              </div>
              <p className="mt-1">
                Submit an inspection decision to post it to the live API host.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {inspections.map((ins) => (
                <div key={ins.id} className="p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">
                      {ins.asnNumber} · {ins.epc}
                    </span>
                    <span
                      className={`font-semibold ${
                        ins.decision === 'Approved'
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {ins.decision}
                    </span>
                  </div>
                  <div className="text-slate-700">
                    Physical: <strong>{ins.physicalResult}</strong> · Rescan:{' '}
                    <strong>{ins.rescanResult}</strong>
                  </div>
                  {ins.manualBarcode && (
                    <div className="font-mono text-slate-600">
                      Manual ID: {ins.manualBarcode}
                    </div>
                  )}
                  <div className="text-slate-600">Action: {ins.correctiveAction}</div>
                  {ins.comments && (
                    <div className="text-slate-500 italic">"{ins.comments}"</div>
                  )}
                  <div className="text-[11px] text-slate-400 pt-0.5">
                    {ins.operatorName} · {formatUtcTime(ins.inspectedAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
