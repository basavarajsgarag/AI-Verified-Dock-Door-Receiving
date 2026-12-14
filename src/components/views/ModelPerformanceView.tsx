import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  FileText,
  Gauge,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReceiving } from '../../context/ReceivingContext';
import {
  buildWeeklyModelCardMarkdown,
  evaluateAiModelPerformance,
} from '../../engine/modelEvaluation';
import { KpiMetricCard, ModuleOnboardingCard } from '../ui/CommonPrimitives';
import { downloadTextFile } from '../ui/StatusText';

function fmtPct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

export const ModelPerformanceView: React.FC = () => {
  const { canPerform } = useAuth();
  const {
    aiAnalyses,
    overrides,
    visitedModules,
    markModuleVisited,
    setActiveNav,
  } = useReceiving();

  const [showOnboarding, setShowOnboarding] = useState(
    !visitedModules.includes('model-performance')
  );
  const [selectedScenarioFilter, setSelectedScenarioFilter] = useState<string>('all');

  useEffect(() => {
    markModuleVisited('model-performance');
  }, [markModuleVisited]);

  const report = useMemo(() => evaluateAiModelPerformance(), []);

  const liveOverrideRatePct = useMemo(() => {
    if (aiAnalyses.length === 0) return null;
    const aiOvr = aiAnalyses.filter((a) => Boolean(a.operatorOverride)).length;
    return Math.round((aiOvr / aiAnalyses.length) * 100);
  }, [aiAnalyses]);

  const weeklyCardMarkdown = useMemo(
    () =>
      buildWeeklyModelCardMarkdown(report, {
        liveInspectionsCount: aiAnalyses.length,
        overrideCount: overrides.filter((o) => o.sourceType === 'AI Visual').length,
        overrideRatePct: liveOverrideRatePct,
      }),
    [report, aiAnalyses.length, overrides, liveOverrideRatePct]
  );

  const cal = report.calibratedModel;
  const visibleRobustness =
    selectedScenarioFilter === 'all'
      ? report.robustnessSuite
      : report.robustnessSuite.filter((r) => r.id === selectedScenarioFilter);

  const renderStatusPill = (status: string) => {
    if (status === 'Pass') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B] text-[12px] font-semibold whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    }
    if (status === 'Conditional Review' || status === 'Warning') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border bg-[#FEF7E6] border-[#FBE2A8] text-[#855800] text-[12px] font-semibold whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 text-[#F2A900] shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32] text-[12px] font-semibold whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5 text-[#E5484D] shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Weekly Model Card Exports */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold text-[#0F172A] tracking-tight">
              AI Model Performance &amp; Governance
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${
                report.evaluationStatus === 'Pass'
                  ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                  : report.evaluationStatus === 'Conditional Review'
                  ? 'bg-[#FEF7E6] border-[#FBE2A8] text-[#855800]'
                  : 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
              }`}
            >
              {report.evaluationStatus === 'Pass' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16B86A] shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>Evaluation: {report.evaluationStatus}</span>
            </span>
          </div>
          <p className="text-xs text-[#475569] mt-1">
            Calculated metrics from grouped hold-out benchmark splits (zero shipment leakage), 95% Wilson confidence intervals, baseline benchmarks, and weekly model cards.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveNav('ai-verification')}
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#D6E3F3] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer whitespace-nowrap"
          >
            ← AI Verification
          </button>
          {canPerform('export_model_card') && (
            <>
              <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `weekly-model-card-${report.metadata.evaluationDate}.md`,
                  weeklyCardMarkdown,
                  'text/markdown;charset=utf-8'
                )
              }
              className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#0B398C] text-white text-xs font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Weekly Model Card (.md)</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `model-evaluation-${report.metadata.evaluationDate}.json`,
                  JSON.stringify(report, null, 2),
                  'application/json'
                )
              }
              className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border border-[#D6E3F3] bg-white text-[#0F172A] text-xs font-semibold hover:bg-[#EFF5FC] cursor-pointer transition-colors"
            >
              <FileJson className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
              <span>Export Evaluation JSON</span>
            </button>
            </>
          )}
        </div>
      </div>

      {showOnboarding && (
        <ModuleOnboardingCard
          title="Evaluation Methodology & Anti-Leakage Safeguards"
          description="All performance figures below are computed directly from the 48-pallet benchmark evaluation dataset using strict shipment-batch grouped splits."
          onDismiss={() => setShowOnboarding(false)}
          steps={[
            `Grouped Split: Batches 01–06 (n=${report.calibrationSampleCount}) fit temperature T=${report.fittedTemperature}; Batches 07–16 (n=${report.testSampleCount}) remain strictly held out (overlap = ${report.groupOverlapCount}).`,
            '95% Wilson Confidence Intervals quantify statistical uncertainty on finite dock samples.',
            'Baseline comparisons benchmark the calibrated model against Uncalibrated Vision, Rule-Based Wrap & Count heuristics, and Majority-Class baselines.',
          ]}
        />
      )}

      {/* Evaluation Provenance Metadata Strip */}
      <section className="surface-solid rounded-2xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-[#475569]">Model Version</div>
            <div className="font-mono font-bold text-[#0F172A] mt-0.5">
              {report.metadata.modelVersion}
            </div>
          </div>
          <div>
            <div className="text-[#475569]">Evaluation Date &amp; Period</div>
            <div className="font-semibold text-[#0F172A] mt-0.5">
              {report.metadata.evaluationDate} · {report.metadata.reportingPeriod}
            </div>
          </div>
          <div>
            <div className="text-[#475569]">Grouped Hold-Out Sample Size</div>
            <div className="font-mono tabular-nums font-semibold text-[#0F172A] mt-0.5">
              n = {report.testSampleCount} test ({report.testGroupCount} batches) · overlap{' '}
              {report.groupOverlapCount}
            </div>
          </div>
          <div>
            <div className="text-[#475569]">Data Source</div>
            <div className="font-medium text-[#0F172A] mt-0.5">
              {report.metadata.dataSource}
            </div>
          </div>
        </div>
        <div className="mt-3 pt-3 border-t border-[#D6E3F3] flex items-start sm:items-center gap-2 text-xs text-[#0F172A]">
          {report.evaluationStatus === 'Pass' ? (
            <CheckCircle2 className="w-4 h-4 text-[#16B86A] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-[#F2A900] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          )}
          <span>{report.evaluationRationale}</span>
        </div>
      </section>

      {/* Primary KPIs with 95% CIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetricCard
          surface="solid"
          accentTone="purple"
          icon={Target}
          label="Selective Accuracy (Non-Abstained)"
          available={true}
          value={fmtPct(cal.selectiveAccuracy.estimate)}
          subtext={`95% CI: ${fmtPct(cal.selectiveAccuracy.lower)} – ${fmtPct(
            cal.selectiveAccuracy.upper
          )} · Abstention ${fmtPct(cal.abstentionRate)}`}
          valueColorClass="text-[#0E834B]"
        />
        <KpiMetricCard
          surface="solid"
          accentTone="blue"
          icon={ShieldCheck}
          label="Overall Hold-Out Accuracy"
          available={true}
          value={fmtPct(cal.accuracy.estimate)}
          subtext={`95% CI: ${fmtPct(cal.accuracy.lower)} – ${fmtPct(
            cal.accuracy.upper
          )} · Macro F1 ${(cal.macroF1 * 100).toFixed(1)}%`}
        />
        <KpiMetricCard
          surface="solid"
          accentTone="orange"
          icon={Gauge}
          label="Calibration Error (ECE & NLL)"
          available={true}
          value={`${cal.ece}`}
          subtext={`T=${report.fittedTemperature} · NLL ${report.calibrationNllBefore} → ${report.calibrationNllAfter} · Brier ${cal.brierScore}`}
        />
        <KpiMetricCard
          surface="solid"
          accentTone="green"
          icon={ShieldAlert}
          label="False-Pass Damage Escape Rate"
          available={true}
          value={fmtPct(cal.falsePassDamageEscapeRate.estimate)}
          subtext={`95% CI: ${fmtPct(cal.falsePassDamageEscapeRate.lower)} – ${fmtPct(
            cal.falsePassDamageEscapeRate.upper
          )} · Exposure $${cal.estimatedExposurePer100PalletsUsd}/100 pallets`}
          valueColorClass={
            cal.falsePassDamageEscapeRate.estimate === 0
              ? 'text-[#0E834B]'
              : 'text-[#B92D32]'
          }
        />
      </div>

      {/* Baseline Model Comparison */}
      <section className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D6E3F3] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Model vs. Baseline Comparisons (Grouped Hold-Out Split, n={report.testSampleCount})
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Direct comparison against uncalibrated model logits, deterministic wrap/count rules, and majority-class statistical baseline.
            </p>
          </div>
          <TrendingUp className="w-4 h-4 text-[#1D56B8] shrink-0" aria-hidden="true" />
        </div>

        {/* Mobile Stacked Cards */}
        <div className="md:hidden divide-y divide-[#D6E3F3]">
          {[cal, ...report.baselines].map((row, idx) => (
            <div
              key={row.name}
              className={`p-4 space-y-2.5 text-xs ${
                idx === 0 ? 'bg-[#EBF3FF]/60' : 'bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-[#0F172A]">{row.name}</div>
                <div className="font-mono tabular-nums font-bold text-[#0F172A] shrink-0">
                  ${row.estimatedExposurePer100PalletsUsd} / 100
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[13px] font-mono tabular-nums">
                <div>
                  <span className="font-sans text-[#475569] block">Accuracy (95% CI)</span>
                  <span className="font-semibold text-[#0F172A]">
                    {fmtPct(row.accuracy.estimate)} ({fmtPct(row.accuracy.lower)}–{fmtPct(row.accuracy.upper)})
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[#475569] block">Selective Acc.</span>
                  <span className="font-semibold text-[#0F172A]">
                    {fmtPct(row.selectiveAccuracy.estimate)}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[#475569] block">Macro F1 / ECE</span>
                  <span className="text-[#0F172A]">
                    {(row.macroF1 * 100).toFixed(1)}% · ECE {row.ece}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[#475569] block">Escape / Delay</span>
                  <span className="text-[#0F172A]">
                    {fmtPct(row.falsePassDamageEscapeRate.estimate)} / {fmtPct(row.falseHoldDelayRate)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3]">
              <tr>
                <th className="py-2.5 px-5 font-semibold">Model / Baseline</th>
                <th className="py-2.5 px-4 font-semibold">Accuracy (95% CI)</th>
                <th className="py-2.5 px-4 font-semibold">Selective Acc.</th>
                <th className="py-2.5 px-4 font-semibold">Macro F1</th>
                <th className="py-2.5 px-4 font-semibold">ECE</th>
                <th className="py-2.5 px-4 font-semibold">Damage Escape</th>
                <th className="py-2.5 px-4 font-semibold">False-Hold Delay</th>
                <th className="py-2.5 px-5 font-semibold text-right">
                  Est. Cost / 100 Pallets
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D6E3F3]">
              {[cal, ...report.baselines].map((row, idx) => (
                <tr
                  key={row.name}
                  className={idx === 0 ? 'bg-[#EBF3FF]/60 font-medium' : 'hover:bg-[#EFF5FC]/70'}
                >
                  <td className="py-3 px-5 font-semibold text-[#0F172A]">
                    {row.name}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                    {fmtPct(row.accuracy.estimate)}{' '}
                    <span className="text-[#475569] text-[13px]">
                      ({fmtPct(row.accuracy.lower)}–{fmtPct(row.accuracy.upper)})
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A]">
                    {fmtPct(row.selectiveAccuracy.estimate)}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A]">
                    {(row.macroF1 * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A]">
                    {row.ece}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A]">
                    {fmtPct(row.falsePassDamageEscapeRate.estimate)}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A]">
                    {fmtPct(row.falseHoldDelayRate)}
                  </td>
                  <td className="py-3 px-5 font-mono tabular-nums text-right font-bold text-[#0F172A]">
                    ${row.estimatedExposurePer100PalletsUsd}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Robustness Stress Suite */}
      <section className="surface-solid rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D6E3F3] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Robustness &amp; Calibration Stress Suite
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Measures how abstention gating protects selective accuracy under low light, forklift motion blur, and stretch-wrap glare.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#475569]">
            <span className="shrink-0">Filter Scenario</span>
            <select
              value={selectedScenarioFilter}
              onChange={(e) => setSelectedScenarioFilter(e.target.value)}
              className="min-h-[44px] sm:min-h-[36px] rounded-xl border border-[#D6E3F3] bg-white px-3 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
            >
              <option value="all">All Scenarios ({report.robustnessSuite.length})</option>
              {report.robustnessSuite.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.scenarioName}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Mobile Stacked Cards */}
        <div className="md:hidden divide-y divide-[#D6E3F3]">
          {visibleRobustness.map((row) => (
            <div key={row.id} className="p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-[#0F172A]">{row.scenarioName}</div>
                  <div className="text-[13px] text-[#475569] mt-0.5">{row.description}</div>
                </div>
                {renderStatusPill(row.status)}
              </div>
              <div className="grid grid-cols-3 gap-2 text-[13px] font-mono tabular-nums pt-1">
                <div>
                  <span className="font-sans text-[#475569] block">Selective</span>
                  <span className="font-bold text-[#0F172A]">{row.selectiveAccuracyPct}%</span>
                </div>
                <div>
                  <span className="font-sans text-[#475569] block">Abstention</span>
                  <span className="text-[#0F172A]">{row.abstentionRatePct}%</span>
                </div>
                <div>
                  <span className="font-sans text-[#475569] block">Acc / ECE</span>
                  <span className="text-[#0F172A]">{row.accuracyPct}% · {row.ece}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EFF5FC] text-[#475569] border-b border-[#D6E3F3]">
              <tr>
                <th className="py-2.5 px-5 font-semibold">Perturbation Scenario</th>
                <th className="py-2.5 px-4 font-semibold">Accuracy</th>
                <th className="py-2.5 px-4 font-semibold">Selective Acc.</th>
                <th className="py-2.5 px-4 font-semibold">Abstention Rate</th>
                <th className="py-2.5 px-4 font-semibold">Mean Conf.</th>
                <th className="py-2.5 px-4 font-semibold">ECE</th>
                <th className="py-2.5 px-5 font-semibold">Gate Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D6E3F3]">
              {visibleRobustness.map((row) => (
                <tr key={row.id} className="hover:bg-[#EFF5FC]/70">
                  <td className="py-3 px-5">
                    <div className="font-semibold text-[#0F172A]">{row.scenarioName}</div>
                    <div className="text-[13px] text-[#475569]">{row.description}</div>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A]">{row.accuracyPct}%</td>
                  <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#0F172A]">
                    {row.selectiveAccuracyPct}%
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A]">
                    {row.abstentionRatePct}%
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A]">
                    {row.meanCalibratedConfidencePct}%
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A]">{row.ece}</td>
                  <td className="py-3 px-5">{renderStatusPill(row.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Weekly Model Card Preview */}
      <section className="surface-solid rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6E3F3] pb-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#1D56B8]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Weekly Model Card Preview ({report.metadata.reportingPeriod})
            </h3>
          </div>
          <span className="text-xs text-[#475569] tabular-nums">
            Live session AI inspections: {aiAnalyses.length}
          </span>
        </div>
        <pre className="bg-[#EFF5FC] border border-[#D6E3F3] rounded-xl p-4 text-xs font-mono text-[#0F172A] whitespace-pre-wrap overflow-x-auto leading-relaxed">
          {weeklyCardMarkdown}
        </pre>
      </section>
    </div>
  );
};
