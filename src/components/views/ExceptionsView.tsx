import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  EyeOff,
  HelpCircle,
  ShieldAlert,
  X,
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

  const selectedException = selectedExceptionId
    ? filtered.find((e) => e.id === selectedExceptionId)
    : undefined;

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
              <h2 className="text-xl font-bold text-[#0F172A]">Receiving Exceptions</h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Expected-unread, unexpected extra, weak/intermittent, duplicate burst, stray, and reverse-passage holds.
              </p>
            </div>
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
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#EFF5FC] border border-[#D6E3F3] rounded-full">
          {(
            [
              { id: 'ALL', label: `All (${counts.all})` },
              { id: 'Verify Required', label: `Verify (${counts.verifyRequired})` },
              { id: 'Not Observed', label: `Not Observed (${counts.notObserved})` },
              { id: 'Extra', label: `Extra (${counts.extra})` },
              { id: 'Received', label: `Received (${counts.received})` },
            ] as const
          ).map((tab) => {
            const isActive = statusFilter === tab.id;
            const isNotObserved = tab.id === 'Not Observed';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                aria-pressed={isActive}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B398C] focus-visible:ring-offset-1 ${
                  isNotObserved
                    ? isActive
                      ? 'bg-[#8F5B00] text-white font-bold border border-[#734800] shadow-sm ring-2 ring-[#F2A900]/45'
                      : 'bg-[#FEF7E6] text-[#855800] font-bold border border-[#F2A900] shadow-[0_1px_3px_rgba(181,123,0,0.16)] ring-1 ring-[#F2A900]/30 hover:bg-[#FDECC8] hover:border-[#D99100]'
                    : isActive
                    ? 'bg-[#0B398C] text-white font-semibold shadow-2xs'
                    : 'text-[#475569] font-semibold hover:text-[#0F172A]'
                }`}
              >
                {isNotObserved && (
                  <HelpCircle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-[#FDE68A]' : 'text-[#D99100]'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className="tabular-nums">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer min-h-[38px]">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
            className="w-4 h-4 rounded border-[#D6E3F3] accent-[#0B398C]"
          />
          <span>Show resolved / deduplicated items</span>
        </label>
      </div>

      {/* Split: Open Queue & Reason + Selected Exception Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            selectedException ? 'lg:col-span-7' : 'lg:col-span-12'
          } surface-solid rounded-2xl overflow-hidden`}
        >
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#475569]">
              <div className="text-sm font-semibold text-[#0F172A]">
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
              <div className="md:hidden divide-y divide-[#D6E3F3]">
                {filtered.map((exc) => {
                  const isSelected = selectedException?.id === exc.id;
                  return (
                    <div
                      key={exc.id}
                      className={`p-4 space-y-2.5 text-xs ${
                        isSelected ? 'bg-[#DCEBFF]/55' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedExceptionId((prev) =>
                              prev === exc.id ? null : exc.id
                            )
                          }
                          aria-pressed={isSelected}
                          className="text-left flex-1 min-h-[44px] cursor-pointer"
                        >
                          <div className="font-mono font-bold text-sm text-[#0F172A]">
                            {exc.epc}
                          </div>
                          <div className="text-xs font-semibold text-[#475569] mt-0.5">
                            {exc.type} · {exc.asnNumber}
                          </div>
                        </button>
                        <VerificationStatusText status={exc.status} />
                      </div>
                      <p className="text-[#475569]">{exc.summary}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="font-mono text-[13px] text-[#475569]">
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
                              className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-xl border border-[#D6E3F3] bg-white text-[#0F172A] font-semibold cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Dismiss</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openInspectionForEpc(exc.epc)}
                            className="min-h-[38px] inline-flex items-center gap-1 px-4 rounded-full bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer"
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
                  <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">EPC ID</th>
                      <th className="py-3 px-4 font-semibold">Reason</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Time</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6E3F3]">
                    {filtered.map((exc) => {
                      const isSelected = selectedException?.id === exc.id;
                      const latestInsp = inspections.find(
                        (i) => i.asnNumber === exc.asnNumber && i.epc === exc.epc
                      );
                      return (
                        <tr
                          key={exc.id}
                          onClick={() =>
                            setSelectedExceptionId((prev) =>
                              prev === exc.id ? null : exc.id
                            )
                          }
                          className={`hover:bg-[#EFF5FC] cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#DCEBFF]/55' : ''
                          }`}
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedExceptionId((prev) =>
                                  prev === exc.id ? null : exc.id
                                );
                              }}
                              aria-pressed={isSelected}
                              className="text-left cursor-pointer group"
                            >
                              <div className="font-mono font-semibold text-[#0F172A] group-hover:text-[#0B398C]">
                                {exc.epc}
                              </div>
                              <div className="text-[13px] font-mono text-[#475569]">
                                {exc.asnNumber}
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#0F172A]">
                            <div>{exc.type}</div>
                            <div className="text-[13px] font-normal text-[#475569]">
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
                          <td className="py-3 px-4 font-mono tabular-nums text-[#475569] whitespace-nowrap">
                            {formatShortTime(exc.detectedAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openInspectionForEpc(exc.epc);
                              }}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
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

        {/* Selected Exception Detail Panel — only shown when an item is selected */}
        {selectedException && (
          <div
            className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center sm:p-4 lg:block lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:p-0 lg:col-span-5 lg:sticky lg:top-20"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedExceptionId(null);
            }}
          >
            <aside
              aria-label="Selected Exception Detail"
              className="w-full sm:max-w-xl lg:max-w-none max-h-[85vh] lg:max-h-none overflow-y-auto surface-solid rounded-t-2xl sm:rounded-2xl p-5 space-y-4 animate-panel-in shadow-xl lg:shadow-none"
            >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#D6E3F3]">
              <div className="min-w-0">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#1D56B8]">
                  Selected Exception
                </div>
                <h3 className="text-base font-bold font-mono text-[#0F172A] mt-0.5 break-all">
                  {selectedException.epc} · {selectedException.asnNumber}
                </h3>
                <div className="text-xs font-semibold text-[#0B398C] mt-0.5">
                  {selectedException.type}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <VerificationStatusText status={selectedException.status} />
                <button
                  type="button"
                  onClick={() => setSelectedExceptionId(null)}
                  aria-label="Close selected exception panel"
                  className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3.5 text-xs space-y-1.5">
              <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#F2A900]" aria-hidden="true" />
                <span>Discrepancy Summary</span>
              </div>
              <p className="text-[#475569] leading-relaxed">{selectedException.summary}</p>
            </div>

            <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3.5 text-xs space-y-1.5">
              <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-[#1D56B8]" aria-hidden="true" />
                <span>Deterministic Rule Guidance</span>
              </div>
              <p className="text-[#475569] leading-relaxed">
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
                className="flex-1 min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#0B398C] text-white text-xs font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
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
                    className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D6E3F3] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Dismiss Stray Read</span>
                  </button>
                )}
            </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
