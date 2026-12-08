import {
  AsnRecord,
  AuditLogEntry,
  IrSensorEvent,
  OperatorInspectionRecord,
  RfidReadEvent,
  WmsReceipt,
} from '../types/receiving';

export const DEFAULT_GATEWAY_HOST = 'https://gateway.apertureventurestudio.com';
export const DEFAULT_RFID_LATEST_PATH = '/api/v1/gateway/uhfrfid/telemetry/latest';
export const DEFAULT_RFID_HISTORY_PATH = '/api/v1/gateway/uhfrfid/telemetry/history';
export const DEFAULT_REQUEST_TIMEOUT_MS = 8000;

export class LiveApiHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'LiveApiHttpError';
    this.status = status;
  }
}

export interface LiveTelemetryPayload {
  asns: AsnRecord[];
  rfidEvents: RfidReadEvent[];
  latestBatchReceivedAt: string | null;
  latestBatchCount: number;
  historyBatchCount: number;
  readerSerial: string | null;
  irEvents: IrSensorEvent[];
  inspections: OperatorInspectionRecord[];
  wmsReceipts: WmsReceipt[];
  auditLogs: AuditLogEntry[];
  endpointSupport: {
    rfidLatest: boolean;
    rfidHistory: boolean;
    asns: boolean;
    sensors: boolean;
    inspections: boolean;
    wms: boolean;
    auditLogs: boolean;
  };
}

interface GatewayTagItem {
  ant?: number;
  count?: number;
  customcode?: string;
  epc?: string;
  rssi?: number;
  serialno?: string;
  timestamp?: string;
}

interface GatewayBatchPayload {
  received_at?: string;
  data?: GatewayTagItem[];
}

interface GatewayLatestEnvelope {
  success?: boolean;
  data?: GatewayBatchPayload;
}

interface GatewayHistoryEnvelope {
  success?: boolean;
  count?: number;
  max_records_retained?: number;
  data?: GatewayBatchPayload[];
}

function normalizeBaseHost(rawHost: string): string {
  const trimmed = rawHost.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed
    .replace(/\/api\/v1\/gateway\/uhfrfid\/telemetry\/(latest|history)$/i, '')
    .replace(/\/+$/, '');
}

function resolveEndpointUrl(baseHost: string, explicitOrPath: string, defaultPath: string): string {
  const candidate = explicitOrPath.trim();
  if (candidate) {
    if (/^https?:\/\//i.test(candidate)) {
      return candidate.replace(/\/+$/, '');
    }
    if (baseHost) {
      const path = candidate.startsWith('/') ? candidate : `/${candidate}`;
      return `${baseHost}${path}`;
    }
    return candidate;
  }
  if (!baseHost) return '';
  return `${baseHost}${defaultPath}`;
}

function normalizeGatewayTimestamp(rawTimestamp: string | undefined, fallbackReceivedAt?: string): string {
  const raw = (rawTimestamp || '').trim();
  if (raw) {
    let isoCandidate = raw;
    if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/.test(raw)) {
      isoCandidate = raw.replace(/\s+/, 'T');
      if (!/[zZ]|[+-]\d{2}:?\d{2}$/.test(isoCandidate)) {
        isoCandidate += 'Z';
      }
    }
    const parsed = new Date(isoCandidate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  if (fallbackReceivedAt) {
    const fallbackDate = new Date(fallbackReceivedAt);
    if (!Number.isNaN(fallbackDate.getTime())) {
      return fallbackDate.toISOString();
    }
  }

  return new Date().toISOString();
}

function normalizeAntenna(ant: unknown): 1 | 2 | 3 | 4 {
  const n = Number(ant);
  if (n === 2) return 2;
  if (n === 3) return 3;
  if (n === 4) return 4;
  return 1;
}

function normalizeRssiDbm(rawRssi: unknown): { rssiDbm: number; rssiRaw?: number } {
  const num = Number(rawRssi);
  if (!Number.isFinite(num)) {
    return { rssiDbm: -75 };
  }
  // Reader reports positive signal index (e.g. 63..95 where higher = stronger signal).
  // Map positive raw RSSI into standard negative dBm scale (raw - 130 => -67 dBm .. -35 dBm).
  if (num > 0) {
    return {
      rssiDbm: Math.max(-99, Math.min(-25, Math.round(num - 130))),
      rssiRaw: num,
    };
  }
  return {
    rssiDbm: Math.round(num),
    rssiRaw: num,
  };
}

function mapGatewayBatchToEvents(
  batch: GatewayBatchPayload,
  batchType: 'latest' | 'history',
  sourceLabel: string
): RfidReadEvent[] {
  if (!batch || !Array.isArray(batch.data)) return [];
  const receivedAt = batch.received_at || new Date().toISOString();

  return batch.data
    .filter((item) => Boolean(item && item.epc))
    .map((item, idx) => {
      const epc = String(item.epc || '').trim().toUpperCase();
      const antenna = normalizeAntenna(item.ant);
      const timestamp = normalizeGatewayTimestamp(item.timestamp, receivedAt);
      const { rssiDbm, rssiRaw } = normalizeRssiDbm(item.rssi);
      const serialNo = item.serialno ? String(item.serialno).trim() : undefined;
      const count = Math.max(1, Number(item.count) || 1);

      return {
        id: `gw-${epc}-${antenna}-${timestamp}-${idx}`,
        sessionId: receivedAt,
        epc,
        timestamp,
        receivedAt,
        antenna,
        rssiDbm,
        rssiRaw,
        readCount: count,
        readerId: serialNo || 'UHF-GATEWAY',
        serialNo,
        customCode: item.customcode ? String(item.customcode) : undefined,
        source: sourceLabel,
        batchType,
      };
    });
}

function normalizeDirectRfidEvents(payload: unknown): RfidReadEvent[] {
  if (!Array.isArray(payload)) return [];
  return payload
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const epc = String(item.epc || '').trim().toUpperCase();
      const timestamp = normalizeGatewayTimestamp(
        typeof item.timestamp === 'string' ? item.timestamp : undefined
      );
      const antenna = normalizeAntenna(item.antenna ?? item.ant);
      const { rssiDbm, rssiRaw } = normalizeRssiDbm(item.rssiDbm ?? item.rssi);
      return {
        id: String(item.id || `rfid-${epc}-${timestamp}-${idx}`),
        sessionId: String(item.sessionId || ''),
        epc,
        timestamp,
        antenna,
        rssiDbm,
        rssiRaw,
        readCount: Math.max(1, Number(item.readCount ?? item.count) || 1),
        readerId: String(item.readerId || item.serialno || 'UHF-GATEWAY'),
        serialNo: typeof item.serialno === 'string' ? item.serialno : undefined,
        source: String(item.source || 'Live UHF API'),
        batchType: 'latest',
      };
    });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init?.signal;
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(100, timeoutMs));

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function fetchJsonStrict<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<T> {
  const response = await fetchWithTimeout(
    url,
    {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers || {}),
      },
    },
    timeoutMs
  );

  if (!response.ok) {
    let detail = '';
    try {
      const text = await response.text();
      detail = text ? ` — ${text.slice(0, 160)}` : '';
    } catch {
      detail = '';
    }
    throw new LiveApiHttpError(
      response.status,
      `HTTP ${response.status} ${response.statusText}${detail}`
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

async function fetchOptionalJson<T>(
  url: string,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<{ supported: boolean; data: T | null }> {
  if (!url) return { supported: false, data: null };
  try {
    const response = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
      timeoutMs
    );
    if (response.status === 404 || response.status === 405 || response.status === 501) {
      return { supported: false, data: null };
    }
    if (!response.ok) {
      return { supported: false, data: null };
    }
    const json = (await response.json()) as T;
    return { supported: true, data: json };
  } catch {
    return { supported: false, data: null };
  }
}

export class LiveApiClient {
  private readonly baseUrl: string;
  private readonly rfidLatestUrl: string;
  private readonly rfidHistoryUrl: string;
  private readonly timeoutMs: number;

  constructor(
    apiHost: string,
    rfidLatestUrl = '',
    rfidHistoryUrl = '',
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
  ) {
    this.baseUrl = normalizeBaseHost(apiHost);
    this.rfidLatestUrl = resolveEndpointUrl(
      this.baseUrl,
      rfidLatestUrl,
      DEFAULT_RFID_LATEST_PATH
    );
    this.rfidHistoryUrl = resolveEndpointUrl(
      this.baseUrl,
      rfidHistoryUrl,
      DEFAULT_RFID_HISTORY_PATH
    );
    this.timeoutMs = timeoutMs;
  }

  isConfigured(): boolean {
    return (
      this.baseUrl.length > 0 ||
      this.rfidLatestUrl.length > 0 ||
      this.rfidHistoryUrl.length > 0
    );
  }

  getBaseUrl(): string {
    return this.baseUrl || this.rfidLatestUrl || this.rfidHistoryUrl;
  }

  getRfidLatestUrl(): string {
    return this.rfidLatestUrl;
  }

  getRfidHistoryUrl(): string {
    return this.rfidHistoryUrl;
  }

  async testHealth(): Promise<{
    ok: boolean;
    latencyMs: number;
    message: string;
    readerSerial?: string | null;
    latestTags?: number;
    historyBatches?: number;
  }> {
    if (!this.isConfigured()) {
      throw new Error('API Host and UHF RFID endpoint URLs are empty.');
    }

    const start = performance.now();
    const checks: string[] = [];
    let readerSerial: string | null = null;
    let latestTags = 0;
    let historyBatches = 0;

    if (this.rfidLatestUrl) {
      const latestPayload = await fetchJsonStrict<GatewayLatestEnvelope | RfidReadEvent[]>(
        this.rfidLatestUrl,
        { method: 'GET' },
        this.timeoutMs
      );
      if (Array.isArray(latestPayload)) {
        latestTags = latestPayload.length;
        checks.push(`Latest (${latestTags} events)`);
      } else if (latestPayload && latestPayload.data) {
        const items = latestPayload.data.data || [];
        latestTags = items.length;
        readerSerial = items.find((i) => i.serialno)?.serialno || null;
        checks.push(`Latest (${latestTags} tag reads)`);
      }
    }

    if (this.rfidHistoryUrl) {
      const historyPayload = await fetchJsonStrict<GatewayHistoryEnvelope | RfidReadEvent[]>(
        this.rfidHistoryUrl,
        { method: 'GET' },
        this.timeoutMs
      );
      if (Array.isArray(historyPayload)) {
        historyBatches = historyPayload.length;
        checks.push(`History (${historyBatches} events)`);
      } else if (historyPayload && Array.isArray(historyPayload.data)) {
        historyBatches = historyPayload.data.length;
        if (!readerSerial) {
          for (const batch of historyPayload.data) {
            const serial = batch.data?.find((i) => i.serialno)?.serialno;
            if (serial) {
              readerSerial = serial;
              break;
            }
          }
        }
        checks.push(`History (${historyBatches} batches)`);
      }
    }

    const latencyMs = Math.round(performance.now() - start);
    const serialNote = readerSerial ? ` · Reader ${readerSerial}` : '';
    return {
      ok: true,
      latencyMs,
      readerSerial,
      latestTags,
      historyBatches,
      message: `Connected (${latencyMs} ms): ${checks.join(' & ')}${serialNote}.`,
    };
  }

  async fetchUhfRfidTelemetry(): Promise<{
    rfidEvents: RfidReadEvent[];
    latestBatchReceivedAt: string | null;
    latestBatchCount: number;
    historyBatchCount: number;
    readerSerial: string | null;
    rfidLatestSupported: boolean;
    rfidHistorySupported: boolean;
  }> {
    const mergedByKey = new Map<string, RfidReadEvent>();
    let latestBatchReceivedAt: string | null = null;
    let latestBatchCount = 0;
    let historyBatchCount = 0;
    let readerSerial: string | null = null;
    let rfidLatestSupported = false;
    let rfidHistorySupported = false;

    const [latestRes, historyRes] = await Promise.all([
      this.rfidLatestUrl
        ? fetchJsonStrict<GatewayLatestEnvelope | RfidReadEvent[]>(
            this.rfidLatestUrl,
            undefined,
            this.timeoutMs
          )
            .then((data) => ({ ok: true as const, data }))
            .catch((err) => ({ ok: false as const, error: err }))
        : Promise.resolve({ ok: false as const, error: null }),
      this.rfidHistoryUrl
        ? fetchJsonStrict<GatewayHistoryEnvelope | RfidReadEvent[]>(
            this.rfidHistoryUrl,
            undefined,
            this.timeoutMs
          )
            .then((data) => ({ ok: true as const, data }))
            .catch((err) => ({ ok: false as const, error: err }))
        : Promise.resolve({ ok: false as const, error: null }),
    ]);

    if (!latestRes.ok && !historyRes.ok) {
      const err = latestRes.error || historyRes.error;
      throw err instanceof Error
        ? err
        : new Error('Unable to fetch telemetry from configured UHF RFID endpoints.');
    }

    if (this.rfidLatestUrl && !latestRes.ok) {
      const isLatestNotFound =
        latestRes.error instanceof LiveApiHttpError && latestRes.error.status === 404;
      if (!(isLatestNotFound && historyRes.ok)) {
        throw latestRes.error instanceof Error
          ? latestRes.error
          : new Error('Primary UHF RFID /latest endpoint failed.');
      }
    }

    if (latestRes.ok) {
      rfidLatestSupported = true;
      const raw = latestRes.data;
      const events = Array.isArray(raw)
        ? normalizeDirectRfidEvents(raw)
        : raw?.data
        ? mapGatewayBatchToEvents(raw.data, 'latest', 'UHF Gateway /latest')
        : [];
      latestBatchReceivedAt = !Array.isArray(raw) ? raw?.data?.received_at || null : null;
      latestBatchCount = events.length;

      for (const ev of events) {
        if (!readerSerial && ev.serialNo) readerSerial = ev.serialNo;
        const key = `${ev.epc}|${ev.antenna}|${ev.timestamp}|${ev.serialNo || ''}`;
        mergedByKey.set(key, ev);
      }
    }

    if (historyRes.ok) {
      rfidHistorySupported = true;
      const raw = historyRes.data;
      if (Array.isArray(raw)) {
        const events = normalizeDirectRfidEvents(raw);
        historyBatchCount = events.length;
        for (const ev of events) {
          if (!readerSerial && ev.serialNo) readerSerial = ev.serialNo;
          const key = `${ev.epc}|${ev.antenna}|${ev.timestamp}|${ev.serialNo || ''}`;
          if (!mergedByKey.has(key)) {
            mergedByKey.set(key, { ...ev, batchType: 'history', source: 'UHF Gateway /history' });
          }
        }
      } else if (raw && Array.isArray(raw.data)) {
        historyBatchCount = raw.data.length;
        for (const batch of raw.data) {
          const events = mapGatewayBatchToEvents(batch, 'history', 'UHF Gateway /history');
          for (const ev of events) {
            if (!readerSerial && ev.serialNo) readerSerial = ev.serialNo;
            const key = `${ev.epc}|${ev.antenna}|${ev.timestamp}|${ev.serialNo || ''}`;
            if (!mergedByKey.has(key)) {
              mergedByKey.set(key, ev);
            }
          }
        }
      }
    }

    const rfidEvents = Array.from(mergedByKey.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    return {
      rfidEvents,
      latestBatchReceivedAt,
      latestBatchCount,
      historyBatchCount,
      readerSerial,
      rfidLatestSupported,
      rfidHistorySupported,
    };
  }

  async createAsn(payload: Omit<AsnRecord, 'id'>): Promise<AsnRecord> {
    return fetchJsonStrict<AsnRecord>(
      `${this.baseUrl}/asns`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      this.timeoutMs
    );
  }

  async updateAsn(asn: AsnRecord): Promise<AsnRecord> {
    return fetchJsonStrict<AsnRecord>(
      `${this.baseUrl}/asns/${encodeURIComponent(asn.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(asn),
      },
      this.timeoutMs
    );
  }

  async deleteAsn(id: string): Promise<void> {
    return fetchJsonStrict<void>(
      `${this.baseUrl}/asns/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      },
      this.timeoutMs
    );
  }

  async importAsns(records: Omit<AsnRecord, 'id'>[]): Promise<AsnRecord[]> {
    return fetchJsonStrict<AsnRecord[]>(
      `${this.baseUrl}/asns/import`,
      {
        method: 'POST',
        body: JSON.stringify({ records }),
      },
      this.timeoutMs
    );
  }

  async submitInspection(
    payload: Omit<OperatorInspectionRecord, 'id' | 'inspectedAt'>
  ): Promise<OperatorInspectionRecord> {
    return fetchJsonStrict<OperatorInspectionRecord>(
      `${this.baseUrl}/inspections`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      this.timeoutMs
    );
  }

  async dismissException(payload: {
    asnNumber: string;
    epc: string;
    reason: string;
  }): Promise<void> {
    return fetchJsonStrict<void>(
      `${this.baseUrl}/exceptions/dismiss`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      this.timeoutMs
    );
  }

  async commitWmsReceipt(payload: {
    asnNumber: string;
    approvedBy: string;
    notes: string;
    palletDirection: string;
    lines: WmsReceipt['lines'];
  }): Promise<WmsReceipt> {
    return fetchJsonStrict<WmsReceipt>(
      `${this.baseUrl}/wms/receipts`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      this.timeoutMs
    );
  }

  async fetchAll(): Promise<LiveTelemetryPayload> {
    const [
      rfidTelemetry,
      asnsRes,
      sensorsRes,
      inspectionsRes,
      wmsRes,
      auditRes,
    ] = await Promise.all([
      this.fetchUhfRfidTelemetry(),
      fetchOptionalJson<AsnRecord[]>(
        this.baseUrl ? `${this.baseUrl}/asns` : '',
        this.timeoutMs
      ),
      fetchOptionalJson<IrSensorEvent[]>(
        this.baseUrl ? `${this.baseUrl}/sensor-events` : '',
        this.timeoutMs
      ),
      fetchOptionalJson<OperatorInspectionRecord[]>(
        this.baseUrl ? `${this.baseUrl}/inspections` : '',
        this.timeoutMs
      ),
      fetchOptionalJson<WmsReceipt[]>(
        this.baseUrl ? `${this.baseUrl}/wms/receipts` : '',
        this.timeoutMs
      ),
      fetchOptionalJson<AuditLogEntry[]>(
        this.baseUrl ? `${this.baseUrl}/audit-logs` : '',
        this.timeoutMs
      ),
    ]);

    return {
      asns: Array.isArray(asnsRes.data) ? asnsRes.data : [],
      rfidEvents: rfidTelemetry.rfidEvents,
      latestBatchReceivedAt: rfidTelemetry.latestBatchReceivedAt,
      latestBatchCount: rfidTelemetry.latestBatchCount,
      historyBatchCount: rfidTelemetry.historyBatchCount,
      readerSerial: rfidTelemetry.readerSerial,
      irEvents: Array.isArray(sensorsRes.data) ? sensorsRes.data : [],
      inspections: Array.isArray(inspectionsRes.data) ? inspectionsRes.data : [],
      wmsReceipts: Array.isArray(wmsRes.data) ? wmsRes.data : [],
      auditLogs: Array.isArray(auditRes.data) ? auditRes.data : [],
      endpointSupport: {
        rfidLatest: rfidTelemetry.rfidLatestSupported,
        rfidHistory: rfidTelemetry.rfidHistorySupported,
        asns: asnsRes.supported,
        sensors: sensorsRes.supported,
        inspections: inspectionsRes.supported,
        wms: wmsRes.supported,
        auditLogs: auditRes.supported,
      },
    };
  }
}
