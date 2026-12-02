import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEFAULT_GATEWAY_HOST,
  DEFAULT_RFID_HISTORY_PATH,
  DEFAULT_RFID_LATEST_PATH,
  LiveApiClient,
  LiveTelemetryPayload,
} from '../adapters/liveApiClient';
import {
  deduplicateRfidEvents,
  PassageInference,
  runAiVerificationEngine,
} from '../engine/verificationEngine';
import {
  ApiConnectionStatus,
  AsnRecord,
  AuditLogEntry,
  EpcVerificationAnalysis,
  IrSensorEvent,
  NavSection,
  OperatorInspectionRecord,
  ReceivingException,
  RfidReadEvent,
  VerificationSettings,
  WmsReceipt,
  WmsReceiptLine,
} from '../types/receiving';

const SETTINGS_STORAGE_KEY = 'aperture_dock_live_settings_v2';
const USER_ASNS_KEY = 'aperture_dock_user_asns_v1';
const USER_INSPECTIONS_KEY = 'aperture_dock_user_inspections_v1';
const USER_RECEIPTS_KEY = 'aperture_dock_user_receipts_v1';
const USER_AUDIT_KEY = 'aperture_dock_user_audit_v1';

const ENV_API_HOST =
  (import.meta as { env?: Record<string, string> }).env?.VITE_API_HOST?.trim() ||
  DEFAULT_GATEWAY_HOST;

export const DEFAULT_SETTINGS: VerificationSettings = {
  apiHost: ENV_API_HOST,
  rfidLatestUrl: `${ENV_API_HOST.replace(/\/+$/, '')}${DEFAULT_RFID_LATEST_PATH}`,
  rfidHistoryUrl: `${ENV_API_HOST.replace(/\/+$/, '')}${DEFAULT_RFID_HISTORY_PATH}`,
  pollingIntervalMs: 3000,
  autoPoll: true,
  dedupWindowSeconds: 15,
  weakRssiThresholdDbm: -68,
  minReadCountThreshold: 3,
  stationaryPersistenceSeconds: 12,
  autoAcceptConfidenceThreshold: 85,
  activeSessionId: '',
  readerId: 'UHF-GATEWAY',
  dockDoorId: 'Dock Door 04',
};

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadSavedSettings(): VerificationSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<VerificationSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      apiHost: parsed.apiHost?.trim() ? parsed.apiHost : DEFAULT_SETTINGS.apiHost,
      rfidLatestUrl: parsed.rfidLatestUrl?.trim()
        ? parsed.rfidLatestUrl
        : DEFAULT_SETTINGS.rfidLatestUrl,
      rfidHistoryUrl: parsed.rfidHistoryUrl?.trim()
        ? parsed.rfidHistoryUrl
        : DEFAULT_SETTINGS.rfidHistoryUrl,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface ReceivingContextValue {
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  asns: AsnRecord[];
  activeAsnNumber: string;
  setActiveAsnNumber: (asnNumber: string) => void;
  activeAsn: AsnRecord | undefined;
  rfidEvents: RfidReadEvent[];
  annotatedRfidEvents: RfidReadEvent[];
  deduplicatedRfidEvents: RfidReadEvent[];
  duplicateReadCount: number;
  latestBatchReceivedAt: string | null;
  latestBatchCount: number;
  historyBatchCount: number;
  readerSerial: string | null;
  endpointSupport: LiveTelemetryPayload['endpointSupport'];
  irEvents: IrSensorEvent[];
  passage: PassageInference;
  analyses: EpcVerificationAnalysis[];
  exceptions: ReceivingException[];
  stackLight: 'Green' | 'Amber' | 'Red';
  overallSummary: string;
  inspections: OperatorInspectionRecord[];
  wmsReceipts: WmsReceipt[];
  auditLogs: AuditLogEntry[];
  settings: VerificationSettings;
  connectionStatus: ApiConnectionStatus;
  isLoading: boolean;
  lastNotification: { type: 'info' | 'success' | 'warning' | 'error'; text: string } | null;
  clearNotification: () => void;
  refreshAll: () => Promise<void>;
  testApiHost: (
    hostUrl: string,
    rfidLatestUrl?: string,
    rfidHistoryUrl?: string
  ) => Promise<{
    ok: boolean;
    latencyMs: number;
    message: string;
    readerSerial?: string | null;
    latestTags?: number;
    historyBatches?: number;
  }>;
  toggleAutoPoll: () => void;
  triggerIrPassage: (direction: 'Inbound' | 'Reverse') => void;
  emitRfidEvent: (payload: {
    epc: string;
    antenna: 1 | 2 | 3 | 4;
    rssiDbm: number;
    readCount: number;
  }) => void;
  triggerStrayTagBurst: () => void;
  clearRfidLog: () => void;
  addAsn: (asn: Omit<AsnRecord, 'id'>) => Promise<void>;
  updateAsn: (asn: AsnRecord) => Promise<void>;
  deleteAsn: (id: string) => Promise<void>;
  importAsns: (records: Omit<AsnRecord, 'id'>[]) => Promise<void>;
  submitInspection: (
    record: Omit<OperatorInspectionRecord, 'id' | 'inspectedAt'>
  ) => Promise<void>;
  dismissStrayException: (asnNumber: string, epc: string, reason: string) => Promise<void>;
  commitWmsReceipt: (payload: {
    asnNumber: string;
    approvedBy: string;
    notes: string;
    lines: WmsReceiptLine[];
  }) => Promise<void>;
  updateSettings: (next: VerificationSettings) => void;
  selectedInspectionEpc: string | null;
  setSelectedInspectionEpc: (epc: string | null) => void;
}

const ReceivingContext = createContext<ReceivingContextValue | null>(null);

export const ReceivingProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [settings, setSettings] = useState<VerificationSettings>(loadSavedSettings);
  const [asns, setAsns] = useState<AsnRecord[]>(() =>
    loadJsonStorage<AsnRecord[]>(USER_ASNS_KEY, [])
  );
  const [activeAsnNumber, setActiveAsnNumber] = useState<string>(() => {
    const saved = loadJsonStorage<AsnRecord[]>(USER_ASNS_KEY, []);
    return saved[0]?.asnNumber || '';
  });
  const [liveRfidEvents, setLiveRfidEvents] = useState<RfidReadEvent[]>([]);
  const [injectedRfidEvents, setInjectedRfidEvents] = useState<RfidReadEvent[]>([]);
  const [clearedBeforeMs, setClearedBeforeMs] = useState<number | null>(null);
  const [latestBatchReceivedAt, setLatestBatchReceivedAt] = useState<string | null>(null);
  const [latestBatchCount, setLatestBatchCount] = useState<number>(0);
  const [historyBatchCount, setHistoryBatchCount] = useState<number>(0);
  const [readerSerial, setReaderSerial] = useState<string | null>(null);
  const [endpointSupport, setEndpointSupport] = useState<
    LiveTelemetryPayload['endpointSupport']
  >({
    rfidLatest: false,
    rfidHistory: false,
    asns: false,
    sensors: false,
    inspections: false,
    wms: false,
    auditLogs: false,
  });

  const [irEvents, setIrEvents] = useState<IrSensorEvent[]>([]);
  const [inspections, setInspections] = useState<OperatorInspectionRecord[]>(() =>
    loadJsonStorage<OperatorInspectionRecord[]>(USER_INSPECTIONS_KEY, [])
  );
  const [dismissedExceptionEpcs, setDismissedExceptionEpcs] = useState<string[]>([]);
  const [wmsReceipts, setWmsReceipts] = useState<WmsReceipt[]>(() =>
    loadJsonStorage<WmsReceipt[]>(USER_RECEIPTS_KEY, [])
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    loadJsonStorage<AuditLogEntry[]>(USER_AUDIT_KEY, [])
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [selectedInspectionEpc, setSelectedInspectionEpc] = useState<string | null>(null);
  const [lastNotification, setLastNotification] = useState<{
    type: 'info' | 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const [connectionStatus, setConnectionStatus] = useState<ApiConnectionStatus>(() =>
    settings.apiHost.trim() || settings.rfidLatestUrl.trim() || settings.rfidHistoryUrl.trim()
      ? {
          state: 'connecting',
          message: `Connecting to ${settings.apiHost.trim() || settings.rfidLatestUrl.trim()}...`,
          lastSyncedAt: null,
          latencyMs: null,
        }
      : {
          state: 'unconfigured',
          message: 'No live API host configured. Enter your API host URL in Settings.',
          lastSyncedAt: null,
          latencyMs: null,
        }
  );

  const apiClient = useMemo(
    () =>
      new LiveApiClient(
        settings.apiHost,
        settings.rfidLatestUrl,
        settings.rfidHistoryUrl
      ),
    [settings.apiHost, settings.rfidLatestUrl, settings.rfidHistoryUrl]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    if (!endpointSupport.asns) {
      try {
        window.localStorage.setItem(USER_ASNS_KEY, JSON.stringify(asns));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [asns, endpointSupport.asns]);

  useEffect(() => {
    if (!endpointSupport.inspections) {
      try {
        window.localStorage.setItem(USER_INSPECTIONS_KEY, JSON.stringify(inspections));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [inspections, endpointSupport.inspections]);

  useEffect(() => {
    if (!endpointSupport.wms) {
      try {
        window.localStorage.setItem(USER_RECEIPTS_KEY, JSON.stringify(wmsReceipts));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [wmsReceipts, endpointSupport.wms]);

  useEffect(() => {
    if (!endpointSupport.auditLogs) {
      try {
        window.localStorage.setItem(USER_AUDIT_KEY, JSON.stringify(auditLogs));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [auditLogs, endpointSupport.auditLogs]);

  const appendLocalAudit = useCallback(
    (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => {
      setAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          ...entry,
        },
        ...prev,
      ]);
    },
    []
  );

  const refreshAll = useCallback(async () => {
    if (!apiClient.isConfigured()) {
      setLiveRfidEvents([]);
      setIrEvents([]);
      setLatestBatchReceivedAt(null);
      setLatestBatchCount(0);
      setHistoryBatchCount(0);
      setReaderSerial(null);
      setConnectionStatus({
        state: 'unconfigured',
        message: 'No live API host configured. Configure an API Host in Settings to receive live data.',
        lastSyncedAt: null,
        latencyMs: null,
      });
      return;
    }

    setIsLoading(true);
    const started = performance.now();
    try {
      const payload = await apiClient.fetchAll();
      const latencyMs = Math.round(performance.now() - started);

      setEndpointSupport(payload.endpointSupport);
      setLiveRfidEvents(payload.rfidEvents);
      setLatestBatchReceivedAt(payload.latestBatchReceivedAt);
      setLatestBatchCount(payload.latestBatchCount);
      setHistoryBatchCount(payload.historyBatchCount);
      setReaderSerial(payload.readerSerial);

      if (payload.endpointSupport.asns) {
        setAsns(payload.asns);
        setActiveAsnNumber((prev) => {
          if (prev && payload.asns.some((a) => a.asnNumber === prev)) {
            return prev;
          }
          return payload.asns[0]?.asnNumber || '';
        });
      }

      if (payload.endpointSupport.sensors) {
        setIrEvents(payload.irEvents);
      }

      if (payload.endpointSupport.inspections) {
        setInspections(payload.inspections);
      }
      if (payload.endpointSupport.wms) {
        setWmsReceipts(payload.wmsReceipts);
      }
      if (payload.endpointSupport.auditLogs) {
        setAuditLogs(payload.auditLogs);
      }

      const serialSuffix = payload.readerSerial ? ` · Reader ${payload.readerSerial}` : '';
      setConnectionStatus({
        state: 'connected',
        message: `Connected to ${apiClient.getBaseUrl()}${serialSuffix}`,
        lastSyncedAt: new Date().toISOString(),
        latencyMs,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to fetch data from live API host.';
      setConnectionStatus({
        state: 'error',
        message: `Live API error (${apiClient.getBaseUrl()}): ${msg}`,
        lastSyncedAt: null,
        latencyMs: null,
      });
    } finally {
      setIsLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!apiClient.isConfigured() || !settings.autoPoll) return;
    const ms = Math.max(1000, settings.pollingIntervalMs || 3000);
    const id = window.setInterval(() => {
      void refreshAll();
    }, ms);
    return () => window.clearInterval(id);
  }, [apiClient, settings.autoPoll, settings.pollingIntervalMs, refreshAll]);

  const testApiHost = async (
    hostUrl: string,
    rfidLatestUrl = '',
    rfidHistoryUrl = ''
  ) => {
    const client = new LiveApiClient(hostUrl, rfidLatestUrl, rfidHistoryUrl);
    return client.testHealth();
  };

  const effectiveSettings = useMemo<VerificationSettings>(() => {
    if (readerSerial && settings.readerId === 'UHF-GATEWAY') {
      return { ...settings, readerId: readerSerial };
    }
    return settings;
  }, [settings, readerSerial]);

  const rfidEvents = useMemo(() => {
    const combined = [...injectedRfidEvents, ...liveRfidEvents];
    const filtered =
      clearedBeforeMs !== null
        ? combined.filter((ev) => {
            const t = new Date(ev.receivedAt || ev.timestamp).getTime();
            return Number.isNaN(t) || t > clearedBeforeMs;
          })
        : combined;
    return filtered.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [injectedRfidEvents, liveRfidEvents, clearedBeforeMs]);

  const activeAsn = useMemo(
    () => asns.find((a) => a.asnNumber === activeAsnNumber) || asns[0],
    [asns, activeAsnNumber]
  );

  const { annotatedEvents, deduplicatedEvents, duplicateCount } = useMemo(
    () => deduplicateRfidEvents(rfidEvents, effectiveSettings.dedupWindowSeconds),
    [rfidEvents, effectiveSettings.dedupWindowSeconds]
  );

  const verification = useMemo(
    () => runAiVerificationEngine(activeAsn, rfidEvents, irEvents, effectiveSettings),
    [activeAsn, rfidEvents, irEvents, effectiveSettings]
  );

  const mergedExceptions = useMemo(() => {
    return verification.exceptions.map((exc) => {
      const key = `${exc.asnNumber}:${exc.epc}`;
      const isDismissed = dismissedExceptionEpcs.includes(key);
      const matchingInspection = inspections.find(
        (ins) =>
          ins.asnNumber === exc.asnNumber &&
          ins.epc === exc.epc &&
          ins.decision !== 'Pending'
      );

      if (isDismissed) {
        return {
          ...exc,
          resolved: true,
          status: 'Received' as const,
          resolutionNotes: 'Dismissed as adjacent stray read by operator.',
        };
      }
      if (matchingInspection) {
        return {
          ...exc,
          resolved: matchingInspection.decision === 'Approved',
          status:
            matchingInspection.decision === 'Approved'
              ? ('Received' as const)
              : ('Verify Required' as const),
          resolutionNotes: `Operator ${matchingInspection.decision}: ${matchingInspection.correctiveAction}`,
        };
      }
      return exc;
    });
  }, [verification.exceptions, dismissedExceptionEpcs, inspections]);

  const addAsn = async (asnInput: Omit<AsnRecord, 'id'>) => {
    if (endpointSupport.asns && apiClient.isConfigured()) {
      try {
        const created = await apiClient.createAsn(asnInput);
        setAsns((prev) => [created, ...prev]);
        setActiveAsnNumber(created.asnNumber);
        setLastNotification({
          type: 'success',
          text: `Created ${created.asnNumber} on live API host.`,
        });
        return;
      } catch (err) {
        setLastNotification({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to create ASN.',
        });
        throw err;
      }
    }

    const created: AsnRecord = {
      ...asnInput,
      id: `asn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setAsns((prev) => [created, ...prev]);
    setActiveAsnNumber(created.asnNumber);
    appendLocalAudit({
      actor: 'Operator',
      action: 'Created ASN',
      target: created.asnNumber,
      details: `${created.expectedCartonCount} expected EPC(s) saved for verification against live UHF stream.`,
      category: 'ASN',
    });
    setLastNotification({
      type: 'success',
      text: `Created ${created.asnNumber} (${created.expectedCartonCount} EPCs) for live verification.`,
    });
  };

  const updateAsn = async (updated: AsnRecord) => {
    if (endpointSupport.asns && apiClient.isConfigured()) {
      try {
        const saved = await apiClient.updateAsn(updated);
        setAsns((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
        setLastNotification({
          type: 'success',
          text: `Updated ${saved.asnNumber} on live API host.`,
        });
        return;
      } catch (err) {
        setLastNotification({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to update ASN.',
        });
        throw err;
      }
    }

    setAsns((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    appendLocalAudit({
      actor: 'Operator',
      action: 'Updated ASN',
      target: updated.asnNumber,
      details: `Updated expected EPC list (${updated.expectedCartonCount} cartons).`,
      category: 'ASN',
    });
    setLastNotification({
      type: 'success',
      text: `Updated ${updated.asnNumber}.`,
    });
  };

  const deleteAsn = async (id: string) => {
    const target = asns.find((a) => a.id === id);
    if (endpointSupport.asns && apiClient.isConfigured()) {
      try {
        await apiClient.deleteAsn(id);
      } catch (err) {
        setLastNotification({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to delete ASN.',
        });
        return;
      }
    }

    setAsns((prev) => {
      const remaining = prev.filter((a) => a.id !== id);
      setActiveAsnNumber((curr) =>
        remaining.some((r) => r.asnNumber === curr)
          ? curr
          : remaining[0]?.asnNumber || ''
      );
      return remaining;
    });
    if (target && !endpointSupport.asns) {
      appendLocalAudit({
        actor: 'Operator',
        action: 'Deleted ASN',
        target: target.asnNumber,
        details: 'Removed ASN manifest.',
        category: 'ASN',
      });
    }
    setLastNotification({
      type: 'info',
      text: `Deleted ${target?.asnNumber || 'ASN record'}.`,
    });
  };

  const importAsns = async (records: Omit<AsnRecord, 'id'>[]) => {
    if (endpointSupport.asns && apiClient.isConfigured()) {
      try {
        const imported = await apiClient.importAsns(records);
        setAsns((prev) => [...imported, ...prev]);
        setLastNotification({
          type: 'success',
          text: `Imported ${imported.length} ASN record(s) to live API host.`,
        });
        return;
      } catch (err) {
        setLastNotification({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to import ASNs.',
        });
        return;
      }
    }

    const created = records.map((r, i) => ({
      ...r,
      id: `asn-imp-${Date.now()}-${i}`,
    }));
    setAsns((prev) => [...created, ...prev]);
    if (created[0]) setActiveAsnNumber(created[0].asnNumber);
    appendLocalAudit({
      actor: 'Operator',
      action: 'Imported ASNs',
      target: `${created.length} ASN(s)`,
      details: created.map((c) => c.asnNumber).join(', '),
      category: 'ASN',
    });
    setLastNotification({
      type: 'success',
      text: `Imported ${created.length} ASN record(s).`,
    });
  };

  const submitInspection = async (
    record: Omit<OperatorInspectionRecord, 'id' | 'inspectedAt'>
  ) => {
    if (endpointSupport.inspections && apiClient.isConfigured()) {
      try {
        const saved = await apiClient.submitInspection(record);
        setInspections((prev) => [saved, ...prev]);
        setLastNotification({
          type: saved.decision === 'Approved' ? 'success' : 'warning',
          text: `Inspection ${saved.decision.toLowerCase()} saved for ${saved.epc}.`,
        });
        return;
      } catch (err) {
        setLastNotification({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to submit inspection.',
        });
        return;
      }
    }

    const saved: OperatorInspectionRecord = {
      ...record,
      id: `insp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      inspectedAt: new Date().toISOString(),
    };
    setInspections((prev) => [saved, ...prev]);
    appendLocalAudit({
      actor: saved.operatorName || 'Operator',
      action: `Inspection ${saved.decision}`,
      target: `${saved.asnNumber} / ${saved.epc}`,
      details: `${saved.physicalResult} · ${saved.correctiveAction}`,
      category: 'Inspection',
    });
    setLastNotification({
      type: saved.decision === 'Approved' ? 'success' : 'warning',
      text: `Inspection ${saved.decision.toLowerCase()} recorded for ${saved.epc}.`,
    });
  };

  const dismissStrayException = async (
    asnNumber: string,
    epc: string,
    reason: string
  ) => {
    if (endpointSupport.inspections && apiClient.isConfigured()) {
      try {
        await apiClient.dismissException({ asnNumber, epc, reason });
      } catch (err) {
        setLastNotification({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to dismiss exception.',
        });
        return;
      }
    }

    const key = `${asnNumber}:${epc}`;
    setDismissedExceptionEpcs((prev) => Array.from(new Set([...prev, key])));
    appendLocalAudit({
      actor: 'Operator',
      action: 'Dismissed Stray Read',
      target: `${asnNumber} / ${epc}`,
      details: reason,
      category: 'Inspection',
    });
    setLastNotification({
      type: 'info',
      text: `Dismissed ${epc} stray read exception.`,
    });
  };

  const commitWmsReceipt = async (payload: {
    asnNumber: string;
    approvedBy: string;
    notes: string;
    lines: WmsReceiptLine[];
  }) => {
    if (endpointSupport.wms && apiClient.isConfigured()) {
      try {
        const receipt = await apiClient.commitWmsReceipt({
          ...payload,
          palletDirection: verification.passage.direction,
        });
        setWmsReceipts((prev) => [receipt, ...prev]);
        setAsns((prev) =>
          prev.map((a) =>
            a.asnNumber === payload.asnNumber
              ? { ...a, arrivalStatus: 'Committed' }
              : a
          )
        );
        setLastNotification({
          type: 'success',
          text: `Receipt ${receipt.receiptNumber} committed to live WMS API.`,
        });
        return;
      } catch (err) {
        setLastNotification({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to commit WMS receipt.',
        });
        return;
      }
    }

    const targetAsn = asns.find((a) => a.asnNumber === payload.asnNumber);
    const receipt: WmsReceipt = {
      id: `rcpt-${Date.now()}`,
      receiptNumber: `RCPT-${String(wmsReceipts.length + 1001)}`,
      asnNumber: payload.asnNumber,
      supplier: targetAsn?.supplier || 'Unspecified Supplier',
      shipmentReference: targetAsn?.shipmentReference || '—',
      committedAt: new Date().toISOString(),
      approvedBy: payload.approvedBy,
      palletDirection: verification.passage.direction,
      lines: payload.lines,
      notes: payload.notes,
    };
    setWmsReceipts((prev) => [receipt, ...prev]);
    setAsns((prev) =>
      prev.map((a) =>
        a.asnNumber === payload.asnNumber
          ? { ...a, arrivalStatus: 'Committed' }
          : a
      )
    );
    appendLocalAudit({
      actor: payload.approvedBy,
      action: 'Committed WMS Receipt',
      target: `${receipt.receiptNumber} (${payload.asnNumber})`,
      details: `${payload.lines.length} carton(s) verified and committed.`,
      category: 'WMS',
    });
    setLastNotification({
      type: 'success',
      text: `Receipt ${receipt.receiptNumber} committed for ${payload.asnNumber}.`,
    });
  };

  const updateSettings = (next: VerificationSettings) => {
    setSettings(next);
    setLastNotification({
      type: 'success',
      text: next.apiHost.trim()
        ? `Settings saved. Active API host: ${next.apiHost.trim()}`
        : 'Settings saved.',
    });
  };

  const toggleAutoPoll = () => {
    setSettings((prev) => ({ ...prev, autoPoll: !prev.autoPoll }));
  };

  const triggerIrPassage = useCallback(
    (direction: 'Inbound' | 'Reverse') => {
      const latestRfidMs =
        rfidEvents.length > 0
          ? new Date(rfidEvents[0].timestamp).getTime()
          : Date.now();
      const baseMs = Number.isFinite(latestRfidMs) ? latestRfidMs : Date.now();
      const seqId = `SEQ-${Date.now()}`;
      const sourceLabel = 'Portal IR Gate Control';

      const events: IrSensorEvent[] =
        direction === 'Inbound'
          ? [
              {
                id: `ir-${seqId}-1`,
                sensorId: 'IR-1',
                sensorLabel: 'Outer Yard Gate',
                state: 'Interrupted',
                timestamp: new Date(baseMs - 600).toISOString(),
                transitSequenceId: seqId,
                source: sourceLabel,
              },
              {
                id: `ir-${seqId}-2`,
                sensorId: 'IR-2',
                sensorLabel: 'Inner Dock Gate',
                state: 'Interrupted',
                timestamp: new Date(baseMs - 100).toISOString(),
                transitSequenceId: seqId,
                source: sourceLabel,
              },
              {
                id: `ir-${seqId}-3`,
                sensorId: 'IR-1',
                sensorLabel: 'Outer Yard Gate',
                state: 'Cleared',
                timestamp: new Date(baseMs + 250).toISOString(),
                transitSequenceId: seqId,
                source: sourceLabel,
              },
              {
                id: `ir-${seqId}-4`,
                sensorId: 'IR-2',
                sensorLabel: 'Inner Dock Gate',
                state: 'Cleared',
                timestamp: new Date(baseMs + 600).toISOString(),
                transitSequenceId: seqId,
                source: sourceLabel,
              },
            ]
          : [
              {
                id: `ir-${seqId}-1`,
                sensorId: 'IR-2',
                sensorLabel: 'Inner Dock Gate',
                state: 'Interrupted',
                timestamp: new Date(baseMs - 600).toISOString(),
                transitSequenceId: seqId,
                source: sourceLabel,
              },
              {
                id: `ir-${seqId}-2`,
                sensorId: 'IR-1',
                sensorLabel: 'Outer Yard Gate',
                state: 'Interrupted',
                timestamp: new Date(baseMs - 100).toISOString(),
                transitSequenceId: seqId,
                source: sourceLabel,
              },
              {
                id: `ir-${seqId}-3`,
                sensorId: 'IR-2',
                sensorLabel: 'Inner Dock Gate',
                state: 'Cleared',
                timestamp: new Date(baseMs + 250).toISOString(),
                transitSequenceId: seqId,
                source: sourceLabel,
              },
              {
                id: `ir-${seqId}-4`,
                sensorId: 'IR-1',
                sensorLabel: 'Outer Yard Gate',
                state: 'Cleared',
                timestamp: new Date(baseMs + 600).toISOString(),
                transitSequenceId: seqId,
                source: sourceLabel,
              },
            ];

      setIrEvents((prev) => [...prev, ...events]);
      setLastNotification({
        type: direction === 'Inbound' ? 'success' : 'warning',
        text:
          direction === 'Inbound'
            ? 'Inbound passage recorded (IR-1 → IR-2): Passage Confirmed.'
            : 'Reverse passage alert recorded (IR-2 → IR-1).',
      });
    },
    [rfidEvents]
  );

  const emitRfidEvent = useCallback(
    (payload: {
      epc: string;
      antenna: 1 | 2 | 3 | 4;
      rssiDbm: number;
      readCount: number;
    }) => {
      const epc = payload.epc.trim().toUpperCase();
      if (!epc) return;
      const nowIso = new Date().toISOString();
      const evt: RfidReadEvent = {
        id: `inj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sessionId: effectiveSettings.activeSessionId || 'MANUAL-INJECT',
        epc,
        timestamp: nowIso,
        receivedAt: nowIso,
        antenna: payload.antenna,
        rssiDbm: payload.rssiDbm,
        readCount: Math.max(1, payload.readCount),
        readerId: readerSerial || effectiveSettings.readerId,
        serialNo: readerSerial || effectiveSettings.readerId,
        source: 'Manual / Simulated Inject',
        batchType: 'latest',
      };
      setInjectedRfidEvents((prev) => [evt, ...prev]);
      setLastNotification({
        type: 'info',
        text: `Emitted tag read ${epc} on ANT-${payload.antenna} (${payload.rssiDbm} dBm, ${evt.readCount} reads).`,
      });
    },
    [effectiveSettings.activeSessionId, effectiveSettings.readerId, readerSerial]
  );

  const triggerStrayTagBurst = useCallback(() => {
    const now = Date.now();
    const strayEpc = 'EPC-STRAY-904';
    const burst: RfidReadEvent[] = [14000, 7000, 0].map((offsetMs, idx) => {
      const ts = new Date(now - offsetMs).toISOString();
      return {
        id: `stray-${now}-${idx}`,
        sessionId: effectiveSettings.activeSessionId || 'STRAY-BURST',
        epc: strayEpc,
        timestamp: ts,
        receivedAt: ts,
        antenna: 4,
        rssiDbm: -79 + idx,
        readCount: 1,
        readerId: readerSerial || effectiveSettings.readerId,
        serialNo: readerSerial || effectiveSettings.readerId,
        source: 'Stray Tag Burst',
        batchType: 'latest',
      };
    });
    setInjectedRfidEvents((prev) => [...burst, ...prev]);
    setLastNotification({
      type: 'warning',
      text: `Simulated stationary stray tag burst (${strayEpc} on ANT-4, -79 dBm across 14s).`,
    });
  }, [effectiveSettings.activeSessionId, effectiveSettings.readerId, readerSerial]);

  const clearRfidLog = useCallback(() => {
    setInjectedRfidEvents([]);
    setClearedBeforeMs(Date.now());
    setLastNotification({
      type: 'info',
      text: 'Cleared RFID event log buffer. Incoming gateway reads will continue appearing.',
    });
  }, []);

  return (
    <ReceivingContext.Provider
      value={{
        activeNav,
        setActiveNav,
        asns,
        activeAsnNumber,
        setActiveAsnNumber,
        activeAsn,
        rfidEvents,
        annotatedRfidEvents: annotatedEvents,
        deduplicatedRfidEvents: deduplicatedEvents,
        duplicateReadCount: duplicateCount,
        latestBatchReceivedAt,
        latestBatchCount,
        historyBatchCount,
        readerSerial,
        endpointSupport,
        irEvents,
        passage: verification.passage,
        analyses: verification.analyses,
        exceptions: mergedExceptions,
        stackLight: verification.stackLight,
        overallSummary: verification.overallSummary,
        inspections,
        wmsReceipts,
        auditLogs,
        settings: effectiveSettings,
        connectionStatus,
        isLoading,
        lastNotification,
        clearNotification: () => setLastNotification(null),
        refreshAll,
        testApiHost,
        toggleAutoPoll,
        triggerIrPassage,
        emitRfidEvent,
        triggerStrayTagBurst,
        clearRfidLog,
        addAsn,
        updateAsn,
        deleteAsn,
        importAsns,
        submitInspection,
        dismissStrayException,
        commitWmsReceipt,
        updateSettings,
        selectedInspectionEpc,
        setSelectedInspectionEpc,
      }}
    >
      {children}
    </ReceivingContext.Provider>
  );
};

export function useReceiving(): ReceivingContextValue {
  const ctx = useContext(ReceivingContext);
  if (!ctx) {
    throw new Error('useReceiving must be used within ReceivingProvider');
  }
  return ctx;
}
