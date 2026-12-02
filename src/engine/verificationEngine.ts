import {
  AsnRecord,
  EpcVerificationAnalysis,
  IrSensorEvent,
  PalletDirection,
  PalletPassageStatus,
  ReceivingException,
  RfidReadEvent,
  VerificationSettings,
} from '../types/receiving';

export interface PassageInference {
  direction: PalletDirection;
  status: PalletPassageStatus;
  windowStartMs: number | null;
  windowEndMs: number | null;
  ir1FirstMs: number | null;
  ir2FirstMs: number | null;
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
      sequenceSummary: 'No IR break-beam interruptions recorded in the current session.',
    };
  }

  // Group by latest transitSequenceId
  const sorted = [...irEvents].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
  const latestSeqId = sorted[sorted.length - 1].transitSequenceId;
  const seqEvents = sorted.filter((e) => e.transitSequenceId === latestSeqId);

  const ir1Int = seqEvents.find((e) => e.sensorId === 'IR-1' && e.state === 'Interrupted');
  const ir2Int = seqEvents.find((e) => e.sensorId === 'IR-2' && e.state === 'Interrupted');
  const ir1Cleared = [...seqEvents]
    .reverse()
    .find((e) => e.sensorId === 'IR-1' && e.state === 'Cleared');
  const ir2Cleared = [...seqEvents]
    .reverse()
    .find((e) => e.sensorId === 'IR-2' && e.state === 'Cleared');

  const ir1Ms = ir1Int ? new Date(ir1Int.timestamp).getTime() : null;
  const ir2Ms = ir2Int ? new Date(ir2Int.timestamp).getTime() : null;

  const allTimes = seqEvents.map((e) => new Date(e.timestamp).getTime());
  const windowStartMs = Math.min(...allTimes) - 800;
  const windowEndMs = Math.max(...allTimes) + 800;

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

  // Return in newest-first order for UI tables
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
  settings: VerificationSettings
): {
  passage: PassageInference;
  analyses: EpcVerificationAnalysis[];
  exceptions: ReceivingException[];
  stackLight: 'Green' | 'Amber' | 'Red';
  overallSummary: string;
} {
  const passage = inferPalletPassage(irEvents);

  if (!asn) {
    return {
      passage,
      analyses: [],
      exceptions: [],
      stackLight: 'Amber',
      overallSummary: 'Select an active ASN to run simulated AI verification.',
    };
  }

  // Filter RFID events to current session
  const sessionReads = rfidEvents.filter(
    (e) => e.sessionId === settings.activeSessionId
  );

  // Collect all unique EPCs: union of ASN expected EPCs and observed EPCs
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

    // Check overlap with IR passage window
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

    // Detect stationary stray pattern: observed outside window or long persistence on <=1 antenna with weak RSSI
    const stationaryPersistenceDetected =
      reads.length >= 2 &&
      (readsOutsideWindow >= 2 || spanSeconds >= settings.stationaryPersistenceSeconds) &&
      uniqueAntennas.length <= 1 &&
      (avgRssi === null || avgRssi <= settings.weakRssiThresholdDbm);

    const factors: string[] = [];

    // CASE 1: Reverse passage detected on IR optical gate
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
        confidenceScore: 91,
        readCount: totalReadCount,
        uniqueAntennas,
        avgRssiDbm: avgRssi,
        minRssiDbm: minRssi,
        maxRssiDbm: maxRssi,
        firstSeen,
        lastSeen,
        withinPassageWindow,
        stationaryPersistenceDetected,
        passageProbability: 12,
        uncertaintyNote:
          'Pallet direction is Outbound/Reverse. Inbound receipt cannot be confirmed without physical dock check.',
        explanationFactors: factors,
        recommendedAction:
          'Hold receipt and instruct operator to verify pallet direction and re-pass inbound if intended for receiving.',
        modelLabel: 'Simulated Rules Engine v1.0',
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
        aiRecommendation:
          'Block sandbox commit; verify whether pallet was pulled back out of Dock Door 04.',
        resolved: false,
      });
      continue;
    }

    // CASE 2: Expected in ASN, but 0 RFID reads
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
        confidenceScore: 42,
        readCount: 0,
        uniqueAntennas: [],
        avgRssiDbm: null,
        minRssiDbm: null,
        maxRssiDbm: null,
        firstSeen: null,
        lastSeen: null,
        withinPassageWindow: false,
        stationaryPersistenceDetected: false,
        passageProbability: 48,
        uncertaintyNote:
          'Absent RFID reads do NOT prove physical absence. Tag occlusion, orientation, or metal/liquid shielding may prevent portal capture.',
        explanationFactors: factors,
        recommendedAction:
          'Perform targeted handheld UHF/barcode rescan on pallet before logging a supplier short-shipment.',
        modelLabel: 'Simulated Rules Engine v1.0',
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
        aiRecommendation:
          'Do not auto-mark missing. Dispatch operator for handheld rescan or visual carton check.',
        resolved: false,
      });
      continue;
    }

    // CASE 3: Unexpected EPC (not in ASN)
    if (!expectedInAsn) {
      if (stationaryPersistenceDetected) {
        factors.push(
          `EPC is not listed on ${asn.asnNumber}, and read profile matches an adjacent stationary tag.`
        );
        factors.push(
          `Observed across ${spanSeconds.toFixed(1)}s including ${readsOutsideWindow} event(s) outside the IR passage window.`
        );
        factors.push(
          `Single-antenna visibility (ANT-${uniqueAntennas.join(', ')}) with weak mean RSSI (${avgRssi} dBm ≤ ${settings.weakRssiThresholdDbm} dBm).`
        );

        analyses.push({
          epc,
          asnNumber: asn.asnNumber,
          expectedInAsn: false,
          status: 'Verify Required',
          category: 'Possible Stray Read (Stationary)',
          confidenceScore: 86,
          readCount: totalReadCount,
          uniqueAntennas,
          avgRssiDbm: avgRssi,
          minRssiDbm: minRssi,
          maxRssiDbm: maxRssi,
          firstSeen,
          lastSeen,
          withinPassageWindow,
          stationaryPersistenceDetected: true,
          passageProbability: 14,
          uncertaintyNote:
            'Low probability of portal transit; signal geometry matches a stationary carton near the dock read field.',
          explanationFactors: factors,
          recommendedAction:
            'Ignore as stray read after confirming adjacent staging area is clear of inbound pallet.',
          modelLabel: 'Simulated Rules Engine v1.0',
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
          aiRecommendation:
            'Likely stationary adjacent tag. Operator can dismiss as stray read.',
          resolved: false,
        });
      } else {
        factors.push(`EPC is not present on ${asn.asnNumber} expected carton manifest.`);
        factors.push(
          `Strong multi-antenna transit signature: ${totalReadCount} reads across Antennas ${uniqueAntennas.join(
            ', '
          )} (avg ${avgRssi} dBm).`
        );
        if (withinPassageWindow) {
          factors.push(
            'Read timestamps align tightly with IR-1 → IR-2 inbound pallet passage window.'
          );
        }

        analyses.push({
          epc,
          asnNumber: asn.asnNumber,
          expectedInAsn: false,
          status: 'Extra',
          category: 'Unexpected Extra Carton',
          confidenceScore: 93,
          readCount: totalReadCount,
          uniqueAntennas,
          avgRssiDbm: avgRssi,
          minRssiDbm: minRssi,
          maxRssiDbm: maxRssi,
          firstSeen,
          lastSeen,
          withinPassageWindow,
          stationaryPersistenceDetected: false,
          passageProbability: 94,
          uncertaintyNote:
            'High confidence that this unlisted carton physically transited the portal on the inbound pallet.',
          explanationFactors: factors,
          recommendedAction:
            'Quarantine carton or verify packing slip for supplier overage / mislabeled SKU.',
          modelLabel: 'Simulated Rules Engine v1.0',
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
          aiRecommendation:
            'Hold for operator inspection: verify against physical packing slip or quarantine overage.',
          resolved: false,
        });
      }
      continue;
    }

    // CASE 4: Expected in ASN AND observed
    const isWeak = avgRssi !== null && avgRssi <= settings.weakRssiThresholdDbm;
    const isLowCount = totalReadCount < settings.minReadCountThreshold;
    const isSingleAntenna = uniqueAntennas.length < 2;
    const hasDuplicateBurst = reads.length > 6;

    if (isWeak || isLowCount) {
      factors.push(`Expected EPC observed, but RF capture is below nominal quality thresholds.`);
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

      analyses.push({
        epc,
        asnNumber: asn.asnNumber,
        expectedInAsn: true,
        status: 'Verify Required',
        category: 'Weak / Intermittent Signal',
        confidenceScore: 62,
        readCount: totalReadCount,
        uniqueAntennas,
        avgRssiDbm: avgRssi,
        minRssiDbm: minRssi,
        maxRssiDbm: maxRssi,
        firstSeen,
        lastSeen,
        withinPassageWindow,
        stationaryPersistenceDetected,
        passageProbability: 66,
        uncertaintyNote:
          'Weak or intermittent signal could indicate partial RF occlusion or distant coupling from adjacent staging.',
        explanationFactors: factors,
        recommendedAction:
          'Verify carton presence with handheld scan before final receipt approval.',
        modelLabel: 'Simulated Rules Engine v1.0',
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
        aiRecommendation: 'Confirm physical carton via barcode or handheld UHF check.',
        resolved: false,
      });
      continue;
    }

    // Nominal Received
    factors.push(
      `Observed ${totalReadCount} reads across ${uniqueAntennas.length} portal antennas (ANT-${uniqueAntennas.join(
        ', '
      )}).`
    );
    factors.push(`Healthy mean signal strength (${avgRssi} dBm, peak ${maxRssi} dBm).`);
    if (passage.direction === 'Inbound' && withinPassageWindow) {
      factors.push('Observations align with IR-1 → IR-2 inbound break-beam passage window.');
    } else if (passage.direction === 'Idle') {
      factors.push('Note: No IR gate event recorded yet; verification relies on RF reads only.');
    }
    if (hasDuplicateBurst) {
      factors.push(
        `Session deduplication consolidated ${reads.length} raw bursts within the ${settings.dedupWindowSeconds}s window.`
      );
    }

    const confidence =
      passage.direction === 'Inbound' && withinPassageWindow
        ? Math.min(99, 86 + uniqueAntennas.length * 3)
        : 76;

    analyses.push({
      epc,
      asnNumber: asn.asnNumber,
      expectedInAsn: true,
      status: passage.direction === 'Idle' ? 'Verify Required' : 'Received',
      category: 'Confirmed Receipt',
      confidenceScore: confidence,
      readCount: totalReadCount,
      uniqueAntennas,
      avgRssiDbm: avgRssi,
      minRssiDbm: minRssi,
      maxRssiDbm: maxRssi,
      firstSeen,
      lastSeen,
      withinPassageWindow,
      stationaryPersistenceDetected: false,
      passageProbability: passage.direction === 'Inbound' ? 97 : 74,
      uncertaintyNote:
        passage.direction === 'Inbound'
          ? 'Multi-antenna RF capture aligns with optical inbound transit.'
          : 'Awaiting optical IR confirmation to finalize inbound transit direction.',
      explanationFactors: factors,
      recommendedAction:
        passage.direction === 'Inbound'
          ? 'Eligible for automated receiving preview.'
          : 'Trigger or verify IR gate passage before committing receipt.',
      modelLabel: 'Simulated Rules Engine v1.0',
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
        aiRecommendation: 'Handled automatically by session deduplication window.',
        resolved: true,
      });
    }
  }

  // Determine stack light & overall summary
  const hasHighRisk = analyses.some(
    (a) =>
      a.category === 'Reverse Passage Hold' ||
      a.status === 'Not Observed' ||
      a.status === 'Extra'
  );
  const hasVerify = analyses.some((a) => a.status === 'Verify Required');

  let stackLight: 'Green' | 'Amber' | 'Red' = 'Green';
  if (passage.direction === 'Outbound / Reverse') {
    stackLight = 'Red';
  } else if (hasHighRisk || hasVerify || analyses.length === 0) {
    stackLight = 'Amber';
  }

  const receivedCount = analyses.filter((a) => a.status === 'Received').length;
  const verifyCount = analyses.filter(
    (a) => a.status === 'Verify Required' || a.status === 'Not Observed'
  ).length;
  const extraCount = analyses.filter((a) => a.status === 'Extra').length;

  const overallSummary =
    stackLight === 'Green'
      ? `All ${receivedCount}/${asn.expectedCartonCount} expected cartons verified inbound (simulated rules). Ready for WMS Sandbox preview.`
      : stackLight === 'Red'
      ? `Reverse pallet passage detected on ${asn.asnNumber}. Inbound receipt held for operator verification.`
      : `${receivedCount}/${asn.expectedCartonCount} received · ${verifyCount} require verification · ${extraCount} extra detected.`;

  return {
    passage,
    analyses,
    exceptions,
    stackLight,
    overallSummary,
  };
}
