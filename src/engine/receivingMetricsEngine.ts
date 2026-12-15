import {
  AsnRecord,
  DoorRfidEvent,
  IrSensorEvent,
  IrSensorId,
  ObjectDetectionMetrics,
  OpticalMovementDirection,
  OpticalSensorChannelSummary,
  OpticalSensorMetrics,
  RfidReadEvent,
  TwoDoorTrackingSummary,
  TwoDoorTransitRecord,
  TwoDoorTransitStatus,
  VerificationSettings,
} from '../types/receiving';
import { deduplicateRfidEvents } from './verificationEngine';

function normalizeEpc(epc: string): string {
  return String(epc || '').trim().toUpperCase();
}

export function formatDurationMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  if (ms < 0) return 'Invalid (< 0 ms)';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(2)} s`;
  const mins = Math.floor(totalSec / 60);
  const remSec = totalSec - mins * 60;
  return `${mins}m ${remSec.toFixed(2)}s`;
}

/**
 * Computes canonical Object Detection & ASN Reconciliation metrics.
 * - Detection Rate = (Unique Expected EPCs Detected / Total Expected EPCs) × 100
 * - Unread = Total Expected EPCs - Unique Expected EPCs Detected
 * - Duplicate EPC reads are tracked separately and never counted as extra cartons.
 */
export function computeObjectDetectionMetrics(
  asn: AsnRecord | undefined,
  rfidEvents: RfidReadEvent[],
  settings?: Pick<VerificationSettings, 'activeSessionId' | 'dedupWindowSeconds'>
): ObjectDetectionMetrics {
  const activeSession = settings?.activeSessionId?.trim() || '';
  const sessionEvents = activeSession
    ? rfidEvents.filter((e) => !e.sessionId || e.sessionId === activeSession)
    : rfidEvents;

  const expectedEpcList: string[] = [];
  const expectedSet = new Set<string>();
  if (asn) {
    for (const rawEpc of asn.expectedEpcs) {
      const norm = normalizeEpc(rawEpc);
      if (norm && !expectedSet.has(norm)) {
        expectedSet.add(norm);
        expectedEpcList.push(norm);
      }
    }
  }

  const totalExpected = asn
    ? asn.expectedCartonCount > 0
      ? asn.expectedCartonCount
      : expectedEpcList.length
    : 0;

  const detectedEpcSet = new Set<string>();
  let totalHardwareReadBursts = 0;

  for (const ev of sessionEvents) {
    const norm = normalizeEpc(ev.epc);
    if (!norm) continue;
    detectedEpcSet.add(norm);
    totalHardwareReadBursts += Math.max(1, Number(ev.readCount) || 1);
  }

  const detectedExpectedEpcs: string[] = [];
  const extraEpcList: string[] = [];

  for (const epc of detectedEpcSet) {
    if (expectedSet.has(epc)) {
      detectedExpectedEpcs.push(epc);
    } else {
      extraEpcList.push(epc);
    }
  }

  const unreadExpectedEpcs = expectedEpcList.filter((epc) => !detectedEpcSet.has(epc));

  const uniqueDetectedEpcs = detectedEpcSet.size;
  const uniqueExpectedDetected = detectedExpectedEpcs.length;
  const unreadExpected = Math.max(0, totalExpected - uniqueExpectedDetected);
  const extraEpcs = extraEpcList.length;

  // Duplicate RFID read events (beyond the first detection event per unique EPC)
  const validEventCount = sessionEvents.filter((ev) => Boolean(normalizeEpc(ev.epc))).length;
  const duplicateReads = Math.max(0, validEventCount - uniqueDetectedEpcs);

  const dedupResult = deduplicateRfidEvents(
    sessionEvents,
    settings?.dedupWindowSeconds ?? 15
  );

  const detectionRatePct =
    totalExpected > 0
      ? Math.round((uniqueExpectedDetected / totalExpected) * 1000) / 10
      : 0;

  return {
    totalExpected,
    uniqueDetectedEpcs,
    uniqueExpectedDetected,
    unreadExpected,
    extraEpcs,
    duplicateReads,
    withinWindowDuplicateReads: dedupResult.duplicateCount,
    detectionRatePct,
    rawEventCount: validEventCount,
    totalHardwareReadBursts,
    detectedExpectedEpcs,
    unreadExpectedEpcs,
    extraEpcList,
  };
}

const DEFAULT_SENSOR_LABELS: Record<IrSensorId, string> = {
  'IR-1': 'Outer Yard Gate (Sensor 1)',
  'IR-2': 'Portal Mid Beam (Sensor 2)',
  'IR-3': 'Inner Dock Gate (Sensor 3)',
};

/**
 * Computes Three Optical Sensor (IR-1, IR-2, IR-3) detection metrics, activation sequence,
 * IN/OUT movement direction, and ensures 3 sensor triggers are NOT counted as 3 cartons.
 */
export function computeOpticalSensorMetrics(
  irEvents: IrSensorEvent[],
  uniqueCartonCountFromRfid: number
): OpticalSensorMetrics {
  const sorted = [...irEvents].sort((a, b) => {
    const ta = new Date(a.timestamp).getTime();
    const tb = new Date(b.timestamp).getTime();
    if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
    if (Number.isNaN(ta)) return 1;
    if (Number.isNaN(tb)) return -1;
    return ta - tb;
  });

  const makeEmptyChannel = (sensorId: IrSensorId): OpticalSensorChannelSummary => ({
    sensorId,
    sensorLabel: DEFAULT_SENSOR_LABELS[sensorId],
    totalEvents: 0,
    interruptedCount: 0,
    clearedCount: 0,
    firstInterruptedAt: null,
    lastInterruptedAt: null,
    lastClearedAt: null,
    lastEventAt: null,
    currentState: 'No Data',
    interruptionTimestamps: [],
  });

  const sensors: Record<IrSensorId, OpticalSensorChannelSummary> = {
    'IR-1': makeEmptyChannel('IR-1'),
    'IR-2': makeEmptyChannel('IR-2'),
    'IR-3': makeEmptyChannel('IR-3'),
  };

  let totalInterruptions = 0;
  const sequenceIdsWithInterruption = new Set<string>();

  for (const ev of sorted) {
    const channel = sensors[ev.sensorId];
    if (!channel) continue;

    if (ev.sensorLabel?.trim()) {
      channel.sensorLabel = ev.sensorLabel.trim();
    }
    channel.totalEvents += 1;
    channel.lastEventAt = ev.timestamp;
    channel.currentState = ev.state;

    if (ev.state === 'Interrupted') {
      totalInterruptions += 1;
      channel.interruptedCount += 1;
      channel.interruptionTimestamps.push(ev.timestamp);
      if (!channel.firstInterruptedAt) {
        channel.firstInterruptedAt = ev.timestamp;
      }
      channel.lastInterruptedAt = ev.timestamp;
      sequenceIdsWithInterruption.add(ev.transitSequenceId || 'default-seq');
    } else if (ev.state === 'Cleared') {
      channel.clearedCount += 1;
      channel.lastClearedAt = ev.timestamp;
    }
  }

  const isThreeSensorActive = sorted.some((e) => e.sensorId === 'IR-3');

  let latestSequenceId: string | null = null;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].state === 'Interrupted') {
      latestSequenceId = sorted[i].transitSequenceId;
      break;
    }
  }
  if (!latestSequenceId && sorted.length > 0) {
    latestSequenceId = sorted[sorted.length - 1].transitSequenceId;
  }

  const latestSeqEvents = latestSequenceId
    ? sorted.filter((e) => e.transitSequenceId === latestSequenceId)
    : [];

  const activationSequence: IrSensorId[] = [];
  for (const ev of latestSeqEvents) {
    if (ev.state === 'Interrupted' && !activationSequence.includes(ev.sensorId)) {
      activationSequence.push(ev.sensorId);
    }
  }

  const seqKey = activationSequence.join('->');
  let movementDirection: OpticalMovementDirection = 'Idle';
  let sequenceNote = 'No optical sensor interruptions recorded.';

  if (activationSequence.length > 0) {
    const seqUsesIr3 = isThreeSensorActive || latestSeqEvents.some((e) => e.sensorId === 'IR-3');
    if (seqUsesIr3) {
      if (seqKey === 'IR-1->IR-2->IR-3') {
        movementDirection = 'IN';
        sequenceNote = '3-sensor sequence IR-1 → IR-2 → IR-3 indicates INBOUND movement.';
      } else if (seqKey === 'IR-3->IR-2->IR-1') {
        movementDirection = 'OUT';
        sequenceNote = '3-sensor sequence IR-3 → IR-2 → IR-1 indicates OUTBOUND movement.';
      } else {
        movementDirection = 'Indeterminate';
        sequenceNote = `Incomplete or out-of-order 3-sensor sequence (${activationSequence.join(' → ')}).`;
      }
    } else {
      if (seqKey === 'IR-1->IR-2') {
        movementDirection = 'IN';
        sequenceNote = '2-sensor sequence IR-1 → IR-2 indicates INBOUND movement.';
      } else if (seqKey === 'IR-2->IR-1') {
        movementDirection = 'OUT';
        sequenceNote = '2-sensor sequence IR-2 → IR-1 indicates OUTBOUND movement.';
      } else {
        movementDirection = 'Indeterminate';
        sequenceNote = `Awaiting full optical gate sequence (${activationSequence.join(' → ')}).`;
      }
    }
  }

  const sensorList: OpticalSensorChannelSummary[] = [
    sensors['IR-1'],
    sensors['IR-2'],
    sensors['IR-3'],
  ];

  return {
    sensors,
    sensorList,
    activationSequence,
    activationSequenceLabel:
      activationSequence.length > 0 ? activationSequence.join(' → ') : 'None',
    movementDirection,
    totalSensorEvents: sorted.length,
    totalInterruptions,
    passageCount: sequenceIdsWithInterruption.size,
    uniqueCartonCount: Math.max(0, Math.round(uniqueCartonCountFromRfid)),
    isThreeSensorActive,
    latestSequenceId,
    sequenceNote,
  };
}

function normalizeDockDoor(rawDoor: string): 'door1' | 'door2' | 'unknown' {
  const s = String(rawDoor || '').trim().toLowerCase();
  if (!s) return 'unknown';
  if (
    s === '1' ||
    s === 'door 1' ||
    s === 'door-1' ||
    s === 'dock 1' ||
    s === 'dock door 1' ||
    s === 'dock door 01' ||
    s === 'dock-1' ||
    /\bdoor\s*0?1\b/.test(s)
  ) {
    return 'door1';
  }
  if (
    s === '2' ||
    s === 'door 2' ||
    s === 'door-2' ||
    s === 'dock 2' ||
    s === 'dock door 2' ||
    s === 'dock door 02' ||
    s === 'dock-2' ||
    /\bdoor\s*0?2\b/.test(s)
  ) {
    return 'door2';
  }
  return 'unknown';
}

interface DoorAccumulator {
  valid: Array<{ ms: number; iso: string }>;
  invalidCount: number;
  rawCount: number;
}

/**
 * Matches identical EPCs across Dock Door 1 and Dock Door 2 and computes
 * Transit Time = Dock Door 2 Timestamp - Dock Door 1 Timestamp.
 * Handles duplicate events, missing door events, unmatched EPCs, and invalid timestamp sequences.
 */
export function computeTwoDoorTransitTracking(
  events: DoorRfidEvent[],
  expectedEpcs?: string[]
): TwoDoorTrackingSummary {
  const expectedSet = new Set<string>(
    (expectedEpcs || []).map(normalizeEpc).filter(Boolean)
  );
  const hasExpectedFilter = expectedSet.size > 0;

  const byEpc = new Map<
    string,
    { door1: DoorAccumulator; door2: DoorAccumulator; unknownDoorCount: number }
  >();

  let isSimulatedData = false;

  for (const ev of events) {
    if (ev.isSimulated) isSimulatedData = true;
    const epc = normalizeEpc(ev.epc);
    if (!epc) continue;

    if (!byEpc.has(epc)) {
      byEpc.set(epc, {
        door1: { valid: [], invalidCount: 0, rawCount: 0 },
        door2: { valid: [], invalidCount: 0, rawCount: 0 },
        unknownDoorCount: 0,
      });
    }
    const bucket = byEpc.get(epc)!;
    const door = normalizeDockDoor(ev.dockDoor);
    if (door === 'unknown') {
      bucket.unknownDoorCount += 1;
      continue;
    }

    const acc = door === 'door1' ? bucket.door1 : bucket.door2;
    acc.rawCount += 1;
    const ms = Date.parse(ev.timestamp);
    if (Number.isNaN(ms)) {
      acc.invalidCount += 1;
    } else {
      acc.valid.push({ ms, iso: new Date(ms).toISOString() });
    }
  }

  const records: TwoDoorTransitRecord[] = [];
  let matchedCount = 0;
  let missingDoor1Count = 0;
  let missingDoor2Count = 0;
  let unmatchedCount = 0;
  let invalidSequenceCount = 0;
  let totalDuplicatesIgnored = 0;
  let totalValidTransitMs = 0;

  for (const [epc, bucket] of byEpc.entries()) {
    bucket.door1.valid.sort((a, b) => a.ms - b.ms);
    bucket.door2.valid.sort((a, b) => a.ms - b.ms);

    const door1First = bucket.door1.valid[0] || null;
    const door2First = bucket.door2.valid[0] || null;

    const d1Dup = Math.max(0, bucket.door1.valid.length - 1);
    const d2Dup = Math.max(0, bucket.door2.valid.length - 1);
    const duplicateEventsIgnored = d1Dup + d2Dup;
    totalDuplicatesIgnored += duplicateEventsIgnored;

    const expectedInAsn = hasExpectedFilter ? expectedSet.has(epc) : true;
    const hasMalformedOnlyOnDoor =
      (bucket.door1.rawCount > 0 && !door1First) ||
      (bucket.door2.rawCount > 0 && !door2First);

    let status: TwoDoorTransitStatus;
    let transitTimeMs: number | null = null;
    let note = '';

    if (bucket.unknownDoorCount > 0 && !door1First && !door2First) {
      status = 'Unmatched';
      unmatchedCount += 1;
      note = 'Event specifies an unrecognized dock door identifier.';
    } else if (hasMalformedOnlyOnDoor) {
      status = 'Invalid Sequence';
      invalidSequenceCount += 1;
      note = 'Malformed or unparseable timestamp received for EPC.';
    } else if (door1First && door2First) {
      const diff = door2First.ms - door1First.ms;
      if (diff < 0) {
        status = 'Invalid Sequence';
        invalidSequenceCount += 1;
        note = `Door 2 timestamp (${door2First.iso}) precedes Door 1 (${door1First.iso}) by ${Math.abs(
          diff
        )} ms.`;
      } else if (hasExpectedFilter && !expectedInAsn) {
        status = 'Unmatched';
        unmatchedCount += 1;
        transitTimeMs = diff;
        note = 'Observed at both doors, but EPC is not listed in the active ASN manifest.';
      } else {
        status = 'Matched';
        matchedCount += 1;
        transitTimeMs = diff;
        totalValidTransitMs += diff;
        note =
          duplicateEventsIgnored > 0
            ? `Matched across Door 1 → Door 2 (${duplicateEventsIgnored} duplicate read(s) ignored).`
            : 'Matched cleanly across Door 1 → Door 2.';
      }
    } else if (hasExpectedFilter && !expectedInAsn) {
      status = 'Unmatched';
      unmatchedCount += 1;
      note = 'Unexpected EPC not listed in ASN and missing counterpart door read.';
    } else if (door1First && !door2First) {
      status = 'Missing Door 2';
      missingDoor2Count += 1;
      note = 'Read at Dock Door 1, awaiting or missing Dock Door 2 detection.';
    } else {
      status = 'Missing Door 1';
      missingDoor1Count += 1;
      note = 'Read at Dock Door 2 with no prior Dock Door 1 detection.';
    }

    records.push({
      epc,
      expectedInAsn,
      door1Timestamp: door1First ? door1First.iso : null,
      door2Timestamp: door2First ? door2First.iso : null,
      door1ReadCount: bucket.door1.rawCount,
      door2ReadCount: bucket.door2.rawCount,
      duplicateEventsIgnored,
      transitTimeMs,
      transitTimeSeconds:
        transitTimeMs !== null ? Math.round((transitTimeMs / 1000) * 1000) / 1000 : null,
      transitTimeFormatted:
        status === 'Invalid Sequence' ? 'Invalid sequence' : formatDurationMs(transitTimeMs),
      status,
      note,
    });
  }

  const avgTransitTimeMs =
    matchedCount > 0 ? Math.round(totalValidTransitMs / matchedCount) : null;
  const avgTransitTimeSeconds =
    avgTransitTimeMs !== null ? Math.round((avgTransitTimeMs / 1000) * 1000) / 1000 : null;

  return {
    records,
    matchedCount,
    missingDoor1Count,
    missingDoor2Count,
    unmatchedCount,
    invalidSequenceCount,
    duplicateEventsIgnored: totalDuplicatesIgnored,
    avgTransitTimeMs,
    avgTransitTimeSeconds,
    isSimulatedData,
  };
}

/**
 * Generates a clearly marked 3-sensor optical gate DEMO simulation sequence.
 */
export function createDemoThreeSensorEvents(
  direction: 'IN' | 'OUT' = 'IN',
  baseIso = '2026-12-14T10:00:00.000Z'
): IrSensorEvent[] {
  const baseMs = Date.parse(baseIso) || Date.now();
  const order: IrSensorId[] =
    direction === 'IN' ? ['IR-1', 'IR-2', 'IR-3'] : ['IR-3', 'IR-2', 'IR-1'];
  const seqId = `DEMO-3IR-${direction}-01`;
  const events: IrSensorEvent[] = [];

  order.forEach((sensorId, idx) => {
    events.push({
      id: `demo-${seqId}-int-${sensorId}`,
      sensorId,
      sensorLabel: `${DEFAULT_SENSOR_LABELS[sensorId]} [DEMO]`,
      state: 'Interrupted',
      timestamp: new Date(baseMs + idx * 1200).toISOString(),
      transitSequenceId: seqId,
      source: 'DEMO SIMULATION (Not Live Hardware)',
    });
  });

  order.forEach((sensorId, idx) => {
    events.push({
      id: `demo-${seqId}-clr-${sensorId}`,
      sensorId,
      sensorLabel: `${DEFAULT_SENSOR_LABELS[sensorId]} [DEMO]`,
      state: 'Cleared',
      timestamp: new Date(baseMs + 4200 + idx * 1100).toISOString(),
      transitSequenceId: seqId,
      source: 'DEMO SIMULATION (Not Live Hardware)',
    });
  });

  return events;
}

/**
 * Generates a clearly marked Two Dock-Door DEMO simulation covering:
 * - Matched Door 1 -> Door 2 transit
 * - Duplicate read at Door 1 (suppressed)
 * - Missing Door 2 event
 * - Invalid reversed timestamp sequence (Door 2 < Door 1)
 */
export function createDemoTwoDoorEvents(
  expectedEpcs: string[] = [],
  baseIso = '2026-12-14T10:00:00.000Z'
): DoorRfidEvent[] {
  const baseMs = Date.parse(baseIso) || Date.now();
  const e1 = normalizeEpc(expectedEpcs[0] || '303400000000000000001001');
  const e2 = normalizeEpc(expectedEpcs[1] || '303400000000000000001002');
  const e3 = normalizeEpc(expectedEpcs[2] || '303400000000000000001003');
  const e4 = normalizeEpc(expectedEpcs[3] || '303400000000000000001004');
  const eExtra = '303400000000000000009999';

  return [
    // Matched + 1 duplicate read at Door 1 (4.50s transit)
    {
      id: 'demo-2d-1a',
      epc: e1,
      dockDoor: 'Dock Door 1',
      timestamp: new Date(baseMs).toISOString(),
      antenna: 1,
      rssiDbm: -48,
      isSimulated: true,
    },
    {
      id: 'demo-2d-1b-dup',
      epc: e1,
      dockDoor: 'Dock Door 1',
      timestamp: new Date(baseMs + 450).toISOString(),
      antenna: 2,
      rssiDbm: -46,
      isSimulated: true,
    },
    {
      id: 'demo-2d-1c',
      epc: e1,
      dockDoor: 'Dock Door 2',
      timestamp: new Date(baseMs + 4500).toISOString(),
      antenna: 1,
      rssiDbm: -49,
      isSimulated: true,
    },
    // Matched clean (6.20s transit)
    {
      id: 'demo-2d-2a',
      epc: e2,
      dockDoor: 'Dock Door 1',
      timestamp: new Date(baseMs + 1000).toISOString(),
      antenna: 2,
      rssiDbm: -47,
      isSimulated: true,
    },
    {
      id: 'demo-2d-2b',
      epc: e2,
      dockDoor: 'Dock Door 2',
      timestamp: new Date(baseMs + 7200).toISOString(),
      antenna: 2,
      rssiDbm: -50,
      isSimulated: true,
    },
    // Missing Door 2 event
    {
      id: 'demo-2d-3a',
      epc: e3,
      dockDoor: 'Dock Door 1',
      timestamp: new Date(baseMs + 2000).toISOString(),
      antenna: 1,
      rssiDbm: -52,
      isSimulated: true,
    },
    // Invalid timestamp sequence (Door 2 earlier than Door 1)
    {
      id: 'demo-2d-4a',
      epc: e4,
      dockDoor: 'Dock Door 1',
      timestamp: new Date(baseMs + 9000).toISOString(),
      antenna: 3,
      rssiDbm: -51,
      isSimulated: true,
    },
    {
      id: 'demo-2d-4b-bad',
      epc: e4,
      dockDoor: 'Dock Door 2',
      timestamp: new Date(baseMs + 6000).toISOString(),
      antenna: 1,
      rssiDbm: -53,
      isSimulated: true,
    },
    // Unexpected EPC at Door 2 only
    {
      id: 'demo-2d-extra',
      epc: eExtra,
      dockDoor: 'Dock Door 2',
      timestamp: new Date(baseMs + 11000).toISOString(),
      antenna: 4,
      rssiDbm: -55,
      isSimulated: true,
    },
  ];
}
