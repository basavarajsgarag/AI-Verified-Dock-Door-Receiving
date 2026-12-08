import type { AiConditionStatus } from '../types/receiving.ts';

export interface EvaluationSample {
  id: string;
  shipmentBatchId: string;
  actualLabel: AiConditionStatus;
  rawLogits: Record<AiConditionStatus, number>;
  readableLabelPct: number;
  visibleCartonCount: number;
  expectedCartonCount: number;
  wrapIntact: boolean;
  lightingCondition: 'Bright' | 'Normal' | 'Low Light';
  occlusionLevel: 'None' | 'Partial' | 'Heavy';
}

export const EVALUATION_DATASET_META = {
  datasetName: 'Dock-Door Pallet Visual Inspection Benchmark',
  dataSource:
    'Labeled Dock-Door Receiving Inspection Archive (48 pallets across 16 distinct shipment batches)',
  modelVersion: 'gemini-vision-cal-v1.2.0',
  reportingPeriod: 'Weekly Hold-Out Benchmark',
  evaluationDate: '2026-12-01',
  groupSplitKey: 'shipmentBatchId',
} as const;

interface BatchSeedSpec {
  batchId: string;
  pallets: Array<{
    label: AiConditionStatus;
    logits: Record<AiConditionStatus, number>;
    readableLabelPct: number;
    visibleCartonCount: number;
    expectedCartonCount: number;
    wrapIntact: boolean;
    lightingCondition: 'Bright' | 'Normal' | 'Low Light';
    occlusionLevel: 'None' | 'Partial' | 'Heavy';
  }>;
}

const BATCH_SPECS: BatchSeedSpec[] = [
  // Calibration batches (BATCH-01 .. BATCH-06, 18 samples)
  {
    batchId: 'BATCH-01',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 3.1, 'Attention Required': 0.8, 'Damage / Exception Detected': -1.4, 'Unclear Image': -2.1 },
        readableLabelPct: 92,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 2.9, 'Attention Required': 0.9, 'Damage / Exception Detected': -1.1, 'Unclear Image': -2.0 },
        readableLabelPct: 88,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Attention Required',
        logits: { Pass: 0.7, 'Attention Required': 2.5, 'Damage / Exception Detected': 0.3, 'Unclear Image': -1.4 },
        readableLabelPct: 76,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
    ],
  },
  {
    batchId: 'BATCH-02',
    pallets: [
      {
        label: 'Damage / Exception Detected',
        logits: { Pass: -1.3, 'Attention Required': 0.6, 'Damage / Exception Detected': 3.2, 'Unclear Image': -1.8 },
        readableLabelPct: 84,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: false,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 3.3, 'Attention Required': 0.5, 'Damage / Exception Detected': -1.6, 'Unclear Image': -2.3 },
        readableLabelPct: 95,
        visibleCartonCount: 6,
        expectedCartonCount: 6,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Unclear Image',
        logits: { Pass: 0.4, 'Attention Required': 0.6, 'Damage / Exception Detected': -0.7, 'Unclear Image': 1.2 },
        readableLabelPct: 22,
        visibleCartonCount: 2,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Low Light',
        occlusionLevel: 'Heavy',
      },
    ],
  },
  {
    batchId: 'BATCH-03',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 2.8, 'Attention Required': 0.7, 'Damage / Exception Detected': -1.2, 'Unclear Image': -1.9 },
        readableLabelPct: 86,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Attention Required',
        logits: { Pass: 0.8, 'Attention Required': 2.4, 'Damage / Exception Detected': 0.2, 'Unclear Image': -1.3 },
        readableLabelPct: 68,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
      {
        label: 'Damage / Exception Detected',
        logits: { Pass: -1.1, 'Attention Required': 0.9, 'Damage / Exception Detected': 2.9, 'Unclear Image': -1.6 },
        readableLabelPct: 80,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: false,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
    ],
  },
  {
    batchId: 'BATCH-04',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 3.0, 'Attention Required': 0.6, 'Damage / Exception Detected': -1.5, 'Unclear Image': -2.2 },
        readableLabelPct: 91,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Unclear Image',
        logits: { Pass: 0.5, 'Attention Required': 0.4, 'Damage / Exception Detected': -0.8, 'Unclear Image': 1.1 },
        readableLabelPct: 18,
        visibleCartonCount: 1,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Low Light',
        occlusionLevel: 'Heavy',
      },
      {
        label: 'Pass',
        logits: { Pass: 2.7, 'Attention Required': 0.9, 'Damage / Exception Detected': -1.0, 'Unclear Image': -1.8 },
        readableLabelPct: 83,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
    ],
  },
  {
    batchId: 'BATCH-05',
    pallets: [
      {
        label: 'Damage / Exception Detected',
        logits: { Pass: -1.4, 'Attention Required': 0.7, 'Damage / Exception Detected': 3.0, 'Unclear Image': -1.7 },
        readableLabelPct: 79,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: false,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 3.2, 'Attention Required': 0.5, 'Damage / Exception Detected': -1.5, 'Unclear Image': -2.1 },
        readableLabelPct: 94,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Attention Required',
        logits: { Pass: 0.6, 'Attention Required': 2.6, 'Damage / Exception Detected': 0.4, 'Unclear Image': -1.2 },
        readableLabelPct: 64,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Low Light',
        occlusionLevel: 'Partial',
      },
    ],
  },
  {
    batchId: 'BATCH-06',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 2.9, 'Attention Required': 0.8, 'Damage / Exception Detected': -1.3, 'Unclear Image': -2.0 },
        readableLabelPct: 89,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 2.6, 'Attention Required': 1.0, 'Damage / Exception Detected': -0.9, 'Unclear Image': -1.9 },
        readableLabelPct: 82,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
      {
        label: 'Damage / Exception Detected',
        logits: { Pass: -1.0, 'Attention Required': 0.8, 'Damage / Exception Detected': 2.8, 'Unclear Image': -1.5 },
        readableLabelPct: 77,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: false,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
    ],
  },

  // Hold-out Test batches (BATCH-07 .. BATCH-16, 30 samples)
  {
    batchId: 'BATCH-07',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 3.1, 'Attention Required': 0.7, 'Damage / Exception Detected': -1.5, 'Unclear Image': -2.2 },
        readableLabelPct: 92,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 2.7, 'Attention Required': 0.8, 'Damage / Exception Detected': -1.2, 'Unclear Image': -1.9 },
        readableLabelPct: 84,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
      {
        label: 'Attention Required',
        logits: { Pass: 0.7, 'Attention Required': 2.5, 'Damage / Exception Detected': 0.2, 'Unclear Image': -1.3 },
        readableLabelPct: 62,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
    ],
  },
  {
    batchId: 'BATCH-08',
    pallets: [
      {
        label: 'Damage / Exception Detected',
        logits: { Pass: -1.4, 'Attention Required': 0.7, 'Damage / Exception Detected': 3.1, 'Unclear Image': -1.8 },
        readableLabelPct: 81,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: false,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 3.2, 'Attention Required': 0.6, 'Damage / Exception Detected': -1.6, 'Unclear Image': -2.1 },
        readableLabelPct: 93,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Unclear Image',
        logits: { Pass: 0.3, 'Attention Required': 0.5, 'Damage / Exception Detected': -0.8, 'Unclear Image': 1.2 },
        readableLabelPct: 20,
        visibleCartonCount: 2,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Low Light',
        occlusionLevel: 'Heavy',
      },
    ],
  },
  {
    batchId: 'BATCH-09',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 2.8, 'Attention Required': 0.6, 'Damage / Exception Detected': -1.2, 'Unclear Image': -1.9 },
        readableLabelPct: 87,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Attention Required',
        logits: { Pass: 0.6, 'Attention Required': 2.6, 'Damage / Exception Detected': 0.3, 'Unclear Image': -1.1 },
        readableLabelPct: 58,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Low Light',
        occlusionLevel: 'Partial',
      },
      {
        label: 'Pass',
        logits: { Pass: 3.0, 'Attention Required': 0.5, 'Damage / Exception Detected': -1.4, 'Unclear Image': -2.0 },
        readableLabelPct: 90,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
    ],
  },
  {
    batchId: 'BATCH-10',
    pallets: [
      {
        label: 'Damage / Exception Detected',
        logits: { Pass: -1.2, 'Attention Required': 0.8, 'Damage / Exception Detected': 2.9, 'Unclear Image': -1.6 },
        readableLabelPct: 78,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: false,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 2.9, 'Attention Required': 0.7, 'Damage / Exception Detected': -1.3, 'Unclear Image': -2.0 },
        readableLabelPct: 88,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 2.5, 'Attention Required': 1.0, 'Damage / Exception Detected': -1.0, 'Unclear Image': -1.7 },
        readableLabelPct: 80,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
    ],
  },
  {
    batchId: 'BATCH-11',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 3.3, 'Attention Required': 0.5, 'Damage / Exception Detected': -1.7, 'Unclear Image': -2.3 },
        readableLabelPct: 95,
        visibleCartonCount: 6,
        expectedCartonCount: 6,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Attention Required',
        logits: { Pass: 0.7, 'Attention Required': 2.4, 'Damage / Exception Detected': 0.2, 'Unclear Image': -1.3 },
        readableLabelPct: 65,
        visibleCartonCount: 5,
        expectedCartonCount: 6,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
      {
        label: 'Damage / Exception Detected',
        logits: { Pass: -1.3, 'Attention Required': 0.7, 'Damage / Exception Detected': 3.0, 'Unclear Image': -1.7 },
        readableLabelPct: 75,
        visibleCartonCount: 6,
        expectedCartonCount: 6,
        wrapIntact: false,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
    ],
  },
  {
    batchId: 'BATCH-12',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 2.8, 'Attention Required': 0.8, 'Damage / Exception Detected': -1.2, 'Unclear Image': -1.9 },
        readableLabelPct: 86,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Unclear Image',
        logits: { Pass: 0.4, 'Attention Required': 0.6, 'Damage / Exception Detected': -0.7, 'Unclear Image': 1.1 },
        readableLabelPct: 21,
        visibleCartonCount: 2,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Low Light',
        occlusionLevel: 'Heavy',
      },
      {
        label: 'Pass',
        logits: { Pass: 3.1, 'Attention Required': 0.6, 'Damage / Exception Detected': -1.4, 'Unclear Image': -2.1 },
        readableLabelPct: 91,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
    ],
  },
  {
    batchId: 'BATCH-13',
    pallets: [
      {
        label: 'Attention Required',
        logits: { Pass: 0.8, 'Attention Required': 2.5, 'Damage / Exception Detected': 0.1, 'Unclear Image': -1.2 },
        readableLabelPct: 60,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Low Light',
        occlusionLevel: 'Partial',
      },
      {
        label: 'Pass',
        logits: { Pass: 2.9, 'Attention Required': 0.7, 'Damage / Exception Detected': -1.3, 'Unclear Image': -2.0 },
        readableLabelPct: 89,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
      {
        label: 'Damage / Exception Detected',
        logits: { Pass: -1.1, 'Attention Required': 0.9, 'Damage / Exception Detected': 2.8, 'Unclear Image': -1.5 },
        readableLabelPct: 72,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: false,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
    ],
  },
  {
    batchId: 'BATCH-14',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 3.0, 'Attention Required': 0.6, 'Damage / Exception Detected': -1.4, 'Unclear Image': -2.1 },
        readableLabelPct: 90,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 2.7, 'Attention Required': 0.8, 'Damage / Exception Detected': -1.1, 'Unclear Image': -1.8 },
        readableLabelPct: 83,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
      {
        label: 'Attention Required',
        logits: { Pass: 0.6, 'Attention Required': 2.6, 'Damage / Exception Detected': 0.3, 'Unclear Image': -1.3 },
        readableLabelPct: 67,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
    ],
  },
  {
    batchId: 'BATCH-15',
    pallets: [
      {
        label: 'Damage / Exception Detected',
        logits: { Pass: -1.5, 'Attention Required': 0.6, 'Damage / Exception Detected': 3.2, 'Unclear Image': -1.8 },
        readableLabelPct: 82,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: false,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 3.1, 'Attention Required': 0.7, 'Damage / Exception Detected': -1.4, 'Unclear Image': -2.1 },
        readableLabelPct: 92,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Pass',
        logits: { Pass: 2.8, 'Attention Required': 0.8, 'Damage / Exception Detected': -1.2, 'Unclear Image': -1.9 },
        readableLabelPct: 85,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'None',
      },
    ],
  },
  {
    batchId: 'BATCH-16',
    pallets: [
      {
        label: 'Pass',
        logits: { Pass: 3.2, 'Attention Required': 0.5, 'Damage / Exception Detected': -1.6, 'Unclear Image': -2.2 },
        readableLabelPct: 94,
        visibleCartonCount: 5,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Bright',
        occlusionLevel: 'None',
      },
      {
        label: 'Unclear Image',
        logits: { Pass: 0.4, 'Attention Required': 0.5, 'Damage / Exception Detected': -0.8, 'Unclear Image': 1.2 },
        readableLabelPct: 19,
        visibleCartonCount: 2,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Low Light',
        occlusionLevel: 'Heavy',
      },
      {
        label: 'Attention Required',
        logits: { Pass: 0.7, 'Attention Required': 2.5, 'Damage / Exception Detected': 0.2, 'Unclear Image': -1.3 },
        readableLabelPct: 66,
        visibleCartonCount: 4,
        expectedCartonCount: 5,
        wrapIntact: true,
        lightingCondition: 'Normal',
        occlusionLevel: 'Partial',
      },
    ],
  },
];

export const BENCHMARK_EVALUATION_SAMPLES: EvaluationSample[] = BATCH_SPECS.flatMap(
  (batch, bIdx) =>
    batch.pallets.map((p, pIdx) => ({
      id: `EVAL-${String(bIdx * 3 + pIdx + 1).padStart(3, '0')}`,
      shipmentBatchId: batch.batchId,
      actualLabel: p.label,
      rawLogits: p.logits,
      readableLabelPct: p.readableLabelPct,
      visibleCartonCount: p.visibleCartonCount,
      expectedCartonCount: p.expectedCartonCount,
      wrapIntact: p.wrapIntact,
      lightingCondition: p.lightingCondition,
      occlusionLevel: p.occlusionLevel,
    }))
);

export function splitEvaluationDatasetGrouped(
  dataset: EvaluationSample[] = BENCHMARK_EVALUATION_SAMPLES
): {
  calibrationSplit: EvaluationSample[];
  testSplit: EvaluationSample[];
  calibrationGroups: string[];
  testGroups: string[];
  groupOverlapCount: number;
} {
  const uniqueGroups = Array.from(new Set(dataset.map((s) => s.shipmentBatchId)));
  const calGroupCount = Math.max(1, Math.round(uniqueGroups.length * 0.375));
  const calibrationGroupSet = new Set(uniqueGroups.slice(0, calGroupCount));

  const calibrationSplit = dataset.filter((s) =>
    calibrationGroupSet.has(s.shipmentBatchId)
  );
  const testSplit = dataset.filter(
    (s) => !calibrationGroupSet.has(s.shipmentBatchId)
  );

  const calibrationGroups = Array.from(
    new Set(calibrationSplit.map((s) => s.shipmentBatchId))
  );
  const testGroups = Array.from(new Set(testSplit.map((s) => s.shipmentBatchId)));
  const groupOverlapCount = calibrationGroups.filter((g) =>
    testGroups.includes(g)
  ).length;

  return {
    calibrationSplit,
    testSplit,
    calibrationGroups,
    testGroups,
    groupOverlapCount,
  };
}
