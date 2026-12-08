import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, ShieldAlert, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import {
  PhysicalInspectionOutcome,
  RescanOutcome,
} from '../../types/receiving';
import { ConfirmationCheckmark, ModuleOnboardingCard } from '../ui/CommonPrimitives';
import {
  ApiConnectionBanner,
  formatUtcTime,
  VerificationStatusText,
} from '../ui/StatusText';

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

export const OperatorInspectionView: React.FC<{ embedded?: boolean }> = ({
  embedded = false,
}) => {
  const { user } = useAuth();
  const {
    activeAsn,
    analyses,
    exceptions,
    inspections,
    submitInspection,
    selectedInspectionEpc,
    setSelectedInspectionEpc,
    settings,
    setActiveNav,
    connectionStatus,
    isLoading,
    refreshAll,
    visitedModules,
    markModuleVisited,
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
  const [operatorName, setOperatorName] = useState(() => user?.displayName || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedNoticeKey, setSavedNoticeKey] = useState<number>(0);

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
        originalRecommendation:
          matchedException?.ruleGuidance ||
          matchedAnalysis?.recommendedAction ||
          matchedAnalysis?.category,
        physicalResult,
        rescanResult,
        manualBarcode: manualBarcode.trim(),
        correctiveAction: correctiveAction.trim(),
        comments: comments.trim(),
        operatorName: operatorName.trim(),
        decision,
      });
      setComments('');
      setSavedNoticeKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const showOnboarding =
    !embedded && (!visitedModules.includes('inspection') || !activeAsn);

  return (
    <div className="space-y-6">
      {!embedded && (
        <ApiConnectionBanner
          status={connectionStatus}
          operatingMode={settings.operatingMode}
          onOpenSettings={() => setActiveNav('settings')}
          onRetry={() => void refreshAll()}
          isLoading={isLoading}
        />
      )}

      {/* Priority 1: Selected Tag & Reason Summary Banner */}
      <section className="surface-solid rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#5141A8]">
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              <span>Selected Inspection Target</span>
            </span>
            <span className="text-[#EBECEF]">·</span>
            <span className="font-mono font-semibold text-[#252525]">
              {activeAsn?.asnNumber || 'No Active ASN'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold font-mono text-[#252525]">
              {epc || 'Select Tag / EPC'}
            </h2>
            {matchedAnalysis && <VerificationStatusText status={matchedAnalysis.status} />}
          </div>
          <p className="text-xs text-[#777777] leading-relaxed">
            {matchedException
              ? `${matchedException.type}: ${matchedException.ruleGuidance}`
              : matchedAnalysis
              ? `${matchedAnalysis.category} — ${matchedAnalysis.recommendedAction}`
              : 'Choose a flagged EPC below to log a handheld scan or physical carton outcome.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveNav('wms')}
          className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full border border-[#EBECEF] bg-white text-xs font-semibold text-[#FF5A1F] hover:bg-[#FFF0E8] hover:border-[#FFD6C4] cursor-pointer shrink-0 transition-colors"
        >
          Go to WMS Integration →
        </button>
      </section>

      {showOnboarding && (
        <ModuleOnboardingCard
          title="Operator Physical Inspection"
          description="Perform handheld barcode/RFID verification and log binding physical overrides for flagged exceptions."
          isEmptyState={!activeAsn}
          steps={[
            'Confirm the flagged EPC identifier and rule reason above.',
            'Record physical carton condition, handheld rescan, and barcode/SSCC.',
            'Approve or Reject the carton; overrides are logged to Monitoring & Alerts.',
          ]}
          actionLabel={!activeAsn ? 'Open ASN Management' : undefined}
          onAction={!activeAsn ? () => setActiveNav('asn') : undefined}
          onDismiss={
            visitedModules.includes('inspection')
              ? undefined
              : () => markModuleVisited('inspection')
          }
        />
      )}

      {/* Priority 2: Labeled Outcome Controls & Reachable Save Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 surface-solid rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBECEF] pb-3">
            <h3 className="text-base font-bold text-[#252525]">
              Record Physical Outcome
            </h3>
            {savedNoticeKey > 0 && (
              <ConfirmationCheckmark key={savedNoticeKey} label="Inspection Logged" />
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 bg-[#FDECEC] border border-[#F8C4C6] rounded-xl text-xs text-[#B92D32] flex items-center gap-2"
            >
              <ShieldAlert className="w-4 h-4 text-[#E5484D] shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-3.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#252525] mb-1">
                  Target EPC Identifier
                </label>
                {candidateEpcs.length > 0 ? (
                  <select
                    value={epc}
                    onChange={(e) => setEpc(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl bg-white text-[#252525] font-mono focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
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
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl text-[#252525] font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                  />
                )}
              </div>
              <div>
                <label className="block font-semibold text-[#252525] mb-1">
                  Operator Name / ID
                </label>
                <input
                  type="text"
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  placeholder="Operator name"
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#252525] mb-1">
                  Physical Inspection Result
                </label>
                <select
                  value={physicalResult}
                  onChange={(e) =>
                    setPhysicalResult(e.target.value as PhysicalInspectionOutcome)
                  }
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl bg-white text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                >
                  {PHYSICAL_OUTCOMES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#252525] mb-1">
                  Handheld / Portal Rescan Result
                </label>
                <select
                  value={rescanResult}
                  onChange={(e) => setRescanResult(e.target.value as RescanOutcome)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl bg-white text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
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
              <label className="block font-semibold text-[#252525] mb-1">
                Barcode / Manual Carton Identification
              </label>
              <input
                type="text"
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                placeholder="Enter barcode or SSCC"
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl text-[#252525] font-mono focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#252525] mb-1">
                Corrective Action
              </label>
              <input
                type="text"
                value={correctiveAction}
                onChange={(e) => setCorrectiveAction(e.target.value)}
                placeholder="Describe physical audit and corrective action"
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#252525] mb-1">
                Inspection Comments
              </label>
              <textarea
                rows={2}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Optional notes on tag placement, shielding, or supplier discrepancy..."
                className="w-full px-3 py-2 border border-[#EBECEF] rounded-xl text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDecision('Approved')}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#16B86A] text-white font-semibold hover:bg-[#0E834B] cursor-pointer disabled:opacity-60 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Approve Carton / Override</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDecision('Rejected')}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#E5484D] text-white font-semibold hover:bg-[#B92D32] cursor-pointer disabled:opacity-60 transition-colors"
              >
                <XCircle className="w-4 h-4" aria-hidden="true" />
                <span>Reject / Hold Exception</span>
              </button>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 surface-solid rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EBECEF] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#252525]">
              Recorded Operator Inspections ({inspections.length})
            </h3>
          </div>

          {inspections.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#777777]">
              <div className="font-semibold text-[#252525] text-sm">
                No inspections recorded
              </div>
              <p className="mt-1">
                Submit an inspection decision to post it to the live API host.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EBECEF] max-h-[540px] overflow-y-auto">
              {inspections.map((ins) => (
                <div key={ins.id} className="p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#252525]">
                      {ins.asnNumber} · {ins.epc}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-semibold ${
                        ins.decision === 'Approved'
                          ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                          : 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                      }`}
                    >
                      {ins.decision === 'Approved' ? (
                        <CheckCircle2 className="w-3 h-3 text-[#16B86A]" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-3 h-3 text-[#E5484D]" aria-hidden="true" />
                      )}
                      <span>{ins.decision}</span>
                    </span>
                  </div>
                  <div className="text-[#777777]">
                    Physical: <strong className="text-[#252525]">{ins.physicalResult}</strong> · Rescan:{' '}
                    <strong className="text-[#252525]">{ins.rescanResult}</strong>
                  </div>
                  {ins.manualBarcode && (
                    <div className="font-mono text-[#777777]">
                      Manual ID: {ins.manualBarcode}
                    </div>
                  )}
                  <div className="text-[#777777]">Action: {ins.correctiveAction}</div>
                  {ins.comments && (
                    <div className="text-[#777777] italic">"{ins.comments}"</div>
                  )}
                  <div className="text-[11px] text-[#A0A0A0] pt-0.5 font-mono">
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
