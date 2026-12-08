import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Database,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import { WmsReceiptLine } from '../../types/receiving';
import { ConfirmationCheckmark, ModuleOnboardingCard } from '../ui/CommonPrimitives';
import { ApiConnectionBanner, formatUtcTime } from '../ui/StatusText';

export const WmsIntegrationView: React.FC<{ embedded?: boolean }> = ({
  embedded = false,
}) => {
  const { user, canPerform } = useAuth();
  const {
    activeAsn,
    analyses,
    exceptions,
    inspections,
    passage,
    wmsReceipts,
    auditLogs,
    commitWmsReceipt,
    settings,
    setActiveNav,
    connectionStatus,
    isLoading,
    refreshAll,
    visitedModules,
    markModuleVisited,
  } = useReceiving();

  const [operatorApprovalChecked, setOperatorApprovalChecked] = useState(false);
  const [approvedBy, setApprovedBy] = useState(() => user?.displayName || '');
  const [receiptNotes, setReceiptNotes] = useState('');
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [commitSuccessKey, setCommitSuccessKey] = useState(0);

  const canCommitRole = canPerform('commit_wms');
  const unresolvedBlocking = exceptions.filter(
    (e) => !e.resolved && e.status !== 'Received'
  );
  const isReverseBlocked = passage.direction === 'Outbound / Reverse';

  const previewLines: WmsReceiptLine[] = useMemo(() => {
    if (!activeAsn) return [];
    const lines: WmsReceiptLine[] = [];

    for (const analysis of analyses) {
      const carton = activeAsn.cartonDetails.find((c) => c.epc === analysis.epc);
      const inspection = inspections.find(
        (i) => i.asnNumber === activeAsn.asnNumber && i.epc === analysis.epc
      );

      if (analysis.status === 'Received') {
        lines.push({
          epc: analysis.epc,
          sku: carton?.sku || 'SKU-UNKNOWN',
          description: carton?.description || 'Verified Carton',
          verificationSource: 'RFID + IR Confirmed',
          finalStatus: 'Accepted',
          avgRssiDbm: analysis.avgRssiDbm,
        });
      } else if (inspection?.decision === 'Approved') {
        lines.push({
          epc: analysis.epc,
          sku: carton?.sku || 'SKU-OVERAGE',
          description: carton?.description || 'Operator Inspected Carton',
          verificationSource: inspection.manualBarcode
            ? 'Manual Barcode Verified'
            : 'Operator Approved Override',
          finalStatus:
            analysis.status === 'Extra' ? 'Quarantined Extra' : 'Accepted',
          avgRssiDbm: analysis.avgRssiDbm,
        });
      }
    }
    return lines;
  }, [activeAsn, analyses, inspections]);

  const isEligible =
    Boolean(activeAsn) &&
    previewLines.length > 0 &&
    unresolvedBlocking.length === 0 &&
    !isReverseBlocked;

  const canCommit =
    canCommitRole &&
    isEligible &&
    operatorApprovalChecked &&
    approvedBy.trim().length > 0 &&
    !committing;

  const handleCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCommit || !activeAsn) return;
    setCommitting(true);
    try {
      await commitWmsReceipt({
        asnNumber: activeAsn.asnNumber,
        approvedBy: approvedBy.trim(),
        notes: receiptNotes.trim(),
        lines: previewLines,
      });
      setOperatorApprovalChecked(false);
      setCommitSuccessKey((k) => k + 1);
    } finally {
      setCommitting(false);
    }
  };

  const showOnboarding =
    !embedded && (!visitedModules.includes('wms') || !activeAsn);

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

      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#252525]">
              WMS Receipt Integration
            </h2>
            <p className="text-xs text-[#777777] mt-0.5">
              Verify receipt eligibility, preview cleared line items, and sign off inbound WMS commits.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('verification')}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#EBECEF] bg-white text-xs font-medium text-[#252525] hover:bg-[#F7F7F9] cursor-pointer whitespace-nowrap"
            >
              ← RFID Verification
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('sensors')}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#EBECEF] bg-white text-xs font-medium text-[#252525] hover:bg-[#F7F7F9] cursor-pointer whitespace-nowrap"
            >
              3D Sensor Monitoring
            </button>
          </div>
        </div>
      )}

      {/* Priority 1: Actual Readiness & Blockers Banner */}
      <section
        aria-label="WMS Commit Readiness"
        className={`rounded-2xl border p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${
          !activeAsn
            ? 'surface-solid'
            : isEligible
            ? 'bg-[#EAF9F1] border-[#BCEAD3]'
            : 'bg-[#FDECEC] border-[#F8C4C6]'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              !activeAsn
                ? 'bg-[#F7F7F9] text-[#777777]'
                : isEligible
                ? 'bg-[#16B86A] text-white'
                : 'bg-[#E5484D] text-white'
            }`}
          >
            {isEligible ? (
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#252525]">
                {!activeAsn
                  ? 'Select an ASN to Evaluate WMS Readiness'
                  : isEligible
                  ? `Ready for WMS Receipt Commit · ${activeAsn.asnNumber}`
                  : `WMS Commit Blocked · ${activeAsn.asnNumber}`}
              </h2>
              {commitSuccessKey > 0 && (
                <ConfirmationCheckmark key={commitSuccessKey} label="Receipt Committed" />
              )}
            </div>
            {isReverseBlocked && (
              <p className="text-[#B92D32]">
                Reverse pallet passage detected (IR-2 before IR-1). Confirm pallet direction in Sensor Monitoring before committing receipt.
              </p>
            )}
            {unresolvedBlocking.length > 0 && (
              <p className="text-[#B92D32]">
                {unresolvedBlocking.length} unresolved exception(s) remain (
                {unresolvedBlocking.map((u) => u.epc).join(', ')}). Resolve in Receiving Exceptions or Operator Inspection first.
              </p>
            )}
            {activeAsn && isEligible && (
              <p className="text-[#0E834B]">
                {previewLines.length} verified line item(s) cleared with zero blocking exceptions or reverse-passage holds.
              </p>
            )}
          </div>
        </div>

        {(isReverseBlocked || unresolvedBlocking.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('exceptions')}
              className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full border border-[#F8C4C6] bg-white text-xs font-semibold text-[#B92D32] hover:bg-[#FDECEC]/60 cursor-pointer transition-colors"
            >
              Open Exceptions
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('inspection')}
              className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full bg-[#FF5A1F] text-white text-xs font-semibold hover:bg-[#E54B12] cursor-pointer transition-colors"
            >
              Open Operator Inspection
            </button>
          </div>
        )}
      </section>

      {showOnboarding && (
        <ModuleOnboardingCard
          title="WMS Receipt Integration"
          description="Commit rule-verified inbound cartons and resolved operator overrides to the Warehouse Management System."
          isEmptyState={!activeAsn}
          steps={[
            'Review actual readiness and clear any open exceptions or reverse-passage blockers above.',
            'Inspect each eligible EPC / SKU receipt line below.',
            'Sign off with your operator identity to commit the receipt.',
          ]}
          actionLabel={!activeAsn ? 'Open ASN Management' : undefined}
          onAction={!activeAsn ? () => setActiveNav('asn') : undefined}
          onDismiss={
            visitedModules.includes('wms') ? undefined : () => markModuleVisited('wms')
          }
        />
      )}

      {/* Priority 2: Receipt Preview & Operator Sign-Off Form */}
      <section className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EBECEF] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#252525]">
              WMS Receipt Preview ({activeAsn?.asnNumber || 'No Active ASN'})
            </h3>
            <p className="text-xs text-[#777777] mt-0.5">
              {activeAsn
                ? `${activeAsn.supplier} · Ref: ${activeAsn.shipmentReference}`
                : 'Select an ASN from the live API host to preview receipt lines.'}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full border border-[#DCD6FF] bg-[#F0EDFF] text-xs font-mono font-semibold text-[#5141A8] whitespace-nowrap">
            {previewLines.length} Line Item(s)
          </span>
        </div>

        {previewLines.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#777777]">
            {activeAsn
              ? `No verified cartons ready for WMS commit on ${activeAsn.asnNumber}.`
              : 'Connect your live API host to preview verified receiving lines.'}
          </div>
        ) : (
          <>
            {/* Mobile Line Cards */}
            <div className="md:hidden divide-y divide-[#EBECEF]">
              {previewLines.map((line) => (
                <div key={line.epc} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#252525]">{line.epc}</span>
                    <span className="font-semibold text-[#0E834B]">{line.finalStatus}</span>
                  </div>
                  <div className="font-mono text-[#777777]">
                    {line.sku} · {line.description}
                  </div>
                  <div className="text-[#777777]">{line.verificationSource}</div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F7F9] text-[#777777] border-b border-[#EBECEF]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">EPC</th>
                    <th className="py-2.5 px-4 font-semibold">SKU &amp; Description</th>
                    <th className="py-2.5 px-4 font-semibold">Verification Source</th>
                    <th className="py-2.5 px-4 font-semibold">Disposition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBECEF]">
                  {previewLines.map((line) => (
                    <tr key={line.epc} className="hover:bg-[#F7F7F9]/70">
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#252525] whitespace-nowrap">
                        {line.epc}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono text-[#252525]">{line.sku}</div>
                        <div className="text-[11px] text-[#777777]">
                          {line.description}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-[#777777] whitespace-nowrap">
                        {line.verificationSource}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#0E834B] whitespace-nowrap">
                        {line.finalStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <form
          onSubmit={(e) => void handleCommit(e)}
          className="p-5 bg-[#F7F7F9] border-t border-[#EBECEF] space-y-3.5 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#252525] mb-1">
                Approving Operator
              </label>
              <input
                type="text"
                value={approvedBy}
                onChange={(e) => setApprovedBy(e.target.value)}
                placeholder="Enter operator name"
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl bg-white text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-[#252525] mb-1">
                Receipt Notes
              </label>
              <input
                type="text"
                value={receiptNotes}
                onChange={(e) => setReceiptNotes(e.target.value)}
                placeholder="Optional dock-door sign-off notes"
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-[#EBECEF] rounded-xl bg-white text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-[#252525] cursor-pointer pt-1 min-h-[40px]">
            <input
              type="checkbox"
              checked={operatorApprovalChecked}
              onChange={(e) => setOperatorApprovalChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-[#EBECEF] text-[#FF5A1F] focus:ring-[#5141A8]"
            />
            <span>
              I confirm physical dock-door verification is complete and approve committing this receipt to the live WMS API.
            </span>
          </label>

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              disabled={!canCommit}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full font-semibold text-xs transition-colors ${
                canCommit
                  ? 'bg-[#FF5A1F] text-white hover:bg-[#E54B12] cursor-pointer'
                  : 'bg-[#EBECEF] text-[#777777] cursor-not-allowed'
              }`}
            >
              <CheckSquare className="w-4 h-4" aria-hidden="true" />
              <span>{committing ? 'Committing...' : 'Commit Receipt to WMS'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Priority 3 (Last): Committed Receipt History & Audit Log */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-5 surface-solid rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EBECEF] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#FF5A1F]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#252525]">
              Committed Receipt History ({wmsReceipts.length})
            </h3>
          </div>

          {wmsReceipts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#777777]">
              No committed receipts returned from live API host.
            </div>
          ) : (
            <div className="divide-y divide-[#EBECEF] max-h-[420px] overflow-y-auto">
              {wmsReceipts.map((rcpt) => {
                const isExpanded = expandedReceiptId === rcpt.id;
                return (
                  <div key={rcpt.id} className="p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-[#252525]">
                          {rcpt.receiptNumber}
                        </span>
                        <span className="text-[#EBECEF] mx-1.5">·</span>
                        <span className="font-mono text-[#5141A8] font-semibold">
                          {rcpt.asnNumber}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedReceiptId(isExpanded ? null : rcpt.id)
                        }
                        className="min-h-[36px] px-2 text-[#FF5A1F] hover:underline font-semibold cursor-pointer"
                      >
                        {isExpanded ? 'Hide Payload' : 'Inspect Lines'}
                      </button>
                    </div>
                    <div className="text-[#777777]">
                      {rcpt.lines.length} carton(s) · Approved by {rcpt.approvedBy}
                    </div>
                    <div className="text-[11px] text-[#A0A0A0] font-mono">
                      {formatUtcTime(rcpt.committedAt)}
                    </div>
                    {isExpanded && (
                      <pre className="mt-2 p-2.5 bg-[#252525] text-white rounded-xl text-[11px] font-mono overflow-x-auto">
                        {JSON.stringify(rcpt.lines, null, 2)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="xl:col-span-7 surface-solid rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EBECEF] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#5141A8]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#252525]">
              Receiving &amp; WMS Audit Log ({auditLogs.length})
            </h3>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#777777]">
              No audit log entries returned from live API host.
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#EBECEF]">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-4 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#252525]">{log.action}</span>
                      <span className="font-mono text-[#5141A8]">{log.target}</span>
                    </div>
                    <p className="text-[#777777]">{log.details}</p>
                    <div className="font-mono text-[11px] text-[#A0A0A0]">
                      {log.actor} · {formatUtcTime(log.timestamp)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F7F9] text-[#777777] border-b border-[#EBECEF] sticky top-0">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Timestamp (UTC)</th>
                      <th className="py-2.5 px-4 font-semibold">Category</th>
                      <th className="py-2.5 px-4 font-semibold">Actor</th>
                      <th className="py-2.5 px-4 font-semibold">Action</th>
                      <th className="py-2.5 px-4 font-semibold">Target</th>
                      <th className="py-2.5 px-4 font-semibold">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBECEF]">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#F7F7F9]/70">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-[#777777] whitespace-nowrap">
                          {formatUtcTime(log.timestamp)}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-[#252525] whitespace-nowrap">
                          {log.category}
                        </td>
                        <td className="py-2.5 px-4 text-[#252525] whitespace-nowrap">
                          {log.actor}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-[#252525] whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#777777] whitespace-nowrap">
                          {log.target}
                        </td>
                        <td className="py-2.5 px-4 text-[#777777]">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
