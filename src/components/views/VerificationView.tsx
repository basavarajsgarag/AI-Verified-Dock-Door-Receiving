import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { EpcVerificationAnalysis, VerificationStatus } from '../../types/receiving';
import { KpiMetricCard, ModuleOnboardingCard } from '../ui/CommonPrimitives';
import {
  ApiConnectionBanner,
  formatShortTime,
  VerificationStatusText,
} from '../ui/StatusText';

export const VerificationView: React.FC = () => {
  const {
    activeAsn,
    analyses,
    rfidEvents,
    objectDetectionMetrics,
    passage,
    stackLight,
    overallSummary,
    systemHealth,
    settings,
    setActiveNav,
    openInspectionForEpc,
    connectionStatus,
    isLoading,
    refreshAll,
    visitedModules,
    markModuleVisited,
  } = useReceiving();

  const [selectedEpc, setSelectedEpc] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [epcSearch, setEpcSearch] = useState('');
  const [showOnboarding, setShowOnboarding] = useState(
    !visitedModules.includes('verification')
  );

  useEffect(() => {
    markModuleVisited('verification');
  }, [markModuleVisited]);

  const expectedCount = activeAsn ? objectDetectionMetrics.totalExpected : 0;
  const verifiedCount = analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Received'
  ).length;
  const uniqueExpectedDetected = objectDetectionMetrics.uniqueExpectedDetected;
  const missingCount = objectDetectionMetrics.unreadExpected;
  const unexpectedCount = objectDetectionMetrics.extraEpcs;
  const verifyRequiredCount = analyses.filter(
    (a) => a.status === 'Verify Required'
  ).length;
  const matrixMissingCount = analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Not Observed'
  ).length;
  const matrixExtraCount = analyses.filter((a) => a.status === 'Extra').length;

  const hasTelemetryForMatrix =
    Boolean(activeAsn) &&
    (settings.operatingMode === 'demo' ||
      connectionStatus.state === 'connected' ||
      rfidEvents.length > 0);
  const kpiUnavailableReason = !activeAsn
    ? 'Select or create an ASN manifest to evaluate expected vs. detected tags.'
    : 'Live API host unavailable. Metrics hidden until telemetry resumes.';

  const filteredAnalyses = useMemo(() => {
    const q = epcSearch.trim().toUpperCase();
    return analyses.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (q && !row.epc.toUpperCase().includes(q)) return false;
      return true;
    });
  }, [analyses, statusFilter, epcSearch]);

  const focusedAnalysis: EpcVerificationAnalysis | undefined = selectedEpc
    ? filteredAnalyses.find((a) => a.epc === selectedEpc) ||
      analyses.find((a) => a.epc === selectedEpc)
    : undefined;

  const progressPct = objectDetectionMetrics.detectionRatePct;

  return (
    <div className="space-y-6">
      <ApiConnectionBanner
        status={connectionStatus}
        operatingMode={settings.operatingMode}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">
            Deterministic Verification Matrix
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Rule-based reconciliation comparing ASN manifests against UHF RFID read counts, RSSI floors, and optical IR sequences (no AI probability scores applied to EPC matching).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveNav('sensors')}
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#D6E3F3] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer whitespace-nowrap"
          >
            3D Sensor Monitoring
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('wms')}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-1.5 rounded-full bg-[#0B398C] text-white text-xs font-semibold hover:bg-[#082C6E] cursor-pointer whitespace-nowrap transition-colors"
          >
            WMS Integration →
          </button>
        </div>
      </div>

      {/* Priority 1: Review Required & Missing (No-Read) Counts First */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiMetricCard
          accentTone="orange"
          label="Review Required"
          available={hasTelemetryForMatrix}
          value={verifyRequiredCount}
          subtext="Weak RSSI / stray / gate hold"
          unavailableReason={kpiUnavailableReason}
          valueColorClass={verifyRequiredCount > 0 ? 'text-[#B92D32]' : 'text-[#0F172A]'}
        />
        <KpiMetricCard
          accentTone="orange"
          label="Unread (No-Read)"
          available={hasTelemetryForMatrix}
          value={missingCount}
          subtext="Expected − Unique detected"
          unavailableReason={kpiUnavailableReason}
          valueColorClass={missingCount > 0 ? 'text-[#855800]' : 'text-[#0F172A]'}
        />
        <KpiMetricCard
          accentTone="green"
          label="Unique Expected Detected"
          available={hasTelemetryForMatrix}
          value={uniqueExpectedDetected}
          subtext={`${progressPct}% detection rate · ${verifiedCount} rule-verified`}
          unavailableReason={kpiUnavailableReason}
          valueColorClass="text-[#0E834B]"
        />
        <KpiMetricCard
          accentTone="purple"
          label="Extra (Not in ASN)"
          available={hasTelemetryForMatrix}
          value={unexpectedCount}
          subtext={`${objectDetectionMetrics.duplicateReads} duplicate read(s) suppressed`}
          unavailableReason={kpiUnavailableReason}
          valueColorClass={unexpectedCount > 0 ? 'text-[#1D56B8]' : 'text-[#0F172A]'}
        />
        <div className="col-span-2 lg:col-span-1">
          <KpiMetricCard
            accentTone="blue"
            label={`Expected (${activeAsn?.asnNumber || '—'})`}
            available={Boolean(activeAsn)}
            value={expectedCount}
            subtext="Total ASN cartons"
            unavailableReason="No active ASN selected."
          />
        </div>
      </div>

      {(showOnboarding || !activeAsn) && (
        <ModuleOnboardingCard
          title="Deterministic Rule-Based RFID/ASN Verification"
          description="Every EPC verdict is produced deterministically by threshold and optical-gate checks — separate from multimodal AI image inspection."
          isEmptyState={!activeAsn}
          onDismiss={activeAsn ? () => setShowOnboarding(false) : undefined}
          actionLabel={!activeAsn ? 'Open ASN Management' : undefined}
          onAction={!activeAsn ? () => setActiveNav('asn') : undefined}
          steps={[
            'Expected EPCs must meet read-count and RSSI thresholds without reverse IR gate holds.',
            'Missing reads remain "Not Observed" rather than assumed short-ship due to RF occlusion.',
            'Select any tag row to inspect deterministic rule evidence and send exceptions to Operator Inspection.',
          ]}
        />
      )}

      {/* Status Summary & Reconciliation Progress Bar */}
      <div
        className={`border rounded-2xl px-5 py-4 space-y-3 text-xs ${
          stackLight === 'Red'
            ? 'bg-[#FDECEC] border-[#F8C4C6]'
            : stackLight === 'Amber'
            ? 'bg-[#FEF7E6] border-[#FBE2A8]'
            : 'surface-solid'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[#475569]">
            {stackLight === 'Green' ? (
              <CheckCircle2 className="w-4 h-4 text-[#16B86A] shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle
                className={`w-4 h-4 shrink-0 ${
                  stackLight === 'Red' ? 'text-[#E5484D]' : 'text-[#F2A900]'
                }`}
                aria-hidden="true"
              />
            )}
            <span>
              <strong className="text-[#0F172A]">{systemHealth.statusLabel}: </strong>
              {overallSummary}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span
              className={`font-mono font-semibold ${
                stackLight === 'Green'
                  ? 'text-[#0E834B]'
                  : stackLight === 'Red'
                  ? 'text-[#B92D32]'
                  : 'text-[#855800]'
              }`}
            >
              Stack Light: {stackLight}
            </span>
            <span className="font-mono text-[#475569]">
              IR Gate: {passage.direction}
            </span>
            <button
              type="button"
              onClick={() => setActiveNav('wms')}
              className="inline-flex items-center gap-1 font-semibold text-[#0B398C] hover:text-[#082C6E] cursor-pointer whitespace-nowrap"
            >
              <span>WMS Commit</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {expectedCount > 0 && (
          <div className="flex items-center gap-3 pt-1">
            <div className="flex-1 h-2.5 rounded-full bg-white border border-[#D6E3F3] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  progressPct >= 100
                    ? 'bg-[#16B86A]'
                    : progressPct > 0
                    ? 'bg-[#0B398C]'
                    : 'bg-[#CBD5E1]'
                }`}
                style={{ width: `${Math.min(100, progressPct)}%` }}
              />
            </div>
            <span className="font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
              {uniqueExpectedDetected}/{expectedCount} Detected ({progressPct}%) · {verifiedCount} Verified
            </span>
          </div>
        )}
      </div>

      {/* Verification Matrix + Rule Evidence Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            focusedAnalysis ? 'xl:col-span-7' : 'xl:col-span-12'
          } surface-solid rounded-2xl overflow-hidden`}
        >
          <div className="p-4 border-b border-[#D6E3F3] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFF5FC] border border-[#D6E3F3] rounded-full">
              {(
                [
                  { id: 'ALL', label: `All (${analyses.length})` },
                  { id: 'Verify Required', label: `Review (${verifyRequiredCount})` },
                  { id: 'Not Observed', label: `Missing (${matrixMissingCount})` },
                  { id: 'Extra', label: `Unexpected (${matrixExtraCount})` },
                  { id: 'Received', label: `Verified (${verifiedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  aria-pressed={statusFilter === tab.id}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-[#0B398C] text-white shadow-2xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={epcSearch}
                onChange={(e) => setEpcSearch(e.target.value)}
                placeholder="Filter EPC..."
                aria-label="Filter EPCs in matrix"
                className="w-full sm:w-48 min-h-[44px] sm:min-h-[36px] pl-8 pr-8 py-1.5 text-xs border border-[#D6E3F3] bg-[#EFF5FC] rounded-xl font-mono text-[#0F172A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
              />
              {epcSearch && (
                <button
                  type="button"
                  onClick={() => setEpcSearch('')}
                  aria-label="Clear EPC filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {filteredAnalyses.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#475569] space-y-2">
              <div className="font-semibold text-[#0F172A] text-sm">
                {activeAsn
                  ? 'No tags match the selected filter'
                  : 'No active ASN selected'}
              </div>
              <p>
                {activeAsn
                  ? 'Adjust the status filter or EPC search query.'
                  : 'Create or select an ASN manifest in ASN Management to compare expected vs. detected tags.'}
              </p>
            </div>
          ) : (
            <>
              {/* Phone Stacked Tag Cards */}
              <div className="md:hidden divide-y divide-[#D6E3F3]">
                {filteredAnalyses.map((row) => {
                  const isFocused = focusedAnalysis?.epc === row.epc;
                  return (
                    <div
                      key={row.epc}
                      className={`p-4 space-y-2.5 ${
                        isFocused ? 'bg-[#DCEBFF]/60' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedEpc((prev) => (prev === row.epc ? null : row.epc))
                          }
                          aria-pressed={isFocused}
                          className="text-left min-h-[44px] flex-1 cursor-pointer"
                        >
                          <div className="font-mono font-bold text-sm text-[#0F172A]">
                            {row.epc}
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5">
                            {row.expectedInAsn ? 'Expected in ASN' : 'Unexpected Tag'} ·{' '}
                            <span className="font-mono tabular-nums">
                              {row.readCount} reads
                            </span>
                          </div>
                        </button>
                        <VerificationStatusText status={row.status} />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-[#475569]">
                          {row.uniqueAntennas.length > 0
                            ? row.uniqueAntennas.map((a) => `ANT-${a}`).join(', ')
                            : 'No antenna reads'}{' '}
                          · {row.avgRssiDbm !== null ? `${row.avgRssiDbm} dBm` : '—'}
                        </span>
                        {row.status !== 'Received' && (
                          <button
                            type="button"
                            onClick={() => openInspectionForEpc(row.epc)}
                            className="min-h-[38px] px-3.5 rounded-full bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer"
                          >
                            Inspect
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3] sticky top-0 z-10">
                    <tr>
                      <th className="py-3 px-4 font-semibold">EPC / Tag ID</th>
                      <th className="py-3 px-3 font-semibold">Expected</th>
                      <th className="py-3 px-3 font-semibold text-right">Reads</th>
                      <th className="py-3 px-3 font-semibold">Antennas</th>
                      <th className="py-3 px-3 font-semibold text-right">Avg RSSI</th>
                      <th className="py-3 px-4 font-semibold">Rule Verdict</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6E3F3]">
                    {filteredAnalyses.map((row) => {
                      const isFocused = focusedAnalysis?.epc === row.epc;
                      const rowTint = isFocused
                        ? 'bg-[#DCEBFF]/65'
                        : row.status === 'Not Observed'
                        ? 'bg-[#FEF7E6]/45'
                        : row.status === 'Extra'
                        ? 'bg-[#EBF3FF]/40'
                        : row.status === 'Verify Required'
                        ? 'bg-[#FDECEC]/45'
                        : '';

                      return (
                        <tr
                          key={row.epc}
                          onClick={() =>
                            setSelectedEpc((prev) => (prev === row.epc ? null : row.epc))
                          }
                          className={`hover:bg-[#EFF5FC] cursor-pointer transition-colors ${rowTint}`}
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedEpc((prev) =>
                                  prev === row.epc ? null : row.epc
                                );
                              }}
                              aria-pressed={isFocused}
                              className="font-mono font-semibold text-[#0F172A] hover:text-[#0B398C] cursor-pointer text-left underline-offset-2 hover:underline"
                            >
                              {row.epc}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-[#475569] whitespace-nowrap">
                            {row.expectedInAsn ? 'Expected' : 'Unexpected'}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-right text-[#0F172A]">
                            {row.readCount}
                          </td>
                          <td className="py-3 px-3 font-mono text-[#475569] whitespace-nowrap">
                            {row.uniqueAntennas.length > 0
                              ? row.uniqueAntennas.map((a) => `ANT-${a}`).join(', ')
                              : 'None'}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-right text-[#0F172A] whitespace-nowrap">
                            {row.avgRssiDbm !== null ? `${row.avgRssiDbm} dBm` : '—'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <VerificationStatusText status={row.status} />
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {row.status !== 'Received' ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openInspectionForEpc(row.epc);
                                }}
                                className="px-3 py-1 rounded-full bg-[#0B398C] text-white text-[12px] font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
                              >
                                Inspect
                              </button>
                            ) : (
                              <span className="text-[#0E834B] font-semibold text-[12px]">
                                Verified
                              </span>
                            )}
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

        {/* Deterministic Rule Breakdown Panel — only shown when a row is selected */}
        {focusedAnalysis && (
          <aside
            aria-label="Deterministic Rule Evidence"
            className="xl:col-span-5 xl:sticky xl:top-20 surface-solid rounded-2xl p-5 space-y-4 animate-panel-in"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#D6E3F3]">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#1D56B8]">
                  {focusedAnalysis.engineType}
                </div>
                <h3 className="text-base font-bold font-mono text-[#0F172A] mt-0.5 break-all">
                  {focusedAnalysis.epc} · {focusedAnalysis.category}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <VerificationStatusText status={focusedAnalysis.status} />
                <button
                  type="button"
                  onClick={() => setSelectedEpc(null)}
                  aria-label="Close rule evidence panel"
                  className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3">
              <div>
                <div className="text-[#475569]">Rule Checks</div>
                <div className="font-mono tabular-nums font-semibold text-[#0F172A] mt-0.5">
                  {focusedAnalysis.ruleCheckSummary}
                </div>
              </div>
              <div>
                <div className="text-[#475569]">Signal Profile</div>
                <div className="font-semibold text-[#0F172A] mt-0.5 truncate">
                  {focusedAnalysis.transitSignalProfile}
                </div>
              </div>
              <div>
                <div className="text-[#475569]">First Seen</div>
                <div className="font-mono tabular-nums text-[#0F172A] mt-0.5 truncate">
                  {focusedAnalysis.firstSeen
                    ? formatShortTime(focusedAnalysis.firstSeen)
                    : 'No reads'}
                </div>
              </div>
            </div>

            {focusedAnalysis.status === 'Not Observed' && (
              <div className="bg-[#FEF7E6] border border-[#FBE2A8] rounded-xl p-3 flex items-start gap-2.5 text-xs text-[#0F172A]">
                <ShieldAlert className="w-4 h-4 text-[#855800] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-[#855800]">
                    Occlusion Guardrail: Missing Read ≠ Confirmed Short-Ship
                  </div>
                  <p className="mt-0.5 text-[#475569]">
                    {focusedAnalysis.uncertaintyNote}
                  </p>
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold text-[#0F172A] mb-2">
                Deterministic Rule Evaluation Evidence
              </h4>
              <ul className="space-y-1.5 text-xs text-[#475569] list-disc pl-4">
                {focusedAnalysis.explanationFactors.map((factor, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {factor}
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-3 text-xs space-y-1">
              <div className="font-semibold text-[#0F172A]">Recommended Action</div>
              <p className="text-[#475569] leading-relaxed">
                {focusedAnalysis.recommendedAction}
              </p>
            </div>

            {focusedAnalysis.status !== 'Received' && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => openInspectionForEpc(focusedAnalysis.epc)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full bg-[#0B398C] text-white text-xs font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Send to Operator Inspection</span>
                </button>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
