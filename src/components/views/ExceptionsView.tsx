import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  EyeOff,
  ShieldAlert,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { VerificationStatus } from '../../types/receiving';
import { ModuleOnboardingCard } from '../ui/CommonPrimitives';
import {
  ApiConnectionBanner,
  formatShortTime,
  VerificationStatusText,
} from '../ui/StatusText';

export const ExceptionsView: React.FC<{ embedded?: boolean }> = ({
  embedded = false,
}) => {
  const {
    exceptions,
    inspections,
    activeAsn,
    settings,
    setActiveNav,
    openInspectionForEpc,
    dismissStrayException,
    connectionStatus,
    isLoading,
    refreshAll,
    visitedModules,
    markModuleVisited,
  } = useReceiving();

  const [statusFilter, setStatusFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [showResolved, setShowResolved] = useState(true);
  const [selectedExceptionId, setSelectedExceptionId] = useState<string | null>(null);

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

  const selectedException =
    filtered.find((e) => e.id === selectedExceptionId) || filtered[0];

  return (
    <div className="space-y-5">
      {!embedded && (
        <>
          <ApiConnectionBanner
            status={connectionStatus}
            operatingMode={settings.operatingMode}
            onOpenSettings={() => setActiveNav('settings')}
            onRetry={() => void refreshAll()}
            isLoading={isLoading}
          />

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#252525]">Receiving Exceptions</h2>
              <p className="text-xs text-[#777777] mt-0.5">
                Expected-unread, unexpected extra, weak/intermittent, duplicate burst, stray, and reverse-passage holds.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('inspection')}
              className="min-h-[44px] sm:min-h-[36px] px-4 py-1.5 rounded-full bg-[#FF5A1F] text-white text-xs font-semibold hover:bg-[#E54B12] cursor-pointer self-start sm:self-auto transition-colors"
            >
              Open Operator Inspection →
            </button>
          </div>
        </>
      )}

      {!embedded && (!visitedModules.includes('exceptions') || !activeAsn) && (
        <ModuleOnboardingCard
          title="Receiving Exceptions Queue"
          description="Deterministic discrepancies flagged when expected ASN manifests differ from RFID or IR sensor observations."
          isEmptyState={!activeAsn}
          steps={[
            'Review unread, extra, weak-signal, or reverse-passage discrepancies.',
            'Dismiss confirmed adjacent-rack stray reads with an audit reason.',
            'Click Inspect on any item to record physical verification or barcode match.',
          ]}
          actionLabel={!activeAsn ? 'Select an ASN' : undefined}
          onAction={!activeAsn ? () => setActiveNav('asn') : undefined}
          onDismiss={
            visitedModules.includes('exceptions')
              ? undefined
              : () => markModuleVisited('exceptions')
          }
        />
      )}

      {/* Filter Bar */}
      <div className="surface-solid rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F7F7F9] border border-[#EBECEF] rounded-full">
          {(
            [
              { id: 'ALL', label: `All (${counts.all})` },
              { id: 'Verify Required', label: `Verify (${counts.verifyRequired})` },
              { id: 'Not Observed', label: `Not Observed (${counts.notObserved})` },
              { id: 'Extra', label: `Extra (${counts.extra})` },
              { id: 'Received', label: `Received (${counts.received})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              aria-pressed={statusFilter === tab.id}
              className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-[#FF5A1F] text-white shadow-2xs'
                  : 'text-[#777777] hover:text-[#252525]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#252525] cursor-pointer min-h-[38px]">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
            className="w-4 h-4 rounded border-[#EBECEF] accent-[#FF5A1F]"
          />
          <span>Show resolved / deduplicated items</span>
        </label>
      </div>

      {/* Split: Open Queue & Reason + Selected Exception Detail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 surface-solid rounded-2xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#777777]">
              <div className="text-sm font-semibold text-[#252525]">
                {activeAsn
                  ? `No exceptions in this filter for ${activeAsn.asnNumber}`
                  : 'No exceptions available'}
              </div>
              <p className="mt-1">
                Exceptions appear when live ASN expectations diverge from portal RFID or IR sensor telemetry.
              </p>
            </div>
          ) : (
            <>
              {/* Phone Stacked Queue Cards */}
              <div className="md:hidden divide-y divide-[#EBECEF]">
                {filtered.map((exc) => {
                  const isSelected = selectedException?.id === exc.id;
                  return (
                    <div
                      key={exc.id}
                      className={`p-4 space-y-2.5 text-xs ${
                        isSelected ? 'bg-[#FFF0E8]/55' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedExceptionId(exc.id)}
                          aria-pressed={isSelected}
                          className="text-left flex-1 min-h-[44px] cursor-pointer"
                        >
                          <div className="font-mono font-bold text-sm text-[#252525]">
                            {exc.epc}
                          </div>
                          <div className="text-xs font-semibold text-[#777777] mt-0.5">
                            {exc.type} · {exc.asnNumber}
                          </div>
                        </button>
                        <VerificationStatusText status={exc.status} />
                      </div>
                      <p className="text-[#777777]">{exc.summary}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="font-mono text-[11px] text-[#777777]">
                          {formatShortTime(exc.detectedAt)}
                        </span>
                        <div className="flex items-center gap-2">
                          {exc.type === 'Possible Stray Read' && !exc.resolved && (
                            <button
                              type="button"
                              onClick={() =>
                                void dismissStrayException(
                                  exc.asnNumber,
                                  exc.epc,
                                  'Operator confirmed tag belongs to adjacent stationary staging rack.'
                                )
                              }
                              className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-xl border border-[#EBECEF] bg-white text-[#252525] font-semibold cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Dismiss</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openInspectionForEpc(exc.epc)}
                            className="min-h-[38px] inline-flex items-center gap-1 px-4 rounded-full bg-[#FF5A1F] text-white font-semibold hover:bg-[#E54B12] cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Inspect</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Queue Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F7F9] text-[#777777] border-b border-[#EBECEF]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">EPC ID</th>
                      <th className="py-3 px-4 font-semibold">Reason</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Time</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBECEF]">
                    {filtered.map((exc) => {
                      const isSelected = selectedException?.id === exc.id;
                      const latestInsp = inspections.find(
                        (i) => i.asnNumber === exc.asnNumber && i.epc === exc.epc
                      );
                      return (
                        <tr
                          key={exc.id}
                          className={`hover:bg-[#F7F7F9] ${
                            isSelected ? 'bg-[#FFF0E8]/55' : ''
                          }`}
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedExceptionId(exc.id)}
                              aria-pressed={isSelected}
                              className="text-left cursor-pointer group"
                            >
                              <div className="font-mono font-semibold text-[#252525] group-hover:text-[#FF5A1F]">
                                {exc.epc}
                              </div>
                              <div className="text-[11px] font-mono text-[#777777]">
                                {exc.asnNumber}
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#252525]">
                            <div>{exc.type}</div>
                            <div className="text-[11px] font-normal text-[#777777]">
                              {latestInsp
                                ? `Operator ${latestInsp.decision}`
                                : exc.resolved
                                ? 'Resolved'
                                : 'Pending Inspection'}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <VerificationStatusText status={exc.status} />
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-[#777777] whitespace-nowrap">
                            {formatShortTime(exc.detectedAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openInspectionForEpc(exc.epc)}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#FF5A1F] text-white font-semibold hover:bg-[#E54B12] cursor-pointer transition-colors"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Inspect</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Selected Exception Detail Panel */}
        <aside
          aria-label="Selected Exception Detail"
          className="xl:col-span-5 surface-solid rounded-2xl p-5 space-y-4 animate-panel-in"
        >
          {selectedException ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#EBECEF]">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5141A8]">
                    Selected Exception
                  </div>
                  <h3 className="text-base font-bold font-mono text-[#252525] mt-0.5">
                    {selectedException.epc} · {selectedException.asnNumber}
                  </h3>
                  <div className="text-xs font-semibold text-[#FF5A1F] mt-0.5">
                    {selectedException.type}
                  </div>
                </div>
                <VerificationStatusText status={selectedException.status} />
              </div>

              <div className="bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-3.5 text-xs space-y-1.5">
                <div className="font-semibold text-[#252525] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#F2A900]" aria-hidden="true" />
                  <span>Discrepancy Summary</span>
                </div>
                <p className="text-[#777777] leading-relaxed">{selectedException.summary}</p>
              </div>

              <div className="bg-[#F7F7F9] border border-[#EBECEF] rounded-xl p-3.5 text-xs space-y-1.5">
                <div className="font-semibold text-[#252525] flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#5141A8]" aria-hidden="true" />
                  <span>Deterministic Rule Guidance</span>
                </div>
                <p className="text-[#777777] leading-relaxed">
                  {selectedException.ruleGuidance}
                </p>
              </div>

              {selectedException.resolutionNotes && (
                <div className="bg-[#EAF9F1] border border-[#BCEAD3] rounded-xl p-3.5 text-xs text-[#0E834B] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16B86A] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-semibold">Resolution Logged</div>
                    <p className="mt-0.5">{selectedException.resolutionNotes}</p>
                  </div>
                </div>
              )}

              <div className="pt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openInspectionForEpc(selectedException.epc)}
                  className="flex-1 min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#FF5A1F] text-white text-xs font-semibold hover:bg-[#E54B12] cursor-pointer transition-colors"
                >
                  <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Open Operator Inspection</span>
                </button>
                {selectedException.type === 'Possible Stray Read' &&
                  !selectedException.resolved && (
                    <button
                      type="button"
                      onClick={() =>
                        void dismissStrayException(
                          selectedException.asnNumber,
                          selectedException.epc,
                          'Operator confirmed tag belongs to adjacent stationary staging rack.'
                        )
                      }
                      className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EBECEF] bg-white text-xs font-semibold text-[#252525] hover:bg-[#F7F7F9] cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Dismiss Stray Read</span>
                    </button>
                  )}
              </div>
            </>
          ) : (
            <div className="py-10 text-center text-xs text-[#777777]">
              Select an exception item from the queue to review rule guidance and resolve.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
