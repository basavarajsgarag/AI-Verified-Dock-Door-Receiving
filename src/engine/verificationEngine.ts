import {
  ApiConnectionStatus,
  AsnRecord,
  EpcVerificationAnalysis,
  IrSensorEvent,
  OperatingMode,
  PalletDirection,
  PalletPassageStatus,
  ReceivingException,
  RfidReadEvent,
  SystemOperationalStatus,
  VerificationSettings,
} from '../types/receiving';

export interface VerificationConnectivityContext {
  connectionStatus?: ApiConnectionStatus;
  operatingMode?: OperatingMode;
  sensorsSupported?: boolean;
  hasSignalDrift?: boolean;
}

export interface SystemHealthState {
  stackLight: 'Green' | 'Amber' | 'Red';
  operationalStatus: SystemOperationalStatus;
  statusLabel: string;
  summary: string;
  isApiConnected: boolean;
}

export function evaluateStackLightState(params: {
  connectionStatus?: ApiConnectionStatus;
  operatingMode?: OperatingMode;
  passageDirection: PalletDirection;
  hasActiveAsn: boolean;
  asnNumber?: string;
  expectedCartonCount?: number;
  analysesCount: number;
  receivedCount: number;
  verifyCount: number;
  extraCount: number;
  hasHighRisk: boolean;
  hasVerify: boolean;
  unresolvedHoldCount?: number;
  rfidEventsCount?: number;
  sensorsSupported?: boolean;
  hasSignalDrift?: boolean;
}): SystemHealthState {
  const {
    connectionStatus,
    operatingMode = 'live',
    passageDirection,
    hasActiveAsn,
    asnNumber,
    expectedCartonCount = 0,
    analysesCount,
    receivedCount,
    verifyCount,
    extraCount,
    hasHighRisk,
    hasVerify,
    unresolvedHoldCount,
    rfidEventsCount = 0,
    sensorsSupported,
    hasSignalDrift = false,
  } = params;

  const isReverse = passageDirection === 'Outbound / Reverse';

  if (operatingMode === 'demo') {
    if (isReverse) {
      return {
        stackLight: 'Red',
        operationalStatus: 'SIMULATED',
        statusLabel: 'Simulated · Reverse Hold',
        summary:
          'Reverse pallet passage detected (IR-2 before IR-1) while in Simulated Mode.',
        isApiConnected: false,
      };
    }
    return {
      stackLight: 'Amber',
      operationalStatus: 'SIMULATED',
      statusLabel: 'Simulated Mode',
      summary:
        'Live hardware gateway polling is paused. Switch to Live Mode in Settings to connect to live telemetry.',
      isApiConnected: false,
    };
  }

  if (connectionStatus && connectionStatus.state === 'error') {
    return {
      stackLight: 'Red',
      operationalStatus: 'OFFLINE',
      statusLabel: 'API Offline / Fault',
      summary: `${connectionStatus.message} Live telemetry and automated receiving are offline until API connectivity recovers.`,
      isApiConnected: false,
    };
  }

  if (
    connectionStatus &&
    (connectionStatus.state === 'unconfigured' ||
      connectionStatus.state === 'connecting')
  ) {
    return {
      stackLight: 'Amber',
      operationalStatus:
        connectionStatus.state === 'connecting' ? 'DEGRADED' : 'OFFLINE',
      statusLabel:
        connectionStatus.state === 'connecting'
          ? 'Connecting to Live API'
          : 'API Host Not Configured',
      summary: connectionStatus.message,
      isApiConnected: false,
    };
  }

  if (isReverse) {
    return {
      stackLight: 'Red',
      operationalStatus: 'DEGRADED',
      statusLabel: 'Reverse Passage Hold',
      summary: hasActiveAsn
        ? `Reverse pallet passage detected on ${asnNumber || 'active ASN'}. Inbound receipt held for operator verification.`
        : 'Reverse pallet passage detected (IR-2 before IR-1). Verify dock door clearance.',
      isApiConnected: true,
    };
  }

  if (!hasActiveAsn) {
    if (hasSignalDrift) {
      return {
        stackLight: 'Amber',
        operationalStatus: 'DEGRADED',
        statusLabel: 'Signal Drift Detected',
        summary:
          'Connected to live gateway, but UHF RFID RSSI drift exceeds configured thresholds. Inspect portal antennas.',
        isApiConnected: true,
      };
    }

    return {
      stackLight: 'Green',
      operationalStatus: sensorsSupported === false ? 'DEGRADED' : 'LIVE',
      statusLabel:
        sensorsSupported === false
          ? 'Live RFID Online (IR Optional)'
          : 'Live Gateway Online',
      summary:
        rfidEventsCount > 0
          ? `Receiving live UHF telemetry (${rfidEventsCount} reads). Create or select an ASN to reconcile cartons.`
          : 'Portal online and listening for live UHF RFID telemetry.',
      isApiConnected: true,
    };
  }

  const effectiveHoldCount =
    unresolvedHoldCount !== undefined
      ? unresolvedHoldCount
      : hasHighRisk || hasVerify
      ? 1
      : 0;

  if (hasHighRisk || hasVerify || analysesCount === 0 || effectiveHoldCount > 0) {
    return {
      stackLight: 'Amber',
      operationalStatus: sensorsSupported === false ? 'DEGRADED' : 'LIVE',
      statusLabel: 'Verification Hold',
      summary: `${receivedCount}/${expectedCartonCount} received · ${verifyCount} require verification · ${extraCount} extra detected.`,
      isApiConnected: true,
    };
  }

  if (hasSignalDrift) {
    return {
      stackLight: 'Amber',
      operationalStatus: 'DEGRADED',
      statusLabel: 'Signal Drift Hold',
      summary:
        'Cartons observed, but UHF RSSI drift alert is active. Verify antenna health before final WMS commit.',
      isApiConnected: true,
    };
  }

  return {
    stackLight: 'Green',
    operationalStatus: sensorsSupported === false ? 'DEGRADED' : 'LIVE',
    statusLabel: 'All Systems Verified',
    summary: `All ${receivedCount}/${expectedCartonCount} expected cartons verified inbound by deterministic rules. Ready for WMS receiving commit.`,
    isApiConnected: true,
  };
}

export interface PassageInference {
  direction: PalletDirection;
  status: PalletPassageStatus;
  windowStartMs: number | null;
  windowEndMs: number | null;
  ir1FirstMs: number | null;
  ir2FirstMs: number | null;
  ir3FirstMs?: number | null;
  sequenceSummary: string;
}

export function inferPalletPassage(irEvents: IrSensorEvent[]): PassageInference {
  if (irEvents.length === 0) {
    return {
      direction: 'Idle',
      status: 'Awaiting Passage',
      windowStartMs: null,
      windowEndMs: null,
      ir1FirstMs: null,
      ir2FirstMs: null,
      ir3FirstMs: null,
      sequenceSummary:
        'No IR break-beam interruptions recorded in the current session.',
    };
  }

  const sorted = [...irEvents].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
  const latestSeqId = sorted[sorted.length - 1].transitSequenceId;
  const seqEvents = sorted.filter((e) => e.transitSequenceId === latestSeqId);

  const ir1Int = seqEvents.find(
    (e) => e.sensorId === 'IR-1' && e.state === 'Interrupted'
  );
  const ir2Int = seqEvents.find(
    (e) => e.sensorId === 'IR-2' && e.state === 'Interrupted'
  );
  const ir3Int = seqEvents.find(
    (e) => e.sensorId === 'IR-3' && e.state === 'Interrupted'
  );
  const ir1Cleared = [...seqEvents]
    .reverse()
    .find((e) => e.sensorId === 'IR-1' && e.state === 'Cleared');
  const ir2Cleared = [...seqEvents]
    .reverse()
    .find((e) => e.sensorId === 'IR-2' && e.state === 'Cleared');
  const ir3Cleared = [...seqEvents]
    .reverse()
    .find((e) => e.sensorId === 'IR-3' && e.state === 'Cleared');

  const ir1Ms = ir1Int ? new Date(ir1Int.timestamp).getTime() : null;
  const ir2Ms = ir2Int ? new Date(ir2Int.timestamp).getTime() : null;
  const ir3Ms = ir3Int ? new Date(ir3Int.timestamp).getTime() : null;

  const allTimes = seqEvents.map((e) => new Date(e.timestamp).getTime());
  const windowStartMs = Math.min(...allTimes) - 800;
  const windowEndMs = Math.max(...allTimes) + 800;

  const hasThreeSensorEvents = seqEvents.some((e) => e.sensorId === 'IR-3');

  if (hasThreeSensorEvents) {
    if (ir1Ms !== null && ir2Ms !== null && ir3Ms !== null) {
      if (ir1Ms < ir2Ms && ir2Ms < ir3Ms) {
        const allCleared = Boolean(ir1Cleared && ir2Cleared && ir3Cleared);
        return {
          direction: 'Inbound',
          status: allCleared ? 'Passage Confirmed' : 'Gate Active / In Transit',
          windowStartMs,
          windowEndMs,
          ir1FirstMs: ir1Ms,
          ir2FirstMs: ir2Ms,
          ir3FirstMs: ir3Ms,
          sequenceSummary: `3-sensor sequence IR-1 → IR-2 → IR-3 (${((ir3Ms - ir1Ms) / 1000).toFixed(
            2
          )}s transit) — Inbound (IN) dock entry confirmed.`,
        };
      } else if (ir3Ms < ir2Ms && ir2Ms < ir1Ms) {
        return {
          direction: 'Outbound / Reverse',
          status: 'Reverse Passage Alert',
          windowStartMs,
          windowEndMs,
          ir1FirstMs: ir1Ms,
          ir2FirstMs: ir2Ms,
          ir3FirstMs: ir3Ms,
          sequenceSummary: `3-sensor sequence IR-3 → IR-2 → IR-1 (${((ir1Ms - ir3Ms) / 1000).toFixed(
            2
          )}s transit) — Outbound / Reverse (OUT) pallet movement detected.`,
        };
      }
      return {
        direction: 'Indeterminate',
        status: 'Gate Active / In Transit',
        windowStartMs,
        windowEndMs,
        ir1FirstMs: ir1Ms,
        ir2FirstMs: ir2Ms,
        ir3FirstMs: ir3Ms,
        sequenceSummary:
          '3-sensor activation order is non-monotonic; direction is Indeterminate.',
      };
    }

    return {
      direction: 'Indeterminate',
      status: 'Gate Active / In Transit',
      windowStartMs,
      windowEndMs,
      ir1FirstMs: ir1Ms,
      ir2FirstMs: ir2Ms,
      ir3FirstMs: ir3Ms,
      sequenceSummary:
        'Partial 3-sensor trigger observed; waiting for remaining optical gate sensors (IR-1..IR-3).',
    };
  }

  if (ir1Ms !== null && ir2Ms !== null) {
    if (ir1Ms < ir2Ms) {
      const bothCleared = Boolean(ir1Cleared && ir2Cleared);
      return {
        direction: 'Inbound',
        status: bothCleared ? 'Passage Confirmed' : 'Gate Active / In Transit',
        windowStartMs,
        windowEndMs,
        ir1FirstMs: ir1Ms,
        ir2FirstMs: ir2Ms,
        ir3FirstMs: null,
        sequenceSummary: `IR-1 (Outer) triggered ${((ir2Ms - ir1Ms) / 1000).toFixed(
          2
        )}s before IR-2 (Inner) — Inbound dock entry inferred.`,
      };
    } else if (ir2Ms < ir1Ms) {
      return {
        direction: 'Outbound / Reverse',
        status: 'Reverse Passage Alert',
        windowStartMs,
        windowEndMs,
        ir1FirstMs: ir1Ms,
        ir2FirstMs: ir2Ms,
        ir3FirstMs: null,
        sequenceSummary: `IR-2 (Inner) triggered ${((ir1Ms - ir2Ms) / 1000).toFixed(
          2
        )}s before IR-1 (Outer) — Reverse / outbound pallet movement detected.`,
      };
    }
  }

  return {
    direction: 'Indeterminate',
    status: 'Gate Active / In Transit',
    windowStartMs,
    windowEndMs,
    ir1FirstMs: ir1Ms,
    ir2FirstMs: ir2Ms,
    ir3FirstMs: ir3Ms,
    sequenceSummary:
      'Only one optical beam interrupted so far; waiting for second gate sensor to confirm direction.',
  };
}

export function deduplicateRfidEvents(
  events: RfidReadEvent[],
  dedupWindowSeconds: number
): {
  annotatedEvents: RfidReadEvent[];
  deduplicatedEvents: RfidReadEvent[];
  duplicateCount: number;
} {
  if (dedupWindowSeconds <= 0) {
    const annotated = events.map((e) => ({ ...e, isDuplicateInWindow: false }));
    return {
      annotatedEvents: annotated,
      deduplicatedEvents: annotated,
      duplicateCount: 0,
    };
  }

  const sortedAsc = [...events].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const lastSeenByEpc = new Map<string, number>();
  const annotatedAsc: RfidReadEvent[] = [];
  const deduplicated: RfidReadEvent[] = [];
  let duplicateCount = 0;

  for (const evt of sortedAsc) {
    const ts = new Date(evt.timestamp).getTime();
    const prevTs = lastSeenByEpc.get(evt.epc);
    const isDup =
      prevTs !== undefined && ts - prevTs < dedupWindowSeconds * 1000;

    if (isDup) {
      duplicateCount += 1;
      annotatedAsc.push({ ...evt, isDuplicateInWindow: true });
    } else {
      lastSeenByEpc.set(evt.epc, ts);
      const cleanEvt = { ...evt, isDuplicateInWindow: false };
      annotatedAsc.push(cleanEvt);
      deduplicated.push(cleanEvt);
    }
  }

  return {
    annotatedEvents: annotatedAsc.reverse(),
    deduplicatedEvents: deduplicated.reverse(),
    duplicateCount,
  };
}

export function runAiVerificationEngine(
  asn: AsnRecord | undefined,
  rfidEvents: RfidReadEvent[],
  irEvents: IrSensorEvent[],
  settings: VerificationSettings,
  connectivity?: VerificationConnectivityContext
): {
  passage: PassageInference;
  analyses: EpcVerificationAnalysis[];
  exceptions: ReceivingException[];
  stackLight: 'Green' | 'Amber' | 'Red';
  operationalStatus: SystemOperationalStatus;
  overallSummary: string;
} {
  const passage = inferPalletPassage(irEvents);

  if (!asn) {
    const health = evaluateStackLightState({
      connectionStatus: connectivity?.connectionStatus,
      operatingMode: connectivity?.operatingMode ?? settings.operatingMode,
      passageDirection: passage.direction,
      hasActiveAsn: false,
      analysesCount: 0,
      receivedCount: 0,
      verifyCount: 0,
      extraCount: 0,
      hasHighRisk: false,
      hasVerify: false,
      rfidEventsCount: rfidEvents.length,
      sensorsSupported: connectivity?.sensorsSupported,
      hasSignalDrift: connectivity?.hasSignalDrift,
    });
    return {
      passage,
      analyses: [],
      exceptions: [],
      stackLight: health.stackLight,
      operationalStatus: health.operationalStatus,
      overallSummary: health.summary,
    };
  }

  const sessionReads = settings.activeSessionId.trim()
    ? rfidEvents.filter(
        (e) => !e.sessionId || e.sessionId === settings.activeSessionId.trim()
      )
    : rfidEvents;

  const epcSet = new Set<string>(asn.expectedEpcs);
  for (const r of sessionReads) {
    epcSet.add(r.epc);
  }

  const analyses: EpcVerificationAnalysis[] = [];
  const exceptions: ReceivingException[] = [];

  for (const epc of Array.from(epcSet)) {
    const expectedInAsn = asn.expectedEpcs.includes(epc);
    const cartonMeta = asn.cartonDetails.find((c) => c.epc === epc);
    const reads = sessionReads
      .filter((r) => r.epc === epc)
      .sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );

    const totalReadCount = reads.reduce((acc, r) => acc + r.readCount, 0);
    const uniqueAntennas = Array.from(new Set(reads.map((r) => r.antenna))).sort(
      (a, b) => a - b
    );
    const rssiValues = reads.map((r) => r.rssiDbm);
    const avgRssi =
      rssiValues.length > 0
        ? Math.round(rssiValues.reduce((a, b) => a + b, 0) / rssiValues.length)
        : null;
    const minRssi = rssiValues.length > 0 ? Math.min(...rssiValues) : null;
    const maxRssi = rssiValues.length > 0 ? Math.max(...rssiValues) : null;
    const firstSeen = reads.length > 0 ? reads[0].timestamp : null;
    const lastSeen = reads.length > 0 ? reads[reads.length - 1].timestamp : null;

    const firstMs = firstSeen ? new Date(firstSeen).getTime() : null;
    const lastMs = lastSeen ? new Date(lastSeen).getTime() : null;
    const spanSeconds =
      firstMs !== null && lastMs !== null ? (lastMs - firstMs) / 1000 : 0;

    const readsInWindow =
      passage.windowStartMs !== null && passage.windowEndMs !== null
        ? reads.filter((r) => {
            const t = new Date(r.timestamp).getTime();
            return t >= passage.windowStartMs! && t <= passage.windowEndMs!;
          })
        : [];
    const readsOutsideWindow = reads.length - readsInWindow.length;
    const withinPassageWindow =
      passage.windowStartMs === null ? reads.length > 0 : readsInWindow.length > 0;

    const stationaryPersistenceDetected =
      reads.length >= 2 &&
      (readsOutsideWindow >= 2 || spanSeconds >= settings.stationaryPersistenceSeconds) &&
      uniqueAntennas.length <= 1 &&
      (avgRssi === null || avgRssi <= settings.weakRssiThresholdDbm);

    const factors: string[] = [];

    if (passage.direction === 'Outbound / Reverse' && reads.length > 0) {
      factors.push(
        'IR optical sequence indicates Outbound / Reverse movement (IR-2 before IR-1).'
      );
      factors.push(
        `Tag observed ${totalReadCount} times across Antenna(s) ${uniqueAntennas.join(
          ', '
        )} (avg ${avgRssi} dBm) during reverse transit.`
      );
      factors.push(
        'Receiving policy blocks automatic receipt when pallet exits or reverses through portal.'
      );

      analyses.push({
        epc,
        asnNumber: asn.asnNumber,
        expectedInAsn,
        status: 'Verify Required',
        category: 'Reverse Passage Hold',
        engineType: 'Deterministic Rule Engine',
        rulesPassed: 1,
        rulesTotal: 4,
        ruleCheckSummary: '1/4 Rules Passed (Reverse IR Gate Block)',
        transitSignalProfile: 'Reverse Gate Hold',
        readCount: totalReadCount,
        uniqueAntennas,
        avgRssiDbm: avgRssi,
        minRssiDbm: minRssi,
        maxRssiDbm: maxRssi,
        firstSeen,
        lastSeen,
        withinPassageWindow,
        stationaryPersistenceDetected,
        uncertaintyNote:
          'Pallet direction is Outbound/Reverse. Inbound receipt cannot be confirmed without physical dock check.',
        explanationFactors: factors,
        recommendedAction:
          'Hold receipt and instruct operator to verify pallet direction and re-pass inbound if intended for receiving.',
      });

      exceptions.push({
        id: `exc-${asn.asnNumber}-${epc}-rev`,
        asnNumber: asn.asnNumber,
        epc,
        type: 'Reverse Passage Hold',
        status: 'Verify Required',
        severity: 'High',
        detectedAt: lastSeen || new Date().toISOString(),
        summary: `Reverse IR passage detected while ${epc} was read at portal.`,
        ruleGuidance:
          'Block WMS commit; verify whether pallet was pulled back out of dock door.',
        resolved: false,
      });
      continue;
    }

    if (expectedInAsn && reads.length === 0) {
      factors.push('Zero UHF portal read events recorded for this expected ASN EPC.');
      if (cartonMeta) {
        factors.push(
          `Packaging profile "${cartonMeta.packagingClass}" can cause RF attenuation or shadowing.`
        );
      }
      if (passage.direction === 'Inbound') {
        factors.push(
          'IR optical gate confirmed pallet passage, so carton may be occluded inside pallet stack or genuinely omitted by supplier.'
        );
      } else {
        factors.push('No inbound IR passage confirmed yet.');
      }

      analyses.push({
        epc,
        asnNumber: asn.asnNumber,
        expectedInAsn: true,
        status: 'Not Observed',
        category: 'Unread vs. Missing Uncertain',
        engineType: 'Deterministic Rule Engine',
        rulesPassed: 0,
        rulesTotal: 4,
        ruleCheckSummary: '0/4 Rules Passed (Zero Portal Reads)',
        transitSignalProfile: 'No Gate Match',
        readCount: 0,
        uniqueAntennas: [],
        avgRssiDbm: null,
        minRssiDbm: null,
        maxRssiDbm: null,
        firstSeen: null,
        lastSeen: null,
        withinPassageWindow: false,
        stationaryPersistenceDetected: false,
        uncertaintyNote:
          'Absent RFID reads do NOT prove physical absence. Tag occlusion, orientation, or metal/liquid shielding may prevent portal capture.',
        explanationFactors: factors,
        recommendedAction:
          'Perform targeted handheld UHF/barcode rescan on pallet before logging a supplier short-shipment.',
      });

      exceptions.push({
        id: `exc-${asn.asnNumber}-${epc}-unread`,
        asnNumber: asn.asnNumber,
        epc,
        type: 'Expected Not Detected',
        status: 'Not Observed',
        severity: 'High',
        detectedAt: new Date().toISOString(),
        summary: `${epc} expected on ${asn.asnNumber} produced 0 portal reads (Unread vs. Missing uncertain).`,
        ruleGuidance:
          'Do not auto-mark missing. Dispatch operator for handheld rescan or visual carton check.',
        resolved: false,
      });
      continue;
    }

    if (!expectedInAsn) {
      if (stationaryPersistenceDetected) {
        factors.push(
          `EPC is not listed on ${asn.asnNumber}, and read profile matches an adjacent stationary tag.`
        );
        factors.push(
          `Observed across ${spanSeconds.toFixed(1)}s including ${readsOutsideWindow} event(s) outside the IR passage window.`
        );
        factors.push(
          `Single-antenna visibility (ANT-${uniqueAntennas.join(', ')}) with weak mean RSSI (${avgRssi} dBm <= ${settings.weakRssiThresholdDbm} dBm).`
        );

        analyses.push({
          epc,
          asnNumber: asn.asnNumber,
          expectedInAsn: false,
          status: 'Verify Required',
          category: 'Possible Stray Read (Stationary)',
          engineType: 'Deterministic Rule Engine',
          rulesPassed: 1,
          rulesTotal: 4,
          ruleCheckSummary: '1/4 Rules Passed (Stationary Stray Pattern)',
          transitSignalProfile: 'Stationary Noise Profile',
          readCount: totalReadCount,
          uniqueAntennas,
          avgRssiDbm: avgRssi,
          minRssiDbm: minRssi,
          maxRssiDbm: maxRssi,
          firstSeen,
          lastSeen,
          withinPassageWindow,
          stationaryPersistenceDetected: true,
          uncertaintyNote:
            'Signal geometry matches a stationary carton near the dock read field outside the transit window.',
          explanationFactors: factors,
          recommendedAction:
            'Ignore as stray read after confirming adjacent staging area is clear of inbound pallet.',
        });

        exceptions.push({
          id: `exc-${asn.asnNumber}-${epc}-stray`,
          asnNumber: asn.asnNumber,
          epc,
          type: 'Possible Stray Read',
          status: 'Verify Required',
          severity: 'Low',
          detectedAt: lastSeen || new Date().toISOString(),
          summary: `Unlisted ${epc} read weakly (${avgRssi} dBm) on ANT-${uniqueAntennas.join(',')} outside IR passage window.`,
          ruleGuidance:
            'Likely stationary adjacent tag. Operator can dismiss as stray read.',
          resolved: false,
        });
      } else {
        factors.push(`EPC is not present on ${asn.asnNumber} expected carton manifest.`);
        factors.push(
          `Multi-antenna transit signature: ${totalReadCount} reads across Antennas ${uniqueAntennas.join(
            ', '
          )} (avg ${avgRssi} dBm).`
        );
        if (withinPassageWindow) {
          factors.push(
            'Read timestamps align tightly with IR-1 to IR-2 inbound pallet passage window.'
          );
        }

        analyses.push({
          epc,
          asnNumber: asn.asnNumber,
          expectedInAsn: false,
          status: 'Extra',
          category: 'Unexpected Extra Carton',
          engineType: 'Deterministic Rule Engine',
          rulesPassed: 2,
          rulesTotal: 4,
          ruleCheckSummary: 'Unlisted EPC Matched Transit Signature',
          transitSignalProfile: withinPassageWindow ? 'Inbound Aligned' : 'No Gate Match',
          readCount: totalReadCount,
          uniqueAntennas,
          avgRssiDbm: avgRssi,
          minRssiDbm: minRssi,
          maxRssiDbm: maxRssi,
          firstSeen,
          lastSeen,
          withinPassageWindow,
          stationaryPersistenceDetected: false,
          uncertaintyNote:
            'Unlisted carton transited portal read field on the inbound pallet.',
          explanationFactors: factors,
          recommendedAction:
            'Quarantine carton or verify packing slip for supplier overage / mislabeled SKU.',
        });

        exceptions.push({
          id: `exc-${asn.asnNumber}-${epc}-extra`,
          asnNumber: asn.asnNumber,
          epc,
          type: 'Unexpected EPC',
          status: 'Extra',
          severity: 'High',
          detectedAt: lastSeen || new Date().toISOString(),
          summary: `Unlisted carton ${epc} transited portal with ${totalReadCount} reads across ${uniqueAntennas.length} antennas.`,
          ruleGuidance:
            'Hold for operator inspection: verify against physical packing slip or quarantine overage.',
          resolved: false,
        });
      }
      continue;
    }

    const isWeak = avgRssi !== null && avgRssi <= settings.weakRssiThresholdDbm;
    const isLowCount = totalReadCount < settings.minReadCountThreshold;
    const isSingleAntenna = uniqueAntennas.length < 2;
    const hasDuplicateBurst = reads.length > 6;

    if (isWeak || isLowCount) {
      factors.push('Expected EPC observed, but RF capture is below nominal quality thresholds.');
      if (isWeak) {
        factors.push(
          `Average RSSI (${avgRssi} dBm) is below weak-signal threshold (${settings.weakRssiThresholdDbm} dBm).`
        );
      }
      if (isLowCount) {
        factors.push(
          `Total read count (${totalReadCount}) is below minimum threshold (${settings.minReadCountThreshold}).`
        );
      }
      if (isSingleAntenna) {
        factors.push(`Observed on only 1 antenna (ANT-${uniqueAntennas.join(', ')}).`);
      }

      const rulesPassed =
        1 + (!isWeak ? 1 : 0) + (!isLowCount ? 1 : 0) + (passage.direction === 'Inbound' ? 1 : 0);

      analyses.push({
        epc,
        asnNumber: asn.asnNumber,
        expectedInAsn: true,
        status: 'Verify Required',
        category: 'Weak / Intermittent Signal',
        engineType: 'Deterministic Rule Engine',
        rulesPassed,
        rulesTotal: 4,
        ruleCheckSummary: `${rulesPassed}/4 Threshold Rules Passed`,
        transitSignalProfile: withinPassageWindow ? 'Inbound Aligned' : 'No Gate Match',
        readCount: totalReadCount,
        uniqueAntennas,
        avgRssiDbm: avgRssi,
        minRssiDbm: minRssi,
        maxRssiDbm: maxRssi,
        firstSeen,
        lastSeen,
        withinPassageWindow,
        stationaryPersistenceDetected,
        uncertaintyNote:
          'Weak or intermittent signal could indicate partial RF occlusion or distant coupling from adjacent staging.',
        explanationFactors: factors,
        recommendedAction:
          'Verify carton presence with handheld scan before final receipt approval.',
      });

      exceptions.push({
        id: `exc-${asn.asnNumber}-${epc}-weak`,
        asnNumber: asn.asnNumber,
        epc,
        type: 'Weak / Intermittent Read',
        status: 'Verify Required',
        severity: 'Medium',
        detectedAt: lastSeen || new Date().toISOString(),
        summary: `${epc} had weak/intermittent reads (${totalReadCount} reads, avg ${avgRssi} dBm).`,
        ruleGuidance: 'Confirm physical carton via barcode or handheld UHF check.',
        resolved: false,
      });
      continue;
    }

    factors.push(
      `Observed ${totalReadCount} reads across ${uniqueAntennas.length} portal antennas (ANT-${uniqueAntennas.join(
        ', '
      )}).`
    );
    factors.push(`Healthy mean signal strength (${avgRssi} dBm, peak ${maxRssi} dBm).`);
    const gatewayNoIrEndpoint = connectivity?.sensorsSupported === false;
    const isInboundOrNoIr = passage.direction === 'Inbound' || (passage.direction === 'Idle' && gatewayNoIrEndpoint);

    if (passage.direction === 'Inbound' && withinPassageWindow) {
      factors.push('Observations align with IR-1 to IR-2 inbound break-beam passage window.');
    } else if (passage.direction === 'Idle' && gatewayNoIrEndpoint) {
      factors.push('Live gateway does not expose an optical IR gate endpoint; verified via multi-threshold UHF portal rules.');
    } else if (passage.direction === 'Idle') {
      factors.push('Note: No IR gate event recorded yet; verification awaits optical gate confirmation.');
    }
    if (hasDuplicateBurst) {
      factors.push(
        `Session deduplication consolidated ${reads.length} raw bursts within the ${settings.dedupWindowSeconds}s window.`
      );
    }

    const rulesTotal = gatewayNoIrEndpoint && passage.direction === 'Idle' ? 3 : 4;
    const rulesPassed = passage.direction === 'Inbound' ? 4 : 3;

    analyses.push({
      epc,
      asnNumber: asn.asnNumber,
      expectedInAsn: true,
      status: isInboundOrNoIr ? 'Received' : 'Verify Required',
      category: 'Confirmed Receipt',
      engineType: 'Deterministic Rule Engine',
      rulesPassed,
      rulesTotal,
      ruleCheckSummary:
        passage.direction === 'Inbound'
          ? '4/4 Threshold & IR Gate Rules Passed'
          : gatewayNoIrEndpoint
          ? '3/3 RF Threshold Rules Passed (IR Gate N/A)'
          : '3/4 Rules Passed (Awaiting IR Gate)',
      transitSignalProfile:
        passage.direction === 'Inbound' ? 'Inbound Aligned' : 'No Gate Match',
      readCount: totalReadCount,
      uniqueAntennas,
      avgRssiDbm: avgRssi,
      minRssiDbm: minRssi,
      maxRssiDbm: maxRssi,
      firstSeen,
      lastSeen,
      withinPassageWindow,
      stationaryPersistenceDetected: false,
      uncertaintyNote:
        passage.direction === 'Inbound'
          ? 'Multi-antenna RF capture aligns with optical inbound transit.'
          : gatewayNoIrEndpoint
          ? 'Verified against UHF RSSI and read-count thresholds (optical IR endpoint unavailable on gateway).'
          : 'Awaiting optical IR confirmation to finalize inbound transit direction.',
      explanationFactors: factors,
      recommendedAction: isInboundOrNoIr
        ? 'Eligible for WMS receiving preview.'
        : 'Confirm IR gate passage before committing receipt.',
    });

    if (hasDuplicateBurst) {
      exceptions.push({
        id: `exc-${asn.asnNumber}-${epc}-dup`,
        asnNumber: asn.asnNumber,
        epc,
        type: 'Duplicate Read Burst',
        status: 'Received',
        severity: 'Low',
        detectedAt: lastSeen || new Date().toISOString(),
        summary: `${epc} generated ${reads.length} burst events; deduplicated within ${settings.dedupWindowSeconds}s session window.`,
        ruleGuidance: 'Handled automatically by session deduplication window.',
        resolved: true,
      });
    }
  }

  const hasHighRisk = analyses.some(
    (a) =>
      a.category === 'Reverse Passage Hold' ||
      a.status === 'Not Observed' ||
      a.status === 'Extra'
  );
  const hasVerify = analyses.some((a) => a.status === 'Verify Required');

  const receivedCount = analyses.filter((a) => a.status === 'Received').length;
  const verifyCount = analyses.filter(
    (a) => a.status === 'Verify Required' || a.status === 'Not Observed'
  ).length;
  const extraCount = analyses.filter((a) => a.status === 'Extra').length;

  const health = evaluateStackLightState({
    connectionStatus: connectivity?.connectionStatus,
    operatingMode: connectivity?.operatingMode ?? settings.operatingMode,
    passageDirection: passage.direction,
    hasActiveAsn: true,
    asnNumber: asn.asnNumber,
    expectedCartonCount: asn.expectedCartonCount,
    analysesCount: analyses.length,
    receivedCount,
    verifyCount,
    extraCount,
    hasHighRisk,
    hasVerify,
    rfidEventsCount: rfidEvents.length,
    sensorsSupported: connectivity?.sensorsSupported,
    hasSignalDrift: connectivity?.hasSignalDrift,
  });

  return {
    passage,
    analyses,
    exceptions,
    stackLight: health.stackLight,
    operationalStatus: health.operationalStatus,
    overallSummary: health.summary,
  };
}
