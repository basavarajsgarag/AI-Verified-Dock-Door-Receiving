import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BENCHMARK_EVALUATION_SAMPLES,
  splitEvaluationDatasetGrouped,
} from '../src/engine/evaluationDataset';
import {
  buildCalibratedResultFromModelSignals,
  calibratePrediction,
  fitOptimalTemperature,
  softmaxFromLogits,
  validateProbabilityMap,
} from '../src/engine/aiCalibration';
import {
  buildWeeklyModelCardMarkdown,
  computeWilsonCi95,
  evaluateAiModelPerformance,
} from '../src/engine/modelEvaluation';

test('softmaxFromLogits & validateProbabilityMap enforce [0, 1] bounds and sum = 1.0', () => {
  const sampleLogits = {
    Pass: 2.8,
    'Attention Required': 0.9,
    'Damage / Exception Detected': -1.2,
    'Unclear Image': -2.1,
  };

  for (const temp of [0.5, 1.0, 1.8, 3.0]) {
    const probs = softmaxFromLogits(sampleLogits, temp);
    const check = validateProbabilityMap(probs);
    assert.equal(check.valid, true, check.errors.join('; '));
    assert.ok(Math.abs(check.sum - 1) < 1e-6);
    for (const val of Object.values(probs)) {
      assert.ok(val >= 0 && val <= 1);
    }
  }

  // Corrupted/invalid probability maps are rejected cleanly
  const badSum = validateProbabilityMap({
    Pass: 0.7,
    'Attention Required': 0.7,
    'Damage / Exception Detected': 0.1,
    'Unclear Image': 0.1,
  });
  assert.equal(badSum.valid, false);
});

test('Calibrated model predictions are deterministic and honor abstention/missing-signal rules', () => {
  const params = {
    conditionStatus: 'Pass' as const,
    avgLogprob: -0.14,
    topLogprobsGap: 1.4,
    visibleCartonEstimate: 5,
    expectedCartonCount: 5,
    palletWrapStatus: 'Intact tight stretch wrap',
    visibleIdentifiersCount: 2,
    findings: [],
    temperature: 1.15,
  };

  const runA = buildCalibratedResultFromModelSignals(params);
  const runB = buildCalibratedResultFromModelSignals(params);
  assert.deepEqual(runA, runB);
  assert.equal(runA.abstained, false);
  assert.equal(runA.confidenceCategory, 'High');
  assert.equal(runA.confidenceSource, 'Token Logprobs (Temperature-Calibrated)');

  // Missing avgLogprob + low visibility / unclear image triggers safe fallback + abstention
  const unclearRun = buildCalibratedResultFromModelSignals({
    conditionStatus: 'Unclear Image',
    avgLogprob: undefined,
    topLogprobsGap: undefined,
    visibleCartonEstimate: 0,
    expectedCartonCount: 5,
    palletWrapStatus: 'Unknown',
    visibleIdentifiersCount: 0,
    findings: [{ severity: 'Warning', category: 'Blur' }],
    temperature: 1.15,
  });

  assert.equal(unclearRun.confidenceSource, 'Structured Logit Calibration');
  assert.equal(unclearRun.abstained, true);
  assert.equal(unclearRun.confidenceCategory, 'Needs Check');
  assert.ok(unclearRun.abstentionReason);

  // Ambiguous near-tie logits trigger margin abstention even without explicit Unclear label
  const tieCal = calibratePrediction({
    rawLogits: {
      Pass: 1.05,
      'Attention Required': 1.0,
      'Damage / Exception Detected': -1.0,
      'Unclear Image': -1.5,
    },
    temperature: 1.0,
  });
  assert.equal(tieCal.abstained, true);
  assert.equal(tieCal.confidenceCategory, 'Needs Check');
});

test('Grouped dataset splits prevent shipment batch leakage and improve NLL calibration', () => {
  const split = splitEvaluationDatasetGrouped(BENCHMARK_EVALUATION_SAMPLES);
  assert.ok(split.calibrationSplit.length > 0);
  assert.ok(split.testSplit.length > 0);
  assert.equal(
    split.calibrationSplit.length + split.testSplit.length,
    BENCHMARK_EVALUATION_SAMPLES.length
  );
  assert.equal(split.groupOverlapCount, 0);

  const calGroups = new Set(split.calibrationSplit.map((s) => s.shipmentBatchId));
  const testGroups = new Set(split.testSplit.map((s) => s.shipmentBatchId));
  for (const g of calGroups) {
    assert.equal(testGroups.has(g), false, `Leaky group ${g} appeared in both splits`);
  }

  const fit = fitOptimalTemperature(
    split.calibrationSplit.map((s) => ({
      rawLogits: s.rawLogits,
      actualLabel: s.actualLabel,
    }))
  );
  assert.ok(fit.temperature >= 0.3 && fit.temperature <= 4.0);
  assert.ok(fit.calibratedNll <= fit.rawNll + 1e-6);
});

test('evaluateAiModelPerformance computes Wilson 95% CIs, baselines, business exposure, and model card', () => {
  const report = evaluateAiModelPerformance(BENCHMARK_EVALUATION_SAMPLES);
  assert.equal(report.groupOverlapCount, 0);
  assert.equal(report.baselines.length, 3);
  assert.equal(report.robustnessSuite.length, 4);

  const ci = report.calibratedModel.selectiveAccuracy;
  assert.ok(ci.lower >= 0 && ci.lower <= ci.estimate && ci.estimate <= ci.upper && ci.upper <= 1);

  const wilsonZero = computeWilsonCi95(0, 0);
  assert.deepEqual(wilsonZero, { estimate: 0, lower: 0, upper: 0 });

  const markdown = buildWeeklyModelCardMarkdown(report, {
    liveInspectionsCount: 4,
    overrideCount: 1,
    overrideRatePct: 25,
  });
  assert.match(markdown, /Weekly AI Model Card/);
  assert.match(markdown, /False-Pass Damage Escape Rate/);
  assert.match(markdown, /25% override rate/);
});
