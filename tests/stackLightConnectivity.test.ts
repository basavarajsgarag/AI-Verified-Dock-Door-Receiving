import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  evaluateStackLightState,
  runAiVerificationEngine,
} from '../src/engine/verificationEngine';
import { LiveApiClient, LiveApiHttpError } from '../src/adapters/liveApiClient';
import {
  ApiConnectionStatus,
  AsnRecord,
  IrSensorEvent,
  RfidReadEvent,
  VerificationSettings,
} from '../src/types/receiving';

const BASE_SETTINGS: VerificationSettings = {
  operatingMode: 'live',
  apiHost: 'http://127.0.0.1:4000',
  rfidLatestUrl: 'http://127.0.0.1:4000/api/v1/gateway/uhfrfid/telemetry/latest',
  rfidHistoryUrl: 'http://127.0.0.1:4000/api/v1/gateway/uhfrfid/telemetry/history',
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

const SAMPLE_ASN: AsnRecord = {
  id: 'asn-1',
  asnNumber: 'ASN-1001',
  supplier: 'Apex Packaging',
  shipmentReference: 'BOL-901',
  dockDoor: 'Dock Door 04',
  scheduledArrival: '2026-12-07T09:00:00.000Z',
  expectedCartonCount: 2,
  expectedEpcs: ['EPC001', 'EPC002'],
  cartonDetails: [
    {
      epc: 'EPC001',
      sku: 'SKU-101',
      description: 'Thermal Printers',
      expectedQty: 1,
      packagingClass: 'Standard Corrugated',
    },
    {
      epc: 'EPC002',
      sku: 'SKU-102',
      description: 'Barcode Scanners',
      expectedQty: 1,
      packagingClass: 'Standard Corrugated',
    },
  ],
  arrivalStatus: 'In Receiving',
};

const INBOUND_IR_EVENTS: IrSensorEvent[] = [
  {
    id: 'ir-1',
    transitSequenceId: 'seq-1',
    sensorId: 'IR-1',
    sensorLabel: 'Outer Yard',
    state: 'Interrupted',
    timestamp: '2026-12-07T10:00:00.000Z',
    source: 'Live IR',
  },
  {
    id: 'ir-2',
    transitSequenceId: 'seq-1',
    sensorId: 'IR-2',
    sensorLabel: 'Inner Dock',
    state: 'Interrupted',
    timestamp: '2026-12-07T10:00:01.000Z',
    source: 'Live IR',
  },
  {
    id: 'ir-3',
    transitSequenceId: 'seq-1',
    sensorId: 'IR-1',
    sensorLabel: 'Outer Yard',
    state: 'Cleared',
    timestamp: '2026-12-07T10:00:02.000Z',
    source: 'Live IR',
  },
  {
    id: 'ir-4',
    transitSequenceId: 'seq-1',
    sensorId: 'IR-2',
    sensorLabel: 'Inner Dock',
    state: 'Cleared',
    timestamp: '2026-12-07T10:00:03.000Z',
    source: 'Live IR',
  },
];

const REVERSE_IR_EVENTS: IrSensorEvent[] = [
  {
    id: 'ir-r1',
    transitSequenceId: 'seq-rev',
    sensorId: 'IR-2',
    sensorLabel: 'Inner Dock',
    state: 'Interrupted',
    timestamp: '2026-12-07T10:05:00.000Z',
    source: 'Live IR',
  },
  {
    id: 'ir-r2',
    transitSequenceId: 'seq-rev',
    sensorId: 'IR-1',
    sensorLabel: 'Outer Yard',
    state: 'Interrupted',
    timestamp: '2026-12-07T10:05:01.000Z',
    source: 'Live IR',
  },
];

const HEALTHY_READS: RfidReadEvent[] = [
  {
    id: 'r-1',
    sessionId: '',
    epc: 'EPC001',
    timestamp: '2026-12-07T10:00:01.200Z',
    antenna: 1,
    rssiDbm: -48,
    readCount: 3,
    readerId: 'UHF-01',
    source: 'Live UHF',
  },
  {
    id: 'r-2',
    sessionId: '',
    epc: 'EPC001',
    timestamp: '2026-12-07T10:00:01.600Z',
    antenna: 2,
    rssiDbm: -46,
    readCount: 3,
    readerId: 'UHF-01',
    source: 'Live UHF',
  },
  {
    id: 'r-3',
    sessionId: '',
    epc: 'EPC002',
    timestamp: '2026-12-07T10:00:01.400Z',
    antenna: 1,
    rssiDbm: -49,
    readCount: 3,
    readerId: 'UHF-01',
    source: 'Live UHF',
  },
  {
    id: 'r-4',
    sessionId: '',
    epc: 'EPC002',
    timestamp: '2026-12-07T10:00:01.800Z',
    antenna: 2,
    rssiDbm: -47,
    readCount: 3,
    readerId: 'UHF-01',
    source: 'Live UHF',
  },
];

const CONNECTED_STATUS: ApiConnectionStatus = {
  state: 'connected',
  message: 'Connected to live gateway',
  lastSyncedAt: '2026-12-07T10:00:04.000Z',
  latencyMs: 24,
};

const CONNECTING_STATUS: ApiConnectionStatus = {
  state: 'connecting',
  message: 'Connecting to live gateway...',
  lastSyncedAt: null,
  latencyMs: null,
};

const UNCONFIGURED_STATUS: ApiConnectionStatus = {
  state: 'unconfigured',
  message: 'No live API host configured.',
  lastSyncedAt: null,
  latencyMs: null,
};

const ERROR_STATUS: ApiConnectionStatus = {
  state: 'error',
  message: 'Live API error: Request timed out after 8000ms',
  lastSyncedAt: null,
  latencyMs: null,
};

test('Connected API state returns Green when clear and Amber/Red when verification or safety holds exist', () => {
  // No ASN, API connected -> Green
  const noAsnResult = runAiVerificationEngine(
    undefined,
    [],
    [],
    BASE_SETTINGS,
    { connectionStatus: CONNECTED_STATUS, operatingMode: 'live' }
  );
  assert.equal(noAsnResult.stackLight, 'Green');
  assert.equal(noAsnResult.operationalStatus, 'LIVE');

  // Verified ASN with Inbound IR and all expected tags -> Green
  const verifiedResult = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS,
    INBOUND_IR_EVENTS,
    BASE_SETTINGS,
    { connectionStatus: CONNECTED_STATUS, operatingMode: 'live' }
  );
  assert.equal(verifiedResult.stackLight, 'Green');
  assert.equal(verifiedResult.operationalStatus, 'LIVE');
  assert.equal(verifiedResult.exceptions.length, 0);

  // Missing carton -> Amber Verification Hold
  const missingResult = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS.filter((r) => r.epc === 'EPC001'),
    INBOUND_IR_EVENTS,
    BASE_SETTINGS,
    { connectionStatus: CONNECTED_STATUS, operatingMode: 'live' }
  );
  assert.equal(missingResult.stackLight, 'Amber');

  // Reverse passage -> Red Reverse Passage Hold
  const reverseResult = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS,
    REVERSE_IR_EVENTS,
    BASE_SETTINGS,
    { connectionStatus: CONNECTED_STATUS, operatingMode: 'live' }
  );
  assert.equal(reverseResult.stackLight, 'Red');

  // Outstanding operator-rejected hold blocks Green even if metrics look clean
  const rejectedHoldHealth = evaluateStackLightState({
    connectionStatus: CONNECTED_STATUS,
    operatingMode: 'live',
    passageDirection: 'Inbound',
    hasActiveAsn: true,
    asnNumber: SAMPLE_ASN.asnNumber,
    expectedCartonCount: SAMPLE_ASN.expectedCartonCount,
    analysesCount: 2,
    receivedCount: 2,
    verifyCount: 0,
    extraCount: 0,
    hasHighRisk: false,
    hasVerify: false,
    unresolvedHoldCount: 1,
  });
  assert.equal(rejectedHoldHealth.stackLight, 'Amber');
});

test('Disconnected / unconfigured / connecting / demo states NEVER show Green', () => {
  for (const status of [UNCONFIGURED_STATUS, CONNECTING_STATUS]) {
    const noAsn = runAiVerificationEngine(undefined, [], [], BASE_SETTINGS, {
      connectionStatus: status,
      operatingMode: 'live',
    });
    assert.equal(noAsn.stackLight, 'Amber');
    assert.notEqual(noAsn.stackLight, 'Green');

    const withHealthyData = runAiVerificationEngine(
      SAMPLE_ASN,
      HEALTHY_READS,
      INBOUND_IR_EVENTS,
      BASE_SETTINGS,
      { connectionStatus: status, operatingMode: 'live' }
    );
    assert.equal(withHealthyData.stackLight, 'Amber');
    assert.notEqual(withHealthyData.stackLight, 'Green');
  }

  // Demo mode must never claim live Green status
  const demoResult = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS,
    INBOUND_IR_EVENTS,
    { ...BASE_SETTINGS, operatingMode: 'demo' },
    { connectionStatus: CONNECTED_STATUS, operatingMode: 'demo' }
  );
  assert.equal(demoResult.stackLight, 'Amber');
  assert.equal(demoResult.operationalStatus, 'SIMULATED');
});

test('Failed API state forces Red fault even when no ASN is selected or stale healthy reads exist', () => {
  const failedNoAsn = runAiVerificationEngine(undefined, [], [], BASE_SETTINGS, {
    connectionStatus: ERROR_STATUS,
    operatingMode: 'live',
  });
  assert.equal(failedNoAsn.stackLight, 'Red');
  assert.equal(failedNoAsn.operationalStatus, 'OFFLINE');
  assert.match(failedNoAsn.overallSummary, /offline|error/i);

  const failedWithStaleHealthyReads = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS,
    INBOUND_IR_EVENTS,
    BASE_SETTINGS,
    { connectionStatus: ERROR_STATUS, operatingMode: 'live' }
  );
  assert.equal(failedWithStaleHealthyReads.stackLight, 'Red');
  assert.equal(failedWithStaleHealthyReads.operationalStatus, 'OFFLINE');
  assert.notEqual(failedWithStaleHealthyReads.stackLight, 'Green');
});

test('Recovered API state restores Green ONLY after connectivity recovers AND no holds remain', () => {
  // 1. Healthy connected -> Green
  const step1 = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS,
    INBOUND_IR_EVENTS,
    BASE_SETTINGS,
    { connectionStatus: CONNECTED_STATUS, operatingMode: 'live' }
  );
  assert.equal(step1.stackLight, 'Green');

  // 2. Connectivity lost -> Red
  const step2 = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS,
    INBOUND_IR_EVENTS,
    BASE_SETTINGS,
    { connectionStatus: ERROR_STATUS, operatingMode: 'live' }
  );
  assert.equal(step2.stackLight, 'Red');

  // 3a. Connectivity recovers BUT ASN has an unread carton hold -> stays Amber (NOT Green)
  const step3Held = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS.filter((r) => r.epc === 'EPC001'),
    INBOUND_IR_EVENTS,
    BASE_SETTINGS,
    { connectionStatus: CONNECTED_STATUS, operatingMode: 'live' }
  );
  assert.equal(step3Held.stackLight, 'Amber');

  // 3b. Connectivity recovers BUT reverse passage hold exists -> stays Red
  const step3Reverse = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS,
    REVERSE_IR_EVENTS,
    BASE_SETTINGS,
    { connectionStatus: CONNECTED_STATUS, operatingMode: 'live' }
  );
  assert.equal(step3Reverse.stackLight, 'Red');

  // 4. Connectivity confirmed AND all cartons verified inbound -> Green restored
  const step4Recovered = runAiVerificationEngine(
    SAMPLE_ASN,
    HEALTHY_READS,
    INBOUND_IR_EVENTS,
    BASE_SETTINGS,
    { connectionStatus: CONNECTED_STATUS, operatingMode: 'live' }
  );
  assert.equal(step4Recovered.stackLight, 'Green');
});

test('LiveApiClient handles HTTP 503 failure, timeouts, /latest failures, and recovery', async (t) => {
  let serverMode: 'ok' | 'error503' | 'hangLatest' | 'latest500History200' = 'error503';
  const pendingSockets = new Set<http.ServerResponse>();

  const server = http.createServer((req, res) => {
    const url = req.url || '';
    if (serverMode === 'error503') {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Gateway unavailable' }));
      return;
    }

    if (serverMode === 'hangLatest' && url.includes('/latest')) {
      pendingSockets.add(res);
      res.on('close', () => pendingSockets.delete(res));
      return; // Intentionally hang until timeout aborts request
    }

    if (serverMode === 'latest500History200' && url.includes('/latest')) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Reader hardware fault' }));
      return;
    }

    if (url.includes('/latest')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: true,
          data: {
            received_at: '2026-12-07T10:00:02.000Z',
            data: [
              {
                epc: 'EPC001',
                ant: 1,
                rssi: 82,
                count: 3,
                serialno: 'RDR-04',
                timestamp: '2026-12-07T10:00:01.000Z',
              },
            ],
          },
        })
      );
      return;
    }

    if (url.includes('/history')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, count: 0, data: [] }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  t.after(async () => {
    for (const res of pendingSockets) {
      res.destroy();
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const client = new LiveApiClient(baseUrl, '', '', 250);

  // 1. Failed state: HTTP 503
  serverMode = 'error503';
  await assert.rejects(() => client.fetchAll(), (err: unknown) => {
    assert(err instanceof LiveApiHttpError);
    assert.equal(err.status, 503);
    return true;
  });

  // 2. Timeout state: hanging /latest endpoint must abort within ~250ms
  serverMode = 'hangLatest';
  await assert.rejects(() => client.fetchAll(), /timed out/i);

  // 3. Partial failure: /latest returning HTTP 500 must NOT be masked by /history HTTP 200
  serverMode = 'latest500History200';
  await assert.rejects(() => client.fetchAll(), (err: unknown) => {
    assert(err instanceof LiveApiHttpError);
    assert.equal(err.status, 500);
    return true;
  });

  // 4. Recovered state: gateway returns HTTP 200 telemetry again
  serverMode = 'ok';
  const recovered = await client.fetchAll();
  assert.equal(recovered.rfidEvents.length, 1);
  assert.equal(recovered.rfidEvents[0].epc, 'EPC001');
  assert.equal(recovered.readerSerial, 'RDR-04');

  // Unreachable port -> network error rejection
  const unreachableClient = new LiveApiClient('http://127.0.0.1:1', '', '', 250);
  await assert.rejects(() => unreachableClient.fetchAll());
});
