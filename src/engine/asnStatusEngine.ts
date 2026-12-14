import type {
  AsnArrivalStatus,
  AsnRecord,
  IrSensorEvent,
  OperatorInspectionRecord,
  RfidReadEvent,
  VerificationSettings,
  WmsReceipt,
} from '../types/receiving';
import { inferPalletPassage } from './verificationEngine';

export type EpcArrivalBadgeState = 'Arrived' | 'Verify' | 'Expected';

export interface AsnLiveProgress {
  asnNumber: string;
  expectedCount: number;
  arrivedCount: number;
  detectedCount: number;
  missingCount: number;
  holdCount: number;
  extraCount: number;
  derivedStatus: AsnArrivalStatus;
  epcStates: Record<string, EpcArrivalBadgeState>;
}

export function deriveAsnProgressAndStatus(params: {
  asn: AsnRecord;
  isActiveAsn: boolean;
  rfidEvents: RfidReadEvent[];
  irEvents: IrSensorEvent[];
  inspections: OperatorInspectionRecord[];
  dismissedExceptionEpcs: string[];
  wmsReceipts: WmsReceipt[];
  settings: VerificationSettings;
  sensorsSupported?: boolean;
}): AsnLiveProgress {
  const {
    asn,
    isActiveAsn,
    rfidEvents,
    irEvents,
    inspections,
    dismissedExceptionEpcs,
    wmsReceipts,
    settings,
    sensorsSupported,
  } = params;

  const expectedCount =
    asn.expectedCartonCount > 0 ? asn.expectedCartonCount : asn.expectedEpcs.length;

  const matchingReceipt = wmsReceipts.find((r) => r.asnNumber === asn.asnNumber);
  const isCommitted = asn.arrivalStatus === 'Committed' || Boolean(matchingReceipt);

  const sessionReads = settings.activeSessionId.trim()
    ? rfidEvents.filter(
        (e) => !e.sessionId || e.sessionId === settings.activeSessionId.trim()
      )
    : rfidEvents;

  const passage = inferPalletPassage(irEvents);
  const isReverse = passage.direction === 'Outbound / Reverse';
  const hasInboundIr = passage.direction === 'Inbound';
  const irConfirmedWithoutReverse = hasInboundIr;
  const gatewayHasNoIrEndpoint = sensorsSupported === false;

  const epcStates: Record<string, EpcArrivalBadgeState> = {};
  let arrivedCount = 0;
  let detectedCount = 0;
  let missingCount = 0;
  let holdCount = 0;

  const asnInspections = inspections.filter((i) => i.asnNumber === asn.asnNumber);

  for (const epc of asn.expectedEpcs) {
    const latestInspection = asnInspections.find(
      (i) => i.epc === epc && i.decision !== 'Pending'
    );

    if (latestInspection?.decision === 'Approved') {
      epcStates[epc] = 'Arrived';
      arrivedCount += 1;
      detectedCount += 1;
      continue;
    }

    if (latestInspection?.decision === 'Rejected') {
      epcStates[epc] = 'Verify';
      detectedCount += 1;
      holdCount += 1;
      continue;
    }

    const reads = sessionReads.filter((r) => r.epc === epc);
    if (reads.length === 0) {
      epcStates[epc] = 'Expected';
      missingCount += 1;
      continue;
    }

    detectedCount += 1;

    const totalReadCount = reads.reduce((acc, r) => acc + (r.readCount || 1), 0);
    const avgRssi =
      reads.reduce((acc, r) => acc + r.rssiDbm, 0) / Math.max(1, reads.length);
    const isWeak = avgRssi <= settings.weakRssiThresholdDbm;
    const isLowCount = totalReadCount < settings.minReadCountThreshold;

    if (isReverse || isWeak || isLowCount) {
      epcStates[epc] = 'Verify';
      holdCount += 1;
    } else if (irConfirmedWithoutReverse || gatewayHasNoIrEndpoint) {
      epcStates[epc] = 'Arrived';
      arrivedCount += 1;
    } else if (irEvents.length === 0 && !isActiveAsn) {
      // Inactive ASN whose expected EPCs cleanly passed UHF reader thresholds
      epcStates[epc] = 'Arrived';
      arrivedCount += 1;
    } else {
      // Active ASN with healthy UHF reads awaiting optical IR break-beam confirmation
      epcStates[epc] = 'Verify';
      holdCount += 1;
    }
  }

  // Unexpected tags & unresolved inspections only evaluate extra holds on the active dock ASN
  let extraCount = 0;
  if (isActiveAsn) {
    const expectedSet = new Set(asn.expectedEpcs);
    const extraEpcs = Array.from(
      new Set(sessionReads.filter((r) => !expectedSet.has(r.epc)).map((r) => r.epc))
    );
    for (const extraEpc of extraEpcs) {
      const key = `${asn.asnNumber}:${extraEpc}`;
      const isDismissed = dismissedExceptionEpcs.includes(key);
      const approved = asnInspections.some(
        (i) => i.epc === extraEpc && i.decision === 'Approved'
      );
      if (!isDismissed && !approved) {
        extraCount += 1;
      }
    }
  }

  if (isCommitted) {
    const committedEpcs = { ...epcStates };
    for (const epc of asn.expectedEpcs) {
      if (committedEpcs[epc] === 'Expected') {
        committedEpcs[epc] = 'Arrived';
      }
    }
    return {
      asnNumber: asn.asnNumber,
      expectedCount,
      arrivedCount: Math.max(
        arrivedCount,
        matchingReceipt?.lines.length || expectedCount
      ),
      detectedCount: Math.max(detectedCount, expectedCount),
      missingCount: 0,
      holdCount: 0,
      extraCount: 0,
      derivedStatus: 'Committed',
      epcStates: committedEpcs,
    };
  }

  if (
    asn.arrivalStatus === 'Verified' &&
    detectedCount === 0 &&
    asnInspections.length === 0
  ) {
    const verifiedEpcs = { ...epcStates };
    for (const epc of asn.expectedEpcs) {
      verifiedEpcs[epc] = 'Arrived';
    }
    return {
      asnNumber: asn.asnNumber,
      expectedCount,
      arrivedCount: expectedCount,
      detectedCount: expectedCount,
      missingCount: 0,
      holdCount: 0,
      extraCount: 0,
      derivedStatus: 'Verified',
      epcStates: verifiedEpcs,
    };
  }

  const hasTelemetryForAsn =
    detectedCount > 0 ||
    asnInspections.length > 0 ||
    (isActiveAsn && (sessionReads.length > 0 || irEvents.length > 0));

  let derivedStatus: AsnArrivalStatus = asn.arrivalStatus || 'Expected';

  if (hasTelemetryForAsn) {
    const allExpectedVerified =
      expectedCount > 0 &&
      arrivedCount >= expectedCount &&
      missingCount === 0 &&
      holdCount === 0 &&
      extraCount === 0 &&
      !isReverse;

    if (allExpectedVerified) {
      derivedStatus = 'Verified';
    } else if (
      holdCount > 0 ||
      extraCount > 0 ||
      isReverse ||
      (missingCount > 0 && passage.status === 'Passage Confirmed')
    ) {
      // Distinguish healthy mid-stream receiving vs holds/completed passage with missing tags
      if (
        holdCount > 0 &&
        detectedCount > 0 &&
        detectedCount < expectedCount &&
        passage.direction === 'Idle' &&
        extraCount === 0 &&
        !isReverse &&
        asnInspections.every((i) => i.decision !== 'Rejected') &&
        holdCount ===
          asn.expectedEpcs.filter((epc) => epcStates[epc] === 'Verify').length &&
        // If all detected tags actually passed RF thresholds and are only waiting on IR gate while remaining cartons arrive
        asn.expectedEpcs.every((epc) => {
          const reads = sessionReads.filter((r) => r.epc === epc);
          if (reads.length === 0) return true;
          const totalReadCount = reads.reduce((acc, r) => acc + (r.readCount || 1), 0);
          const avgRssi =
            reads.reduce((acc, r) => acc + r.rssiDbm, 0) / Math.max(1, reads.length);
          return (
            avgRssi > settings.weakRssiThresholdDbm &&
            totalReadCount >= settings.minReadCountThreshold
          );
        })
      ) {
        derivedStatus = 'In Receiving';
      } else {
        derivedStatus = 'Verification Required';
      }
    } else if (detectedCount > 0 || passage.status === 'Gate Active / In Transit') {
      derivedStatus = 'In Receiving';
    } else {
      derivedStatus = asn.arrivalStatus || 'Expected';
    }
  }

  return {
    asnNumber: asn.asnNumber,
    expectedCount,
    arrivedCount,
    detectedCount,
    missingCount,
    holdCount,
    extraCount,
    derivedStatus,
    epcStates,
  };
}
