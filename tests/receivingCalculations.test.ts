import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeObjectDetectionMetrics,
  computeOpticalSensorMetrics,
  computeTwoDoorTransitTracking,
  createDemoThreeSensorEvents,
  createDemoTwoDoorEvents,
} from '../src/engine/receivingMetricsEngine';
import {
  deduplicateRfidEvents,
  inferPalletPassage,
  runAiVerificationEngine,
} from '../src/engine/verificationEngine';
import type {
  AsnRecord,
  DoorRfidEvent,
  IrSensorEvent,
  RfidReadEvent,
  VerificationSettings,
} from '../src/types/receiving';

const BASE_SETTINGS: VerificationSettings = {
  operatingMode: 'live',
  apiHost: 'https://example.invalid',
  rfidLatestUrl: 'https://example.invalid/latest',
  rfidHistoryUrl: 'https://example.invalid/history',
  pollingIntervalMs: 3000,
  autoPoll: true,
  dedupWindowSeconds: 15,
  weakRssiThresholdDbm: -68,
  minReadCountThreshold: 3,
  stationaryPersistenceSeconds: 12,
  activeSessionId: '',
  readerId: 'UHF-GATEWAY',
  dockDoorId: 'Dock Door 04',
};

function makeAsn(expectedEpcs: string[]): AsnRecord {
  return {
    id: 'asn-audit-1',
    asnNumber: 'ASN-AUDIT-01',
    supplier: 'Audit Freight Co.',
    shipmentReference: 'BOL-AUDIT-01',
    dockDoor: 'Dock Door 04',
    expectedCartonCount: expectedEpcs.length,
    expectedEpcs,
    cartonDetails: expectedEpcs.map((epc, i) => ({
      epc,
      sku: `SKU-${i + 1}`,
      description: `Carton ${i + 1}`,
      packagingClass: 'Standard Corrugated',
      expectedQty: 1,
    })),
    arrivalStatus: 'In Receiving',
    scheduledArrival: '2026-12-14T10:00:00.000Z',
  };
}

function makeRfidEvent(
  id: string,
  epc: string,
  timestamp: string,
  overrides: Partial<RfidReadEvent> = {}
): RfidReadEvent {
  return {
    id,
    sessionId: 'SESS-1',
    epc,
    timestamp,
    antenna: 1,
    rssiDbm: -48,
    readCount: 3,
    readerId: 'UHF-GATEWAY',
    source: 'Live UHF',
    ...overrides,
  };
}

test('Object detection & Session Capture Rate match exact required audit scenario (5 expected, 3 unique expected, 1 dup, 1 extra, 2 unread, 2-door transit)', () => {
  const expectedEpcs = ['EPC-001', 'EPC-002', 'EPC-003', 'EPC-004', 'EPC-005'];
  const asn = makeAsn(expectedEpcs);

  // 3 unique expected EPCs detected + 1 duplicate read of EPC-001 + 1 unexpected EPC-999
  const rfidEvents: RfidReadEvent[] = [
    makeRfidEvent('ev-1', 'EPC-001', '2026-12-14T10:00:00.000Z', { antenna: 1 }),
    makeRfidEvent('ev-2-dup', 'EPC-001', '2026-12-14T10:00:02.000Z', { antenna: 2 }),
    makeRfidEvent('ev-3', 'EPC-002', '2026-12-14T10:00:01.000Z', { antenna: 1 }),
    makeRfidEvent('ev-4', 'EPC-003', '2026-12-14T10:00:01.500Z', {
      antenna: 3,
      rssiDbm: -72, // Weak signal -> Verify Required in matrix, still counts as detected EPC
    }),
    makeRfidEvent('ev-5-extra', 'EPC-999', '2026-12-14T10:00:03.000Z', { antenna: 2 }),
  ];

  const metrics = computeObjectDetectionMetrics(asn, rfidEvents, BASE_SETTINGS);

  assert.equal(metrics.totalExpected, 5);
  assert.equal(metrics.uniqueExpectedDetected, 3);
  assert.equal(metrics.unreadExpected, 2);
  assert.equal(metrics.extraEpcs, 1);
  assert.equal(metrics.duplicateReads, 1);
  assert.equal(metrics.withinWindowDuplicateReads, 1);
  assert.equal(metrics.detectionRatePct, 60);
  // Duplicate read does NOT count as an extra carton: 3 expected + 1 extra = 4 distinct RFID tags total
  assert.equal(metrics.uniqueDetectedEpcs, 4);
  assert.equal(metrics.rawEventCount, 5);

  // Ensure windowed deduplication agrees
  const dedup = deduplicateRfidEvents(rfidEvents, BASE_SETTINGS.dedupWindowSeconds);
  assert.equal(dedup.duplicateCount, 1);
  assert.equal(dedup.deduplicatedEvents.length, 4);

  // Ensure verification engine produces 1 entry per EPC (5 expected + 1 extra = 6 rows, NOT 7)
  const verification = runAiVerificationEngine(asn, rfidEvents, [], BASE_SETTINGS, {
    operatingMode: 'live',
    sensorsSupported: false,
  });
  assert.equal(verification.analyses.length, 6);
  assert.equal(
    verification.analyses.filter((a) => a.expectedInAsn && a.status === 'Not Observed')
      .length,
    2
  );

  // Two matching dock-door events with known timestamps (4,250 ms = 4.25s transit time)
  const doorEvents: DoorRfidEvent[] = [
    {
      id: 'd1-1',
      epc: 'EPC-001',
      dockDoor: 'Dock Door 1',
      timestamp: '2026-12-14T10:00:00.000Z',
    },
    {
      id: 'd2-1',
      epc: 'EPC-001',
      dockDoor: 'Dock Door 2',
      timestamp: '2026-12-14T10:00:04.250Z',
    },
  ];
  const twoDoor = computeTwoDoorTransitTracking(doorEvents, expectedEpcs);
  assert.equal(twoDoor.matchedCount, 1);
  assert.equal(twoDoor.records[0].status, 'Matched');
  assert.equal(twoDoor.records[0].transitTimeMs, 4250);
  assert.equal(twoDoor.records[0].transitTimeSeconds, 4.25);
  assert.equal(twoDoor.records[0].transitTimeFormatted, '4.25 s');
});

test('Three optical sensor calculations track IR-1/IR-2/IR-3 events, timestamps, IN/OUT direction, and never count 3 triggers as 3 cartons', () => {
  const inbound3SensorEvents: IrSensorEvent[] = [
    {
      id: 's1-int',
      sensorId: 'IR-1',
      sensorLabel: 'Outer Yard Gate',
      state: 'Interrupted',
      timestamp: '2026-12-14T10:00:00.000Z',
      transitSequenceId: 'SEQ-3IR-IN',
      source: 'Test IR',
    },
    {
      id: 's2-int',
      sensorId: 'IR-2',
      sensorLabel: 'Portal Mid Beam',
      state: 'Interrupted',
      timestamp: '2026-12-14T10:00:01.200Z',
      transitSequenceId: 'SEQ-3IR-IN',
      source: 'Test IR',
    },
    {
      id: 's3-int',
      sensorId: 'IR-3',
      sensorLabel: 'Inner Dock Gate',
      state: 'Interrupted',
      timestamp: '2026-12-14T10:00:02.400Z',
      transitSequenceId: 'SEQ-3IR-IN',
      source: 'Test IR',
    },
    {
      id: 's1-clr',
      sensorId: 'IR-1',
      sensorLabel: 'Outer Yard Gate',
      state: 'Cleared',
      timestamp: '2026-12-14T10:00:03.000Z',
      transitSequenceId: 'SEQ-3IR-IN',
      source: 'Test IR',
    },
    {
      id: 's2-clr',
      sensorId: 'IR-2',
      sensorLabel: 'Portal Mid Beam',
      state: 'Cleared',
      timestamp: '2026-12-14T10:00:04.000Z',
      transitSequenceId: 'SEQ-3IR-IN',
      source: 'Test IR',
    },
    {
      id: 's3-clr',
      sensorId: 'IR-3',
      sensorLabel: 'Inner Dock Gate',
      state: 'Cleared',
      timestamp: '2026-12-14T10:00:05.000Z',
      transitSequenceId: 'SEQ-3IR-IN',
      source: 'Test IR',
    },
  ];

  // Single carton RFID tag observed during this 3-sensor trigger sequence
  const inboundMetrics = computeOpticalSensorMetrics(inbound3SensorEvents, 1);
  assert.equal(inboundMetrics.isThreeSensorActive, true);
  assert.equal(inboundMetrics.movementDirection, 'IN');
  assert.deepEqual(inboundMetrics.activationSequence, ['IR-1', 'IR-2', 'IR-3']);
  assert.equal(inboundMetrics.activationSequenceLabel, 'IR-1 → IR-2 → IR-3');
  assert.equal(inboundMetrics.totalInterruptions, 3);
  assert.equal(inboundMetrics.passageCount, 1);
  assert.equal(inboundMetrics.uniqueCartonCount, 1);
  assert.equal(inboundMetrics.sensors['IR-1'].firstInterruptedAt, '2026-12-14T10:00:00.000Z');
  assert.equal(inboundMetrics.sensors['IR-2'].firstInterruptedAt, '2026-12-14T10:00:01.200Z');
  assert.equal(inboundMetrics.sensors['IR-3'].firstInterruptedAt, '2026-12-14T10:00:02.400Z');

  const inboundPassage = inferPalletPassage(inbound3SensorEvents);
  assert.equal(inboundPassage.direction, 'Inbound');
  assert.equal(inboundPassage.status, 'Passage Confirmed');

  // Outbound 3-sensor sequence (IR-3 -> IR-2 -> IR-1)
  const outbound3SensorEvents = createDemoThreeSensorEvents('OUT');
  const outboundMetrics = computeOpticalSensorMetrics(outbound3SensorEvents, 2);
  assert.equal(outboundMetrics.movementDirection, 'OUT');
  assert.deepEqual(outboundMetrics.activationSequence, ['IR-3', 'IR-2', 'IR-1']);
  assert.equal(outboundMetrics.uniqueCartonCount, 2);
  assert.equal(inferPalletPassage(outbound3SensorEvents).direction, 'Outbound / Reverse');

  // Out-of-order 3-sensor sequence -> Indeterminate
  const scrambledEvents: IrSensorEvent[] = [
    { ...inbound3SensorEvents[0], transitSequenceId: 'SEQ-MIX' },
    { ...inbound3SensorEvents[2], transitSequenceId: 'SEQ-MIX', timestamp: '2026-12-14T10:00:01.000Z' },
    { ...inbound3SensorEvents[1], transitSequenceId: 'SEQ-MIX', timestamp: '2026-12-14T10:00:02.000Z' },
  ];
  const scrambledMetrics = computeOpticalSensorMetrics(scrambledEvents, 1);
  assert.equal(scrambledMetrics.movementDirection, 'Indeterminate');
  assert.equal(inferPalletPassage(scrambledEvents).direction, 'Indeterminate');
});

test('Two dock-door tracking handles duplicate events, missing door events, unmatched EPCs, and invalid timestamp sequences', () => {
  const expectedEpcs = ['EPC-A', 'EPC-B', 'EPC-C', 'EPC-D'];
  const events: DoorRfidEvent[] = [
    // EPC-A: matched with duplicate at Door 1 and duplicate at Door 2 (earliest timestamps used: 10:00:00 -> 10:00:05 = 5000ms)
    { id: '1', epc: 'EPC-A', dockDoor: 'Dock Door 1', timestamp: '2026-12-14T10:00:00.000Z' },
    { id: '2', epc: 'EPC-A', dockDoor: 'Dock Door 1', timestamp: '2026-12-14T10:00:01.000Z' },
    { id: '3', epc: 'EPC-A', dockDoor: 'Dock Door 2', timestamp: '2026-12-14T10:00:05.000Z' },
    { id: '4', epc: 'EPC-A', dockDoor: 'Dock Door 2', timestamp: '2026-12-14T10:00:06.000Z' },

    // EPC-B: Missing Door 2
    { id: '5', epc: 'EPC-B', dockDoor: 'Dock Door 1', timestamp: '2026-12-14T10:01:00.000Z' },

    // EPC-C: Missing Door 1
    { id: '6', epc: 'EPC-C', dockDoor: 'Dock Door 2', timestamp: '2026-12-14T10:02:00.000Z' },

    // EPC-D: Invalid reversed timestamp sequence (Door 2 < Door 1)
    { id: '7', epc: 'EPC-D', dockDoor: 'Dock Door 1', timestamp: '2026-12-14T10:03:10.000Z' },
    { id: '8', epc: 'EPC-D', dockDoor: 'Dock Door 2', timestamp: '2026-12-14T10:03:02.000Z' },

    // EPC-BAD-TS: Malformed timestamp
    { id: '9', epc: 'EPC-BAD-TS', dockDoor: 'Dock Door 1', timestamp: 'not-a-timestamp' },
    { id: '10', epc: 'EPC-BAD-TS', dockDoor: 'Dock Door 2', timestamp: '2026-12-14T10:04:00.000Z' },

    // EPC-EXTRA: Unmatched against ASN
    { id: '11', epc: 'EPC-EXTRA', dockDoor: 'Dock Door 1', timestamp: '2026-12-14T10:05:00.000Z' },
    { id: '12', epc: 'EPC-EXTRA', dockDoor: 'Dock Door 2', timestamp: '2026-12-14T10:05:03.000Z' },
  ];

  const res = computeTwoDoorTransitTracking(events, expectedEpcs);
  assert.equal(res.matchedCount, 1);
  assert.equal(res.missingDoor2Count, 1);
  assert.equal(res.missingDoor1Count, 1);
  assert.equal(res.invalidSequenceCount, 2); // EPC-D and EPC-BAD-TS
  assert.equal(res.unmatchedCount, 1); // EPC-EXTRA
  assert.equal(res.duplicateEventsIgnored, 2); // 1 dup Door 1 + 1 dup Door 2 on EPC-A
  assert.equal(res.avgTransitTimeMs, 5000);

  const recA = res.records.find((r) => r.epc === 'EPC-A');
  assert.equal(recA?.status, 'Matched');
  assert.equal(recA?.transitTimeMs, 5000);
  assert.equal(recA?.duplicateEventsIgnored, 2);

  const recB = res.records.find((r) => r.epc === 'EPC-B');
  assert.equal(recB?.status, 'Missing Door 2');
  assert.equal(recB?.transitTimeMs, null);

  const recC = res.records.find((r) => r.epc === 'EPC-C');
  assert.equal(recC?.status, 'Missing Door 1');
  assert.equal(recC?.transitTimeMs, null);

  const recD = res.records.find((r) => r.epc === 'EPC-D');
  assert.equal(recD?.status, 'Invalid Sequence');
  assert.equal(recD?.transitTimeMs, null);

  const recExtra = res.records.find((r) => r.epc === 'EPC-EXTRA');
  assert.equal(recExtra?.status, 'Unmatched');
  assert.equal(recExtra?.expectedInAsn, false);

  // Demo simulation helper clearly marks isSimulated
  const demoEvents = createDemoTwoDoorEvents(expectedEpcs);
  assert.ok(demoEvents.every((e) => e.isSimulated === true));
  const demoSummary = computeTwoDoorTransitTracking(demoEvents, expectedEpcs);
  assert.equal(demoSummary.isSimulatedData, true);
  assert.equal(demoSummary.matchedCount, 2);
});
