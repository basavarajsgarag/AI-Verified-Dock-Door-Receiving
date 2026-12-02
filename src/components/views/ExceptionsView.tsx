import React, { useMemo, useState } from 'react';
import { ClipboardCheck, EyeOff, Radio } from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { VerificationStatus } from '../../types/receiving';
import {
  formatShortTime,
  SimulatedNoticeBanner,
  VerificationStatusText,
} from '../ui/StatusText';

export const ExceptionsView: React.FC = () => {
  const {
    exceptions,
    activeAsn,
    setActiveNav,
    setSelectedInspectionEpc,
    dismissStrayException,
    simulateTargetedRescan,
  } = useReceiving();

  const [statusFilter, setStatusFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [showResolved, setShowResolved] = useState(true);

  const filtered = useMemo(() => {
    return exceptions.filter((e) => {
      if (!showResolved && e.resolved) return false;
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      return true;
    });
  }, [exceptions, showResolved, statusFilter]);

  const counts = useMemo(() => {
    return {
      all: exceptions.length,
      notObserved: exceptions.filter((e) => e.status === 'Not Observed').length,
      extra: exceptions.filter((e) => e.status === 'Extra').length,
      verifyRequired: exceptions.filter((e) => e.status === 'Verify Required').length,
      received: exceptions.filter((e) => e.status === 'Received').length,
    };
  }, [exceptions]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Receiving Exceptions</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Expected-unread, unexpected extra, weak/intermittent, duplicate burst, stray, and reverse-passage holds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveNav('inspection')}
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer self-start sm:self-auto"
        >
          Open Operator Inspection →
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'ALL', label: `All (${counts.all})` },
              { id: 'Not Observed', label: `Not Observed (${counts.notObserved})` },
              { id: 'Extra', label: `Extra (${counts.extra})` },
              { id: 'Verify Required', label: `Verify Required (${counts.verifyRequired})` },
              { id: 'Received', label: `Received (${counts.received})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
            className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
          <span>Show resolved / deduplicated items</span>
        </label>
      </div>

      {/* Exceptions Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <div className="text-sm font-semibold text-slate-800">
              No exceptions in this filter for {activeAsn?.asnNumber}
            </div>
            <p className="mt-1">
              Trigger an Unread Carton, Extra Carton, Stationary Stray, or Reverse Passage scenario from Overview to test exception handling.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-3.5 px-5 font-semibold">Time</th>
                  <th className="py-3.5 px-4 font-semibold">EPC / ASN</th>
                  <th className="py-3.5 px-4 font-semibold">Type</th>
                  <th className="py-3.5 px-4 font-semibold">Message & Recommendation</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((exc) => (
                  <tr key={exc.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3.5 px-5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatShortTime(exc.detectedAt)}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      <div>{exc.epc}</div>
                      <div className="text-[11px] font-normal text-slate-500">
                        {exc.asnNumber}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-slate-800">
                      {exc.type}
                    </td>
                    <td className="py-3.5 px-4 max-w-md space-y-1">
                      <div className="text-slate-800">{exc.summary}</div>
                      <div className="text-slate-500">
                        Guidance: {exc.aiRecommendation}
                      </div>
                      {exc.resolutionNotes && (
                        <div className="text-emerald-700 font-medium">
                          Resolution: {exc.resolutionNotes}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <VerificationStatusText status={exc.status} />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {exc.type === 'Expected Not Detected' && !exc.resolved && (
                          <button
                            type="button"
                            onClick={() => simulateTargetedRescan(exc.epc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 cursor-pointer"
                          >
                            <Radio className="w-3 h-3" />
                            <span>Rescan</span>
                          </button>
                        )}
                        {exc.type === 'Possible Stray Read' && !exc.resolved && (
                          <button
                            type="button"
                            onClick={() =>
                              dismissStrayException(
                                exc.asnNumber,
                                exc.epc,
                                'Operator confirmed tag belongs to adjacent stationary staging rack.'
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-100 cursor-pointer"
                          >
                            <EyeOff className="w-3 h-3" />
                            <span>Dismiss</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedInspectionEpc(exc.epc);
                            setActiveNav('inspection');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer"
                        >
                          <ClipboardCheck className="w-3 h-3" />
                          <span>Inspect</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SimulatedNoticeBanner
        title="Simulated Exception Queue"
        description="Exceptions are generated by local rules-engine evaluation of simulated portal telemetry."
      />
    </div>
  );
};
