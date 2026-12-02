import {
  AsnRecord,
  AuditLogEntry,
  IrSensorEvent,
  OperatorInspectionRecord,
  RfidReadEvent,
  WmsReceipt,
} from '../types/receiving';

export interface LiveTelemetryPayload {
  asns: AsnRecord[];
  rfidEvents: RfidReadEvent[];
  irEvents: IrSensorEvent[];
  inspections: OperatorInspectionRecord[];
  wmsReceipts: WmsReceipt[];
  auditLogs: AuditLogEntry[];
}

function normalizeBaseUrl(rawHost: string): string {
  return rawHost.trim().replace(/\/+$/, '');
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!response.ok) {
    let detail = '';
    try {
      const text = await response.text();
      detail = text ? ` — ${text.slice(0, 160)}` : '';
    } catch {
      detail = '';
    }
    throw new Error(`HTTP ${response.status} ${response.statusText}${detail}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export class LiveApiClient {
  private readonly baseUrl: string;

  constructor(apiHost: string) {
    this.baseUrl = normalizeBaseUrl(apiHost);
  }

  isConfigured(): boolean {
    return this.baseUrl.length > 0;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  async testHealth(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    if (!this.isConfigured()) {
      throw new Error('API Host URL is empty.');
    }
    const start = performance.now();
    const res = await fetch(`${this.baseUrl}/health`, { method: 'GET' });
    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      throw new Error(`Health check failed with HTTP ${res.status} (${res.statusText}).`);
    }
    return {
      ok: true,
      latencyMs,
      message: `Connected to ${this.baseUrl} (${latencyMs} ms).`,
    };
  }

  async fetchAsns(): Promise<AsnRecord[]> {
    return fetchJson<AsnRecord[]>(`${this.baseUrl}/asns`);
  }

  async createAsn(payload: Omit<AsnRecord, 'id'>): Promise<AsnRecord> {
    return fetchJson<AsnRecord>(`${this.baseUrl}/asns`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateAsn(asn: AsnRecord): Promise<AsnRecord> {
    return fetchJson<AsnRecord>(`${this.baseUrl}/asns/${encodeURIComponent(asn.id)}`, {
      method: 'PUT',
      body: JSON.stringify(asn),
    });
  }

  async deleteAsn(id: string): Promise<void> {
    return fetchJson<void>(`${this.baseUrl}/asns/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async importAsns(records: Omit<AsnRecord, 'id'>[]): Promise<AsnRecord[]> {
    return fetchJson<AsnRecord[]>(`${this.baseUrl}/asns/import`, {
      method: 'POST',
      body: JSON.stringify({ records }),
    });
  }

  async fetchRfidEvents(sessionId?: string): Promise<RfidReadEvent[]> {
    const query = sessionId
      ? `?sessionId=${encodeURIComponent(sessionId)}`
      : '';
    return fetchJson<RfidReadEvent[]>(`${this.baseUrl}/rfid-events${query}`);
  }

  async fetchSensorEvents(): Promise<IrSensorEvent[]> {
    return fetchJson<IrSensorEvent[]>(`${this.baseUrl}/sensor-events`);
  }

  async fetchInspections(): Promise<OperatorInspectionRecord[]> {
    return fetchJson<OperatorInspectionRecord[]>(`${this.baseUrl}/inspections`);
  }

  async submitInspection(
    payload: Omit<OperatorInspectionRecord, 'id' | 'inspectedAt'>
  ): Promise<OperatorInspectionRecord> {
    return fetchJson<OperatorInspectionRecord>(`${this.baseUrl}/inspections`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async dismissException(payload: {
    asnNumber: string;
    epc: string;
    reason: string;
  }): Promise<void> {
    return fetchJson<void>(`${this.baseUrl}/exceptions/dismiss`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async fetchWmsReceipts(): Promise<WmsReceipt[]> {
    return fetchJson<WmsReceipt[]>(`${this.baseUrl}/wms/receipts`);
  }

  async commitWmsReceipt(payload: {
    asnNumber: string;
    approvedBy: string;
    notes: string;
    palletDirection: string;
    lines: WmsReceipt['lines'];
  }): Promise<WmsReceipt> {
    return fetchJson<WmsReceipt>(`${this.baseUrl}/wms/receipts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async fetchAuditLogs(): Promise<AuditLogEntry[]> {
    return fetchJson<AuditLogEntry[]>(`${this.baseUrl}/audit-logs`);
  }

  async fetchAll(): Promise<LiveTelemetryPayload> {
    const [asns, rfidEvents, irEvents, inspections, wmsReceipts, auditLogs] =
      await Promise.all([
        this.fetchAsns(),
        this.fetchRfidEvents(),
        this.fetchSensorEvents(),
        this.fetchInspections(),
        this.fetchWmsReceipts(),
        this.fetchAuditLogs(),
      ]);

    return {
      asns: Array.isArray(asns) ? asns : [],
      rfidEvents: Array.isArray(rfidEvents) ? rfidEvents : [],
      irEvents: Array.isArray(irEvents) ? irEvents : [],
      inspections: Array.isArray(inspections) ? inspections : [],
      wmsReceipts: Array.isArray(wmsReceipts) ? wmsReceipts : [],
      auditLogs: Array.isArray(auditLogs) ? auditLogs : [],
    };
  }
}
