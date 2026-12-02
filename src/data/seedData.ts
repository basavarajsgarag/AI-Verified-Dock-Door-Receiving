import {
  AsnRecord,
  AuditLogEntry,
  IrSensorEvent,
  OperatorInspectionRecord,
  RfidReadEvent,
  ScenarioId,
  VerificationSettings,
  WmsSandboxReceipt,
} from '../types/receiving';

export const DEFAULT_SETTINGS: VerificationSettings = {
  dedupWindowSeconds: 15,
  weakRssiThresholdDbm: -68,
  minReadCountThreshold: 3,
  stationaryPersistenceSeconds: 12,
  autoAcceptConfidenceThreshold: 85,
  activeSessionId: 'SESS-DOCK04-20261116',
  readerId: 'SIM-UHF-PORTAL-04',
  dockDoorId: 'Dock Door 04 (Pickering Pilot)',
  hardwareMode: {
    rfid: 'Simulated',
    sensors: 'Simulated',
    database: 'LocalStorage',
    wms: 'Sandbox',
  },
};

export const INITIAL_ASNS: AsnRecord[] = [
  {
    id: 'asn-1001',
    asnNumber: 'ASN-1001',
    supplier: 'NorthStar Precision Components Ltd.',
    shipmentReference: 'BOL-2026-88412',
    dockDoor: 'Dock Door 04 (Pickering Pilot)',
    expectedCartonCount: 5,
    expectedEpcs: ['EPC001', 'EPC002', 'EPC003', 'EPC004', 'EPC005'],
    cartonDetails: [
      {
        epc: 'EPC001',
        sku: 'SKU-4012-A',
        description: 'Servo Actuator Assembly (Box 1/5)',
        packagingClass: 'Standard Corrugated',
        expectedQty: 1,
      },
      {
        epc: 'EPC002',
        sku: 'SKU-4018-B',
        description: 'Optical Encoder Module Kit (Box 2/5)',
        packagingClass: 'High-Density Electronics',
        expectedQty: 1,
      },
      {
        epc: 'EPC003',
        sku: 'SKU-4025-C',
        description: 'PLC Power Distribution Rail (Box 3/5)',
        packagingClass: 'Standard Corrugated',
        expectedQty: 1,
      },
      {
        epc: 'EPC004',
        sku: 'SKU-4090-M',
        description: 'Shielded Control Enclosure (Box 4/5)',
        packagingClass: 'Metal-Shielded Chassis',
        expectedQty: 1,
      },
      {
        epc: 'EPC005',
        sku: 'SKU-4104-L',
        description: 'Thermal Coolant Cartridge Pack (Box 5/5)',
        packagingClass: 'Liquid-Bearing Container',
        expectedQty: 1,
      },
    ],
    arrivalStatus: 'In Receiving',
    scheduledArrival: '2026-11-16T08:00:00Z',
    notes: 'Primary pilot shipment for Dock Door 04 verification tests.',
    isSimulated: true,
  },
  {
    id: 'asn-1002',
    asnNumber: 'ASN-1002',
    supplier: 'Great Lakes Fasteners & Hardware',
    shipmentReference: 'BOL-2026-88439',
    dockDoor: 'Dock Door 02',
    expectedCartonCount: 4,
    expectedEpcs: ['EPC101', 'EPC102', 'EPC103', 'EPC104'],
    cartonDetails: [
      {
        epc: 'EPC101',
        sku: 'SKU-7100-F',
        description: 'M8 Stainless Flange Bolts (Case 1)',
        packagingClass: 'Metal-Shielded Chassis',
        expectedQty: 1,
      },
      {
        epc: 'EPC102',
        sku: 'SKU-7100-F',
        description: 'M8 Stainless Flange Bolts (Case 2)',
        packagingClass: 'Metal-Shielded Chassis',
        expectedQty: 1,
      },
      {
        epc: 'EPC103',
        sku: 'SKU-7112-G',
        description: 'Torque Calibration Washers (Case 3)',
        packagingClass: 'Standard Corrugated',
        expectedQty: 1,
      },
      {
        epc: 'EPC104',
        sku: 'SKU-7140-H',
        description: 'Portal Mounting Brackets (Case 4)',
        packagingClass: 'Metal-Shielded Chassis',
        expectedQty: 1,
      },
    ],
    arrivalStatus: 'Expected',
    scheduledArrival: '2026-11-16T10:30:00Z',
    notes: 'Staged for afternoon dock slot.',
    isSimulated: true,
  },
  {
    id: 'asn-1003',
    asnNumber: 'ASN-1003',
    supplier: 'Kestrel Packaging & Labels Corp.',
    shipmentReference: 'BOL-2026-88370',
    dockDoor: 'Dock Door 04 (Pickering Pilot)',
    expectedCartonCount: 3,
    expectedEpcs: ['EPC201', 'EPC202', 'EPC203'],
    cartonDetails: [
      {
        epc: 'EPC201',
        sku: 'SKU-2001-T',
        description: 'UHF Passive Thermal Labels (Roll Pack)',
        packagingClass: 'Standard Corrugated',
        expectedQty: 1,
      },
      {
        epc: 'EPC202',
        sku: 'SKU-2004-T',
        description: 'On-Metal RFID Hard Tags (Case)',
        packagingClass: 'High-Density Electronics',
        expectedQty: 1,
      },
      {
        epc: 'EPC203',
        sku: 'SKU-2010-P',
        description: 'Pallet Wrap & Corner Guards',
        packagingClass: 'Standard Corrugated',
        expectedQty: 1,
      },
    ],
    arrivalStatus: 'Committed (Sandbox)',
    scheduledArrival: '2026-11-15T14:20:00Z',
    notes: 'Completed earlier simulated receipt run.',
    isSimulated: true,
  },
];

export const INITIAL_WMS_RECEIPTS: WmsSandboxReceipt[] = [
  {
    id: 'rcpt-2026-0098',
    receiptNumber: 'SBX-RCPT-0098',
    asnNumber: 'ASN-1003',
    supplier: 'Kestrel Packaging & Labels Corp.',
    shipmentReference: 'BOL-2026-88370',
    committedAt: '2026-11-15T14:42:10Z',
    approvedBy: 'M. Vance (Dock Lead)',
    palletDirection: 'Inbound',
    environmentLabel: 'WMS SANDBOX (SIMULATED)',
    notes: 'All 3 cartons verified via RFID portal + IR inbound confirmation.',
    lines: [
      {
        epc: 'EPC201',
        sku: 'SKU-2001-T',
        description: 'UHF Passive Thermal Labels (Roll Pack)',
        verificationSource: 'RFID + IR Confirmed',
        finalStatus: 'Accepted',
        avgRssiDbm: -49,
      },
      {
        epc: 'EPC202',
        sku: 'SKU-2004-T',
        description: 'On-Metal RFID Hard Tags (Case)',
        verificationSource: 'RFID + IR Confirmed',
        finalStatus: 'Accepted',
        avgRssiDbm: -53,
      },
      {
        epc: 'EPC203',
        sku: 'SKU-2010-P',
        description: 'Pallet Wrap & Corner Guards',
        verificationSource: 'RFID + IR Confirmed',
        finalStatus: 'Accepted',
        avgRssiDbm: -47,
      },
    ],
  },
];

export const INITIAL_INSPECTIONS: OperatorInspectionRecord[] = [];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'aud-001',
    timestamp: '2026-11-15T14:42:10Z',
    actor: 'M. Vance (Dock Lead)',
    action: 'Committed Simulated Receipt',
    target: 'ASN-1003 / SBX-RCPT-0098',
    details: '3/3 cartons accepted in WMS Sandbox after inbound optical gate confirmation.',
    category: 'WMS Sandbox',
  },
  {
    id: 'aud-002',
    timestamp: '2026-11-16T08:05:00Z',
    actor: 'System Simulator',
    action: 'Loaded Pilot Baseline Scenario',
    target: 'ASN-1001',
    details: 'Initialized Dock Door 04 receiving session with simulated correct shipment telemetry.',
    category: 'Scenario',
  },
];

export interface ScenarioMetadata {
  id: ScenarioId;
  label: string;
  shortLabel: string;
  description: string;
  expectedOutcome: string;
}

export const SCENARIO_CATALOG: ScenarioMetadata[] = [
  {
    id: 'correct_shipment',
    label: '1. Correct Shipment (All 5 EPCs)',
    shortLabel: 'Correct Shipment',
    description:
      'Pallet passes IR-1 then IR-2 inbound. All five ASN-1001 cartons read cleanly across multiple portal antennas.',
    expectedOutcome: '5 Received · Inbound Confirmed · Auto-Accept Recommended',
  },
  {
    id: 'unread_carton',
    label: '2. One Unread Carton (EPC004 Occluded)',
    shortLabel: 'Unread Carton',
    description:
      'Pallet passes inbound, but shielded carton EPC004 produces no portal reads. Engine flags uncertainty instead of claiming physical absence.',
    expectedOutcome: '4 Received · EPC004 Not Observed (Verify Required)',
  },
  {
    id: 'extra_carton',
    label: '3. One Extra Carton (EPC901 Unlisted)',
    shortLabel: 'Extra Carton',
    description:
      'All 5 expected cartons read alongside unexpected EPC901 moving across Antennas 1, 2, and 4 during the IR transit window.',
    expectedOutcome: '5 Received · EPC901 Flagged as Extra',
  },
  {
    id: 'stationary_stray',
    label: '4. Stationary Nearby Tag (EPC888 Stray)',
    shortLabel: 'Stationary Stray Tag',
    description:
      'ASN-1001 passes inbound cleanly, while adjacent rack tag EPC888 emits weak, flat single-antenna reads outside the IR transit window.',
    expectedOutcome: '5 Received · EPC888 Classified Possible Stray Read',
  },
  {
    id: 'reverse_passage',
    label: '5. Reverse Pallet Passage (Outbound)',
    shortLabel: 'Reverse Passage',
    description:
      'IR-2 triggers before IR-1, indicating pallet pull-back / outbound movement across the dock portal.',
    expectedOutcome: 'Reverse Passage Alert · Receipt Blocked Pending Inspection',
  },
];

function offsetIso(baseMs: number, deltaMs: number): string {
  return new Date(baseMs + deltaMs).toISOString();
}

export function generateScenarioTelemetry(
  scenario: ScenarioId,
  sessionId: string,
  readerId: string
): {
  rfidEvents: RfidReadEvent[];
  irEvents: IrSensorEvent[];
  transitSummary: string;
} {
  const nowMs = Date.now();
  const baseMs = nowMs - 8000; // 8 seconds ago so timestamps are recent and clear
  const transitSeqId = `TR-${Math.floor(baseMs / 1000)}`;

  const irEvents: IrSensorEvent[] = [];
  const rfidEvents: RfidReadEvent[] = [];

  const pushRead = (
    epc: string,
    deltaMs: number,
    antenna: 1 | 2 | 3 | 4,
    rssiDbm: number,
    readCount: number
  ) => {
    rfidEvents.push({
      id: `rfid-${epc}-${deltaMs}-${antenna}-${Math.random().toString(36).slice(2, 6)}`,
      sessionId,
      epc,
      timestamp: offsetIso(baseMs, deltaMs),
      antenna,
      rssiDbm,
      readCount,
      readerId,
      source: 'Simulated UHF Reader',
    });
  };

  if (scenario === 'reverse_passage') {
    // IR-2 triggers BEFORE IR-1
    irEvents.push(
      {
        id: `ir-${transitSeqId}-1`,
        sensorId: 'IR-2',
        sensorLabel: 'Inner Dock Gate',
        state: 'Interrupted',
        timestamp: offsetIso(baseMs, 2400),
        transitSequenceId: transitSeqId,
        source: 'Simulated IR Gate',
      },
      {
        id: `ir-${transitSeqId}-2`,
        sensorId: 'IR-2',
        sensorLabel: 'Inner Dock Gate',
        state: 'Cleared',
        timestamp: offsetIso(baseMs, 3500),
        transitSequenceId: transitSeqId,
        source: 'Simulated IR Gate',
      },
      {
        id: `ir-${transitSeqId}-3`,
        sensorId: 'IR-1',
        sensorLabel: 'Outer Yard Gate',
        state: 'Interrupted',
        timestamp: offsetIso(baseMs, 3800),
        transitSequenceId: transitSeqId,
        source: 'Simulated IR Gate',
      },
      {
        id: `ir-${transitSeqId}-4`,
        sensorId: 'IR-1',
        sensorLabel: 'Outer Yard Gate',
        state: 'Cleared',
        timestamp: offsetIso(baseMs, 4900),
        transitSequenceId: transitSeqId,
        source: 'Simulated IR Gate',
      }
    );

    const epcs = ['EPC001', 'EPC002', 'EPC003', 'EPC004', 'EPC005'];
    epcs.forEach((epc, idx) => {
      pushRead(epc, 2600 + idx * 120, 2, -52 - (idx % 3), 3);
      pushRead(epc, 3300 + idx * 110, 1, -48 - (idx % 4), 4);
      pushRead(epc, 4100 + idx * 90, 3, -55 - (idx % 2), 2);
    });

    return {
      rfidEvents,
      irEvents,
      transitSummary: 'Simulated reverse pallet passage: IR-2 triggered 1.4s before IR-1.',
    };
  }

  // Standard inbound optical gate sequence: IR-1 -> IR-2
  irEvents.push(
    {
      id: `ir-${transitSeqId}-1`,
      sensorId: 'IR-1',
      sensorLabel: 'Outer Yard Gate',
      state: 'Interrupted',
      timestamp: offsetIso(baseMs, 2500),
      transitSequenceId: transitSeqId,
      source: 'Simulated IR Gate',
    },
    {
      id: `ir-${transitSeqId}-2`,
      sensorId: 'IR-1',
      sensorLabel: 'Outer Yard Gate',
      state: 'Cleared',
      timestamp: offsetIso(baseMs, 3700),
      transitSequenceId: transitSeqId,
      source: 'Simulated IR Gate',
    },
    {
      id: `ir-${transitSeqId}-3`,
      sensorId: 'IR-2',
      sensorLabel: 'Inner Dock Gate',
      state: 'Interrupted',
      timestamp: offsetIso(baseMs, 3900),
      transitSequenceId: transitSeqId,
      source: 'Simulated IR Gate',
    },
    {
      id: `ir-${transitSeqId}-4`,
      sensorId: 'IR-2',
      sensorLabel: 'Inner Dock Gate',
      state: 'Cleared',
      timestamp: offsetIso(baseMs, 5100),
      transitSequenceId: transitSeqId,
      source: 'Simulated IR Gate',
    }
  );

  const activeExpected =
    scenario === 'unread_carton'
      ? ['EPC001', 'EPC002', 'EPC003', 'EPC005'] // EPC004 omitted (RF occlusion / unread)
      : ['EPC001', 'EPC002', 'EPC003', 'EPC004', 'EPC005'];

  activeExpected.forEach((epc, idx) => {
    pushRead(epc, 2650 + idx * 100, 1, -52 - (idx % 3), 3);
    pushRead(epc, 3250 + idx * 95, 2, -47 - (idx % 4), 4);
    pushRead(epc, 3950 + idx * 90, 3, -50 - (idx % 3), 3);
    if (idx % 2 === 0) {
      pushRead(epc, 4450 + idx * 80, 4, -55, 2);
    }
  });

  if (scenario === 'extra_carton') {
    // Unexpected EPC901 rides on the same pallet through the portal
    pushRead('EPC901', 2800, 1, -50, 3);
    pushRead('EPC901', 3450, 2, -46, 4);
    pushRead('EPC901', 4200, 4, -51, 2);
  }

  if (scenario === 'stationary_stray') {
    // EPC888 is sitting stationary on an adjacent staging rack 2.5m from Antenna 1
    // Observed BEFORE, DURING, and AFTER the IR transit window with weak, flat RSSI on ANT-1 only
    pushRead('EPC888', 200, 1, -72, 1);
    pushRead('EPC888', 1500, 1, -73, 1);
    pushRead('EPC888', 3300, 1, -71, 1);
    pushRead('EPC888', 5800, 1, -72, 1);
    pushRead('EPC888', 7100, 1, -74, 1);
  }

  const summaryMap: Record<Exclude<ScenarioId, 'reverse_passage'>, string> = {
    correct_shipment: 'Simulated inbound passage: all 5 ASN-1001 EPCs observed cleanly across portal antennas.',
    unread_carton: 'Simulated inbound passage with EPC004 occluded (0 reads).',
    extra_carton: 'Simulated inbound passage with unexpected carton EPC901 detected in transit window.',
    stationary_stray: 'Simulated inbound passage plus stationary adjacent-rack stray tag EPC888.',
  };

  return {
    rfidEvents,
    irEvents,
    transitSummary: summaryMap[scenario],
  };
}
