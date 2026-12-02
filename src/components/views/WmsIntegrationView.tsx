import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckSquare, Database, ShieldCheck } from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { WmsReceiptLine } from '../../types/receiving';
import { ApiConnectionBanner, formatUtcTime } from '../ui/StatusText';

export const WmsIntegrationView: React.FC = () => {
  const {
    activeAsn,
    analyses,
    exceptions,
    inspections,
    passage,
    wmsReceipts,
    auditLogs,
    commitWmsReceipt,
    setActiveNav,
    connectionStatus,
    isLoading,
    refreshAll,
  } = useReceiving();

  const [operatorApprovalChecked, setOperatorApprovalChecked] = useState(false);
  const [approvedBy, setApprovedBy] = useState('');
  const [receiptNotes, setReceiptNotes] = useState('');
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);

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

  const canCommit =
    connectionStatus.state === 'connected' &&
    Boolean(activeAsn) &&
    previewLines.length > 0 &&
    unresolvedBlocking.length === 0 &&
    !isReverseBlocked &&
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
    } finally {
      setCommitting(false);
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                WMS Receiving Preview ({activeAsn?.asnNumber || 'No Active ASN'})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeAsn
                  ? `${activeAsn.supplier} · Ref: ${activeAsn.shipmentReference}`
                  : 'Select an ASN from the live API host to preview receipt lines.'}
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-blue-700 whitespace-nowrap">
              LIVE WMS API
            </span>
          </div>

          {(isReverseBlocked || unresolvedBlocking.length > 0) && (
            <div className="m-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">
                  WMS Commit Blocked Pending Verification
                </div>
                {isReverseBlocked && (
                  <p>
                    Reverse pallet passage detected (IR-2 before IR-1). Confirm pallet direction in Sensor Monitoring before committing receipt.
                  </p>
                )}
                {unresolvedBlocking.length > 0 && (
                  <p>
                    {unresolvedBlocking.length} unresolved exception(s) remain (
                    {unresolvedBlocking.map((u) => u.epc).join(', ')}). Resolve in Receiving Exceptions or Operator Inspection first.
                  </p>
                )}
                <div className="pt-1 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveNav('exceptions')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Open Exceptions
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('inspection')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Open Operator Inspection
                  </button>
                </div>
              </div>
            </div>
          )}

          {previewLines.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {activeAsn
                ? `No verified cartons ready for WMS commit on ${activeAsn.asnNumber}.`
                : 'Connect your live API host to preview verified receiving lines.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">EPC</th>
                    <th className="py-2.5 px-4 font-semibold">SKU & Description</th>
                    <th className="py-2.5 px-4 font-semibold">Verification Source</th>
                    <th className="py-2.5 px-4 font-semibold">Disposition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewLines.map((line) => (
                    <tr key={line.epc} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {line.epc}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono text-slate-800">{line.sku}</div>
                        <div className="text-[11px] text-slate-500">
                          {line.description}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                        {line.verificationSource}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-emerald-700 whitespace-nowrap">
                        {line.finalStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <form
            onSubmit={(e) => void handleCommit(e)}
            className="p-5 bg-slate-50 border-t border-slate-200 space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Approving Operator
                </label>
                <input
                  type="text"
                  value={approvedBy}
                  onChange={(e) => setApprovedBy(e.target.value)}
                  placeholder="Enter operator name"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Receipt Notes
                </label>
                <input
                  type="text"
                  value={receiptNotes}
                  onChange={(e) => setReceiptNotes(e.target.value)}
                  placeholder="Optional dock-door sign-off notes"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-slate-800 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={operatorApprovalChecked}
                onChange={(e) => setOperatorApprovalChecked(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>
                I confirm physical dock-door verification is complete and approve committing this receipt to the live WMS API.
              </span>
            </label>

            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                disabled={!canCommit}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-xs transition-colors ${
                  canCommit
                    ? 'bg-blue-600 text-white hover:bg-blue-700 cursor-pointer'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                <CheckSquare className="w-4 h-4" />
                <span>{committing ? 'Committing...' : 'Commit Receipt to WMS'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Receipt History */}
        <section className="xl:col-span-5 bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">
                Receipt History ({wmsReceipts.length})
              </h3>
            </div>
          </div>

          {wmsReceipts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No committed receipts returned from live API host.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
              {wmsReceipts.map((rcpt) => {
                const isExpanded = expandedReceiptId === rcpt.id;
                return (
                  <div key={rcpt.id} className="p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900">
                          {rcpt.receiptNumber}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="font-mono text-blue-700 font-semibold">
                          {rcpt.asnNumber}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedReceiptId(isExpanded ? null : rcpt.id)
                        }
                        className="text-blue-700 hover:underline font-medium cursor-pointer"
                      >
                        {isExpanded ? 'Hide Payload' : 'Inspect Lines'}
                      </button>
                    </div>
                    <div className="text-slate-600">
                      {rcpt.lines.length} carton(s) · Approved by {rcpt.approvedBy}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {formatUtcTime(rcpt.committedAt)}
                    </div>
                    {isExpanded && (
                      <pre className="mt-2 p-2.5 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-x-auto">
                        {JSON.stringify(rcpt.lines, null, 2)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Audit Log */}
      <section className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-slate-500" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">
            Receiving & WMS Audit Log ({auditLogs.length})
          </h3>
        </div>
        {auditLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No audit log entries returned from live API host.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp (UTC)</th>
                  <th className="py-2.5 px-4 font-semibold">Category</th>
                  <th className="py-2.5 px-4 font-semibold">Actor</th>
                  <th className="py-2.5 px-4 font-semibold">Action</th>
                  <th className="py-2.5 px-4 font-semibold">Target</th>
                  <th className="py-2.5 px-4 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatUtcTime(log.timestamp)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-700 whitespace-nowrap">
                      {log.category}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 whitespace-nowrap">
                      {log.actor}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {log.target}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{log.details}</td>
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
