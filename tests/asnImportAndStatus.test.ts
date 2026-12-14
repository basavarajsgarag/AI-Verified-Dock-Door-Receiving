import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  normalizeAsnArrivalStatus,
  parseAsnFileBuffer,
} from '../src/engine/asnImportParser';
import { deriveAsnProgressAndStatus } from '../src/engine/asnStatusEngine';
import { runAiVerificationEngine } from '../src/engine/verificationEngine';
import type {
  AsnRecord,
  IrSensorEvent,
  OperatorInspectionRecord,
  RfidReadEvent,
  VerificationSettings,
  WmsReceipt,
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

function makeWorkbookBuffer(
  rows: Record<string, unknown>[],
  bookType: 'xlsx' | 'xls'
): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'ASNs');
  const out = XLSX.write(wb, { type: 'array', bookType }) as ArrayBuffer | Uint8Array;
  const view = out instanceof ArrayBuffer ? new Uint8Array(out) : out;
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

function makeRfidRead(
  epc: string,
  overrides: Partial<RfidReadEvent> = {}
): RfidReadEvent {
  return {
    id: `read-${epc}`,
    sessionId: 'SESSION-TEST',
    epc,
    readerId: 'UHF-GATEWAY',
    antenna: 1,
    rssiDbm: -48,
    readCount: 6,
    timestamp: '2026-12-11T10:00:00.000Z',
    source: 'rfid-latest',
    ...overrides,
  };
}

test('normalizeAsnArrivalStatus maps ERP/WMS status synonyms cleanly', () => {
  assert.equal(normalizeAsnArrivalStatus('Receiving'), 'In Receiving');
  assert.equal(normalizeAsnArrivalStatus('In Progress'), 'In Receiving');
  assert.equal(normalizeAsnArrivalStatus('Verify Required'), 'Verification Required');
  assert.equal(normalizeAsnArrivalStatus('On Hold / Exception'), 'Verification Required');
  assert.equal(normalizeAsnArrivalStatus('Completed'), 'Verified');
  assert.equal(normalizeAsnArrivalStatus('Posted'), 'Committed');
  assert.equal(normalizeAsnArrivalStatus(''), 'Expected');
});

test('parseAsnFileBuffer parses binary .xls and .xlsx files with multi-row grouping and flexible headers', () => {
  const rows = [
    {
      'ASN #': 'ASN-7001',
      Vendor: 'Northwind Logistics',
      BOL: 'BOL-7001',
      Dock: '4',
      Status: 'Receiving',
      EPC: 'E200001722110001',
    },
    {
      'ASN #': 'ASN-7001',
      Vendor: 'Northwind Logistics',
      BOL: 'BOL-7001',
      Dock: '4',
      Status: 'Receiving',
      EPC: 'E200001722110002',
    },
    {
      'ASN #': 'ASN-7002',
      Vendor: 'Contoso Freight',
      BOL: 'BOL-7002',
      Dock: 'Dock Door 02',
      Status: 'Verify Required',
      EPCs: 'E200001722110003|E200001722110004',
    },
    {
      'ASN #': 'ASN-7003',
      Vendor: 'Apex Supply',
      Status: 'Completed',
      Expected: '3',
    },
    {
      'ASN #': 'ASN-7004',
      Vendor: 'Summit Parts',
      Status: 'Posted',
      EPC: 'E200001722110005',
    },
  ];

  for (const ext of ['xls', 'xlsx'] as const) {
    const buf = makeWorkbookBuffer(rows, ext);
    const parsed = parseAsnFileBuffer(`inbound_manifest.${ext}`, buf);
    assert.equal(parsed.detectedFormat, ext);
    assert.equal(parsed.records.length, 4);

    const r1 = parsed.records.find((r) => r.asnNumber === 'ASN-7001');
    assert.ok(r1);
    assert.equal(r1.supplier, 'Northwind Logistics');
    assert.equal(r1.dockDoor, 'Dock Door 04');
    assert.equal(r1.arrivalStatus, 'In Receiving');
    assert.deepEqual(r1.expectedEpcs, ['E200001722110001', 'E200001722110002']);
    assert.equal(r1.expectedCartonCount, 2);

    const r2 = parsed.records.find((r) => r.asnNumber === 'ASN-7002');
    assert.ok(r2);
    assert.equal(r2.arrivalStatus, 'Verification Required');
    assert.deepEqual(r2.expectedEpcs, ['E200001722110003', 'E200001722110004']);

    const r3 = parsed.records.find((r) => r.asnNumber === 'ASN-7003');
    assert.ok(r3);
    assert.equal(r3.arrivalStatus, 'Verified');
    assert.equal(r3.expectedCartonCount, 3);
    assert.equal(r3.expectedEpcs.length, 3);

    const r4 = parsed.records.find((r) => r.asnNumber === 'ASN-7004');
    assert.ok(r4);
    assert.equal(r4.arrivalStatus, 'Committed');
  }
});

test('parseAsnFileBuffer parses CSV and JSON payloads', () => {
  const csv = [
    'ASN Number,Supplier,BOL,Dock Door,Status,Expected EPCs',
    'ASN-8001,"Acme, Inc.",BOL-8001,Dock Door 01,Expected,"EPC-1|EPC-2"',
  ].join('\n');
  const csvRes = parseAsnFileBuffer(
    'manifest.csv',
    new TextEncoder().encode(csv).buffer
  );
  assert.equal(csvRes.detectedFormat, 'csv');
  assert.equal(csvRes.records.length, 1);
  assert.equal(csvRes.records[0].supplier, 'Acme, Inc.');
  assert.deepEqual(csvRes.records[0].expectedEpcs, ['EPC-1', 'EPC-2']);

  const jsonRes = parseAsnFileBuffer(
    'manifest.json',
    new TextEncoder().encode(
      JSON.stringify([
        {
          asnNumber: 'ASN-8002',
          supplier: 'Blue Ridge',
          arrivalStatus: 'Verified',
          expectedEpcs: ['EPC-9', 'EPC-10'],
        },
      ])
    ).buffer
  );
  assert.equal(jsonRes.detectedFormat, 'json');
  assert.equal(jsonRes.records[0].arrivalStatus, 'Verified');
  assert.equal(jsonRes.records[0].expectedCartonCount, 2);
});

test('parseAsnFileBuffer preserves 12-digit numeric EPCs without scientific notation and groups continuation rows', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['ASN #', 'Supplier', 'Tag ID'],
    ['ASN-9001', 'Gateway Corp', 202202110051],
    ['', '', '000000000000000000110600'],
    ['', '', '0x30341ADB10521280257A10A9'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  const view = out instanceof ArrayBuffer ? new Uint8Array(out) : out;
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);

  const parsed = parseAsnFileBuffer('numeric_ids.xlsx', copy.buffer);
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].asnNumber, 'ASN-9001');
  assert.deepEqual(parsed.records[0].expectedEpcs, [
    '202202110051',
    '000000000000000000110600',
    '30341ADB10521280257A10A9',
  ]);
});

test('deriveAsnProgressAndStatus preserves uploaded statuses without telemetry and transitions cleanly across all 5 states', () => {
  const makeAsn = (
    asnNumber: string,
    arrivalStatus: AsnRecord['arrivalStatus'],
    epcs = ['EPC-A', 'EPC-B']
  ): AsnRecord => ({
    id: asnNumber,
    asnNumber,
    supplier: 'Test Supplier',
    shipmentReference: `BOL-${asnNumber}`,
    dockDoor: 'Dock Door 04',
    expectedCartonCount: epcs.length,
    expectedEpcs: epcs,
    cartonDetails: [],
    arrivalStatus,
    scheduledArrival: '2026-12-11T10:00:00.000Z',
  });

  // 1. Uploaded statuses without telemetry remain intact for all 5 tabs
  for (const status of [
    'Expected',
    'In Receiving',
    'Verification Required',
    'Verified',
    'Committed',
  ] as const) {
    const res = deriveAsnProgressAndStatus({
      asn: makeAsn(`ASN-${status}`, status),
      isActiveAsn: false,
      rfidEvents: [],
      irEvents: [],
      inspections: [],
      dismissedExceptionEpcs: [],
      wmsReceipts: [],
      settings: BASE_SETTINGS,
    });
    assert.equal(res.derivedStatus, status);
    if (status === 'Verified' || status === 'Committed') {
      assert.equal(res.arrivedCount, 2);
      assert.equal(res.detectedCount, 2);
      assert.equal(res.missingCount, 0);
    }
  }

  // Selecting an already-Verified ASN while unrelated dock tags are present does not downgrade it
  const verifiedSelectedWithOtherReads = deriveAsnProgressAndStatus({
    asn: makeAsn('ASN-VERIFIED-UPLOADED', 'Verified'),
    isActiveAsn: true,
    rfidEvents: [makeRfidRead('EPC-UNRELATED-999')],
    irEvents: [],
    inspections: [],
    dismissedExceptionEpcs: [],
    wmsReceipts: [],
    settings: BASE_SETTINGS,
    sensorsSupported: false,
  });
  assert.equal(verifiedSelectedWithOtherReads.derivedStatus, 'Verified');
  assert.equal(verifiedSelectedWithOtherReads.detectedCount, 2);

  // 2. Expected -> In Receiving on partial healthy read
  const partialReceiving = deriveAsnProgressAndStatus({
    asn: makeAsn('ASN-LIVE-1', 'Expected'),
    isActiveAsn: true,
    rfidEvents: [makeRfidRead('EPC-A')],
    irEvents: [],
    inspections: [],
    dismissedExceptionEpcs: [],
    wmsReceipts: [],
    settings: BASE_SETTINGS,
    sensorsSupported: false,
  });
  assert.equal(partialReceiving.derivedStatus, 'In Receiving');
  assert.equal(partialReceiving.detectedCount, 1);
  assert.equal(partialReceiving.missingCount, 1);
  assert.equal(partialReceiving.epcStates['EPC-A'], 'Arrived');
  assert.equal(partialReceiving.epcStates['EPC-B'], 'Expected');

  // 3. Verification Required when weak RSSI or stray tag occurs
  const weakReadHold = deriveAsnProgressAndStatus({
    asn: makeAsn('ASN-LIVE-2', 'Expected'),
    isActiveAsn: true,
    rfidEvents: [
      makeRfidRead('EPC-A', { rssiDbm: -75, readCount: 2 }),
      makeRfidRead('EPC-B'),
    ],
    irEvents: [],
    inspections: [],
    dismissedExceptionEpcs: [],
    wmsReceipts: [],
    settings: BASE_SETTINGS,
    sensorsSupported: false,
  });
  assert.equal(weakReadHold.derivedStatus, 'Verification Required');
  assert.equal(weakReadHold.epcStates['EPC-A'], 'Verify');
  assert.equal(weakReadHold.epcStates['EPC-B'], 'Arrived');

  // 3b. Verification Required when IR gate completes passage with missing carton
  const irCompletedMissing: IrSensorEvent[] = [
    {
      id: 'ir-1',
      sensorId: 'IR-1',
      sensorLabel: 'Dock Entry Beam',
      state: 'Interrupted',
      timestamp: '2026-12-11T10:00:00.000Z',
      transitSequenceId: 'SEQ-1',
      source: 'test',
    },
    {
      id: 'ir-2',
      sensorId: 'IR-2',
      sensorLabel: 'Dock Exit Beam',
      state: 'Interrupted',
      timestamp: '2026-12-11T10:00:01.000Z',
      transitSequenceId: 'SEQ-1',
      source: 'test',
    },
    {
      id: 'ir-3',
      sensorId: 'IR-1',
      sensorLabel: 'Dock Entry Beam',
      state: 'Cleared',
      timestamp: '2026-12-11T10:00:03.000Z',
      transitSequenceId: 'SEQ-1',
      source: 'test',
    },
    {
      id: 'ir-4',
      sensorId: 'IR-2',
      sensorLabel: 'Dock Exit Beam',
      state: 'Cleared',
      timestamp: '2026-12-11T10:00:04.000Z',
      transitSequenceId: 'SEQ-1',
      source: 'test',
    },
  ];
  const irMissingHold = deriveAsnProgressAndStatus({
    asn: makeAsn('ASN-LIVE-2B', 'Expected'),
    isActiveAsn: true,
    rfidEvents: [makeRfidRead('EPC-A')],
    irEvents: irCompletedMissing,
    inspections: [],
    dismissedExceptionEpcs: [],
    wmsReceipts: [],
    settings: BASE_SETTINGS,
    sensorsSupported: true,
  });
  assert.equal(irMissingHold.derivedStatus, 'Verification Required');

  // 4. Verified when all expected EPCs arrive cleanly (or approved by inspection)
  const verifiedClean = deriveAsnProgressAndStatus({
    asn: makeAsn('ASN-LIVE-3', 'Expected'),
    isActiveAsn: true,
    rfidEvents: [makeRfidRead('EPC-A'), makeRfidRead('EPC-B')],
    irEvents: [],
    inspections: [],
    dismissedExceptionEpcs: [],
    wmsReceipts: [],
    settings: BASE_SETTINGS,
    sensorsSupported: false,
  });
  assert.equal(verifiedClean.derivedStatus, 'Verified');
  assert.equal(verifiedClean.arrivedCount, 2);
  assert.equal(verifiedClean.detectedCount, 2);
  assert.equal(verifiedClean.missingCount, 0);

  const approvedInspections: OperatorInspectionRecord[] = [
    {
      id: 'ins-1',
      asnNumber: 'ASN-LIVE-3B',
      epc: 'EPC-A',
      exceptionType: 'Weak / Intermittent Read',
      physicalResult: 'Confirmed Present',
      rescanResult: 'Handheld Scan Matched',
      manualBarcode: 'BAR-A',
      correctiveAction: 'Accepted at dock',
      comments: 'Verified physically',
      operatorName: 'Op 1',
      decision: 'Approved',
      inspectedAt: '2026-12-11T10:05:00.000Z',
    },
  ];
  const verifiedWithInspection = deriveAsnProgressAndStatus({
    asn: makeAsn('ASN-LIVE-3B', 'Expected'),
    isActiveAsn: true,
    rfidEvents: [
      makeRfidRead('EPC-A', { rssiDbm: -75, readCount: 1 }),
      makeRfidRead('EPC-B'),
    ],
    irEvents: [],
    inspections: approvedInspections,
    dismissedExceptionEpcs: [],
    wmsReceipts: [],
    settings: BASE_SETTINGS,
    sensorsSupported: false,
  });
  assert.equal(verifiedWithInspection.derivedStatus, 'Verified');

  // 5. Committed when matching WMS receipt exists
  const receipts: WmsReceipt[] = [
    {
      id: 'wms-1',
      receiptNumber: 'WMS-REC-1',
      asnNumber: 'ASN-LIVE-4',
      supplier: 'Test Supplier',
      shipmentReference: 'BOL-ASN-LIVE-4',
      committedAt: '2026-12-11T10:10:00.000Z',
      approvedBy: 'Manager',
      palletDirection: 'Inbound',
      notes: 'Committed',
      lines: [
        {
          epc: 'EPC-A',
          sku: 'SKU-1',
          description: 'Carton A',
          verificationSource: 'RFID + IR Confirmed',
          finalStatus: 'Accepted',
          avgRssiDbm: -48,
        },
        {
          epc: 'EPC-B',
          sku: 'SKU-2',
          description: 'Carton B',
          verificationSource: 'RFID + IR Confirmed',
          finalStatus: 'Accepted',
          avgRssiDbm: -49,
        },
      ],
    },
  ];
  const committed = deriveAsnProgressAndStatus({
    asn: makeAsn('ASN-LIVE-4', 'Expected'),
    isActiveAsn: true,
    rfidEvents: [makeRfidRead('EPC-A'), makeRfidRead('EPC-B')],
    irEvents: [],
    inspections: [],
    dismissedExceptionEpcs: [],
    wmsReceipts: receipts,
    settings: BASE_SETTINGS,
    sensorsSupported: false,
  });
  assert.equal(committed.derivedStatus, 'Committed');
  assert.equal(committed.arrivedCount, 2);
});

test('runAiVerificationEngine marks all 10+ clean expected EPCs as Received on UHF-only gateways (sensorsSupported=false)', () => {
  const tenEpcs = Array.from({ length: 10 }, (_, i) => `30341ADB10521280257A100${i}`);
  const asn: AsnRecord = {
    id: 'asn-10',
    asnNumber: 'ASN-TEN',
    supplier: 'Ten Pack Supplier',
    shipmentReference: 'BOL-TEN',
    dockDoor: 'Dock Door 04',
    expectedCartonCount: tenEpcs.length,
    expectedEpcs: tenEpcs,
    cartonDetails: [],
    arrivalStatus: 'Expected',
    scheduledArrival: '2026-12-11T10:00:00.000Z',
  };
  const reads = tenEpcs.map((epc) => makeRfidRead(epc, { readCount: 5, rssiDbm: -50 }));

  const verification = runAiVerificationEngine(asn, reads, [], BASE_SETTINGS, {
    connectionStatus: {
      state: 'connected',
      message: 'Connected',
      lastSyncedAt: '2026-12-11T10:00:00.000Z',
      latencyMs: 15,
    },
    operatingMode: 'live',
    sensorsSupported: false,
  });

  const receivedCount = verification.analyses.filter(
    (a) => a.expectedInAsn && a.status === 'Received'
  ).length;
  assert.equal(receivedCount, 10);

  const progress = deriveAsnProgressAndStatus({
    asn,
    isActiveAsn: true,
    rfidEvents: reads,
    irEvents: [],
    inspections: [],
    dismissedExceptionEpcs: [],
    wmsReceipts: [],
    settings: BASE_SETTINGS,
    sensorsSupported: false,
  });
  assert.equal(progress.arrivedCount, 10);
  assert.equal(progress.derivedStatus, 'Verified');
});
