import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server';
import { canAccessNavSection, hasPermission } from '../src/engine/authUtils';
import {
  buildOverrideRecords,
  computeSensorAndSignalDrift,
  DEFAULT_ALERT_RULES,
  evaluateSystemAlerts,
} from '../src/engine/monitoringEngine';
import {
  AiImageVerificationResult,
  ApiConnectionStatus,
  IrSensorEvent,
  OperatorInspectionRecord,
  RfidReadEvent,
} from '../src/types/receiving';

async function startTestServer(authStorePath: string) {
  const app = await createApp({ attachVite: false, authStorePath });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { server, baseUrl };
}

test('Auth bootstrap, RBAC enforcement, invalid payloads, and admin user management', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aperture-auth-test-'));
  const storePath = path.join(tmpDir, 'auth-users.json');
  const { server, baseUrl } = await startTestServer(storePath);

  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  // 1. Initial auth status requires first-run admin bootstrap
  const status1 = await fetch(`${baseUrl}/api/auth/status`);
  assert.equal(status1.status, 200);
  const status1Json = (await status1.json()) as {
    needsInitialSetup: boolean;
    envAdminPasscodeConfigured: boolean;
    userCount: number;
  };
  assert.equal(status1Json.needsInitialSetup, true);
  assert.equal(status1Json.envAdminPasscodeConfigured, false);
  assert.equal(status1Json.userCount, 0);

  // 2. Unauthenticated access to protected routes is rejected with 401
  const unauthUsers = await fetch(`${baseUrl}/api/auth/users`);
  assert.equal(unauthUsers.status, 401);

  const unauthAi = await fetch(`${baseUrl}/api/ai-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageDataUrl: 'data:image/png;base64,AAAA' }),
  });
  assert.equal(unauthAi.status, 401);

  // 3. Bootstrap first Admin account
  const bootstrapRes = await fetch(`${baseUrl}/api/auth/bootstrap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'rootadmin',
      displayName: 'Lead Admin',
      password: 'StrongPassword!2026',
    }),
  });
  assert.equal(bootstrapRes.status, 201);
  const bootstrapJson = (await bootstrapRes.json()) as {
    token: string;
    user: { role: string; username: string };
  };
  assert.equal(bootstrapJson.user.role, 'Admin');
  assert.ok(bootstrapJson.token);
  const adminToken = bootstrapJson.token;

  // 4. Duplicate bootstrap is blocked with 403
  const dupBootstrap = await fetch(`${baseUrl}/api/auth/bootstrap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'attacker',
      displayName: 'Attacker',
      password: 'AnotherPassword!2026',
    }),
  });
  assert.equal(dupBootstrap.status, 403);

  // 5. Invalid password login fails with 401
  const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'rootadmin',
      password: 'WrongPassword!',
    }),
  });
  assert.equal(badLogin.status, 401);

  // 6. Admin creates an Operator account
  const createOp = await fetch(`${baseUrl}/api/auth/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      username: 'dockop1',
      displayName: 'Dock Operator 1',
      password: 'OperatorPass!2026',
      role: 'Operator',
    }),
  });
  assert.equal(createOp.status, 201);

  // 7. Operator logs in and is denied Admin-only endpoints (403)
  const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'dockop1',
      password: 'OperatorPass!2026',
    }),
  });
  assert.equal(opLogin.status, 200);
  const opJson = (await opLogin.json()) as {
    token: string;
    user: { role: string };
  };
  assert.equal(opJson.user.role, 'Operator');

  const opListUsers = await fetch(`${baseUrl}/api/auth/users`, {
    headers: { Authorization: `Bearer ${opJson.token}` },
  });
  assert.equal(opListUsers.status, 403);

  // 8. Authenticated invalid AI payload fails gracefully with 400 (no silent failure)
  const badAiPayload = await fetch(`${baseUrl}/api/ai-verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${opJson.token}`,
    },
    body: JSON.stringify({ imageDataUrl: 'not-a-data-url' }),
  });
  assert.equal(badAiPayload.status, 400);
});

test('Role-based navigation and action matrix restricts Governance & Admin actions', () => {
  assert.equal(canAccessNavSection('Operator', 'overview'), true);
  assert.equal(canAccessNavSection('Operator', 'settings'), true);
  assert.equal(canAccessNavSection('Manager', 'reports'), true);
  assert.equal(canAccessNavSection('Admin', 'monitoring'), true);

  assert.equal(hasPermission('Operator', 'manage_asn'), false);
  assert.equal(hasPermission('Operator', 'edit_system_settings'), false);
  assert.equal(hasPermission('Operator', 'view_model_performance'), false);
  assert.equal(hasPermission('Manager', 'view_model_performance'), true);
  assert.equal(hasPermission('Manager', 'configure_alert_rules'), true);
  assert.equal(hasPermission('Manager', 'manage_users'), false);
  assert.equal(hasPermission('Admin', 'manage_users'), true);
});

test('Monitoring engine detects RSSI drift, disconnect faults, abstentions, and operator overrides', () => {
  const rfidEvents: RfidReadEvent[] = [
    // Older strong baseline reads
    {
      id: 'b1',
      sessionId: '',
      epc: 'EPC001',
      timestamp: '2026-12-08T09:00:00.000Z',
      antenna: 1,
      rssiDbm: -48,
      readCount: 4,
      readerId: 'UHF-01',
      source: 'Live UHF',
    },
    {
      id: 'b2',
      sessionId: '',
      epc: 'EPC002',
      timestamp: '2026-12-08T09:01:00.000Z',
      antenna: 2,
      rssiDbm: -50,
      readCount: 4,
      readerId: 'UHF-01',
      source: 'Live UHF',
    },
    // Recent attenuated reads (significant -18 dBm drop)
    {
      id: 'r1',
      sessionId: '',
      epc: 'EPC001',
      timestamp: '2026-12-08T09:10:00.000Z',
      antenna: 1,
      rssiDbm: -66,
      readCount: 2,
      readerId: 'UHF-01',
      source: 'Live UHF',
    },
    {
      id: 'r2',
      sessionId: '',
      epc: 'EPC002',
      timestamp: '2026-12-08T09:11:00.000Z',
      antenna: 1,
      rssiDbm: -69,
      readCount: 2,
      readerId: 'UHF-01',
      source: 'Live UHF',
    },
  ];

  const irEvents: IrSensorEvent[] = [
    {
      id: 'ir-inc',
      transitSequenceId: 'seq-incomplete',
      sensorId: 'IR-1',
      sensorLabel: 'Outer Yard',
      state: 'Interrupted',
      timestamp: '2026-12-08T09:10:05.000Z',
      source: 'Live IR',
    },
  ];

  const aiAnalyses: AiImageVerificationResult[] = [
    {
      id: 'ai-1',
      fileName: 'pallet-blur.jpg',
      imagePreviewUrl: 'data:image/png;base64,AAAA',
      asnNumber: 'ASN-1001',
      dockDoor: 'Dock Door 04',
      model: 'gemini-4-hydrogen',
      analyzedAt: '2026-12-08T09:12:00.000Z',
      conditionStatus: 'Unclear Image',
      rawConfidencePct: 58,
      calibratedConfidencePct: 48,
      overallConfidencePct: 48,
      confidenceCategory: 'Needs Check',
      confidenceSource: 'Structured Logit Calibration',
      calibrationTemperature: 1.15,
      abstained: true,
      abstentionReason: 'Heavy motion blur prevented confident identification.',
      classProbabilities: {
        Pass: 0.16,
        'Attention Required': 0.24,
        'Damage / Exception Detected': 0.12,
        'Unclear Image': 0.48,
      },
      summary: 'Blur prevented wrap verification.',
      decisionReasons: ['Motion blur detected'],
      supportingEvidence: ['Unreadable pallet corner label'],
      visibleCartonEstimate: 0,
      palletWrapStatus: 'Obscured',
      visibleIdentifiers: [],
      findings: [],
      recommendedActions: ['Manual operator inspection required.'],
      operatorOverride: {
        decision: 'Approved',
        operatorName: 'Dock Operator 1',
        reason: 'Manual handheld check confirmed 5 intact cartons.',
        overriddenAt: '2026-12-08T09:13:00.000Z',
        finalOutcome: 'Manually Approved Override',
      },
    },
  ];

  const inspections: OperatorInspectionRecord[] = [
    {
      id: 'insp-1',
      asnNumber: 'ASN-1001',
      epc: 'EPC003',
      exceptionType: 'Weak / Intermittent',
      originalRecommendation: 'Verify carton physically due to low RSSI.',
      physicalResult: 'Confirmed Present',
      rescanResult: 'Handheld Scan Matched',
      manualBarcode: 'SSCC-9001',
      correctiveAction: 'Rescanned with handheld gun',
      comments: 'Foil pouch adjacent',
      operatorName: 'Dock Operator 1',
      decision: 'Approved',
      inspectedAt: '2026-12-08T09:14:00.000Z',
    },
  ];

  const drift = computeSensorAndSignalDrift({
    rfidEvents,
    irEvents,
    aiAnalyses,
    rules: DEFAULT_ALERT_RULES,
  });

  assert.equal(drift.hasRfidData, true);
  assert.equal(drift.hasDriftBaseline, true);
  assert.equal(drift.rssiDriftStatus, 'Critical Drift');
  assert.equal(drift.incompleteIrSequences, 1);
  assert.equal(drift.aiAbstentionRatePct, 100);

  const overrides = buildOverrideRecords(inspections, aiAnalyses);
  assert.equal(overrides.length, 2);
  assert.equal(overrides[0].sourceType, 'Deterministic Rule Engine');
  assert.equal(overrides[1].sourceType, 'AI Visual');

  const disconnectedStatus: ApiConnectionStatus = {
    state: 'error',
    message: 'Gateway unreachable',
    lastSyncedAt: null,
    latencyMs: null,
  };

  const alerts = evaluateSystemAlerts({
    operatingMode: 'live',
    connectionStatus: disconnectedStatus,
    passage: {
      direction: 'Outbound / Reverse',
      status: 'Reverse Passage Alert',
      windowStartMs: Date.parse('2026-12-08T09:09:59.000Z'),
      windowEndMs: Date.parse('2026-12-08T09:10:03.000Z'),
      ir1FirstMs: Date.parse('2026-12-08T09:10:02.000Z'),
      ir2FirstMs: Date.parse('2026-12-08T09:10:00.000Z'),
      sequenceSummary: 'IR-2 interrupted before IR-1.',
    },
    drift,
    aiAnalyses,
    overrides,
    rules: DEFAULT_ALERT_RULES,
    acknowledgedAlertIds: [],
  });

  const categories = new Set(alerts.map((a) => a.category));
  assert.ok(categories.has('Connectivity'));
  assert.ok(categories.has('Safety Gate'));
  assert.ok(categories.has('Signal Drift'));
  assert.ok(categories.has('AI Validation'));
});
