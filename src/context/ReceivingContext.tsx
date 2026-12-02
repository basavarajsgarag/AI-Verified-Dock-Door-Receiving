import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { LiveApiClient } from '../adapters/liveApiClient';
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

const SETTINGS_STORAGE_KEY = 'aperture_dock_live_settings_v1';

const DEFAULT_SETTINGS: VerificationSettings = {
  apiHost: (import.meta as { env?: Record<string, string> }).env?.VITE_API_HOST || '',
  pollingIntervalMs: 3000,
  autoPoll: true,
  dedupWindowSeconds: 15,
  weakRssiThresholdDbm: -68,
  minReadCountThreshold: 3,
  stationaryPersistenceSeconds: 12,
  autoAcceptConfidenceThreshold: 85,
  activeSessionId: '',
  readerId: 'UHF-PORTAL-04',
  dockDoorId: 'Dock Door 04',
};

function loadSavedSettings(): VerificationSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<VerificationSettings>) };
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
  testApiHost: (hostUrl: string) => Promise<{ ok: boolean; latencyMs: number; message: string }>;
  toggleAutoPoll: () => void;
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
  const [asns, setAsns] = useState<AsnRecord[]>([]);
  const [activeAsnNumber, setActiveAsnNumber] = useState<string>('');
  const [rfidEvents, setRfidEvents] = useState<RfidReadEvent[]>([]);
  const [irEvents, setIrEvents] = useState<IrSensorEvent[]>([]);
  const [inspections, setInspections] = useState<OperatorInspectionRecord[]>([]);
  const [dismissedExceptionEpcs, setDismissedExceptionEpcs] = useState<string[]>([]);
  const [wmsReceipts, setWmsReceipts] = useState<WmsReceipt[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [selectedInspectionEpc, setSelectedInspectionEpc] = useState<string | null>(null);
  const [lastNotification, setLastNotification] = useState<{
    type: 'info' | 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const [connectionStatus, setConnectionStatus] = useState<ApiConnectionStatus>(() =>
    settings.apiHost.trim()
      ? {
          state: 'connecting',
          message: `Connecting to ${settings.apiHost.trim()}...`,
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
    () => new LiveApiClient(settings.apiHost),
    [settings.apiHost]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  const refreshAll = useCallback(async () => {
    if (!apiClient.isConfigured()) {
      setAsns([]);
      setRfidEvents([]);
      setIrEvents([]);
      setInspections([]);
      setWmsReceipts([]);
      setAuditLogs([]);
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

      setAsns(payload.asns);
      setActiveAsnNumber((prev) => {
        if (prev && payload.asns.some((a) => a.asnNumber === prev)) {
          return prev;
        }
        return payload.asns[0]?.asnNumber || '';
      });
      setRfidEvents(payload.rfidEvents);
      setIrEvents(payload.irEvents);
      setInspections(payload.inspections);
      setWmsReceipts(payload.wmsReceipts);
      setAuditLogs(payload.auditLogs);

      setConnectionStatus({
        state: 'connected',
        message: `Connected to ${apiClient.getBaseUrl()}`,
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

  // Fetch immediately when apiHost changes
  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Poll live API host on interval when configured and autoPoll is enabled
  useEffect(() => {
    if (!apiClient.isConfigured() || !settings.autoPoll) return;
    const ms = Math.max(1000, settings.pollingIntervalMs || 3000);
    const id = window.setInterval(() => {
      void refreshAll();
    }, ms);
    return () => window.clearInterval(id);
  }, [apiClient, settings.autoPoll, settings.pollingIntervalMs, refreshAll]);

  const testApiHost = async (hostUrl: string) => {
    const client = new LiveApiClient(hostUrl);
    return client.testHealth();
  };

  const activeAsn = useMemo(
    () => asns.find((a) => a.asnNumber === activeAsnNumber) || asns[0],
    [asns, activeAsnNumber]
  );

  const { annotatedEvents, deduplicatedEvents, duplicateCount } = useMemo(
    () => deduplicateRfidEvents(rfidEvents, settings.dedupWindowSeconds),
    [rfidEvents, settings.dedupWindowSeconds]
  );

  const verification = useMemo(
    () => runAiVerificationEngine(activeAsn, rfidEvents, irEvents, settings),
    [activeAsn, rfidEvents, irEvents, settings]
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

  const requireApi = (): LiveApiClient => {
    if (!apiClient.isConfigured()) {
      const msg = 'No live API host configured. Configure an API host in Settings first.';
      setLastNotification({ type: 'error', text: msg });
      throw new Error(msg);
    }
    return apiClient;
  };

  const addAsn = async (asnInput: Omit<AsnRecord, 'id'>) => {
    try {
      const client = requireApi();
      const created = await client.createAsn(asnInput);
      setAsns((prev) => [created, ...prev]);
      setActiveAsnNumber(created.asnNumber);
      setLastNotification({
        type: 'success',
        text: `Created ${created.asnNumber} via live API host.`,
      });
    } catch (err) {
      setLastNotification({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create ASN.',
      });
      throw err;
    }
  };

  const updateAsn = async (updated: AsnRecord) => {
    try {
      const client = requireApi();
      const saved = await client.updateAsn(updated);
      setAsns((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
      setLastNotification({
        type: 'success',
        text: `Updated ${saved.asnNumber} via live API host.`,
      });
    } catch (err) {
      setLastNotification({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update ASN.',
      });
      throw err;
    }
  };

  const deleteAsn = async (id: string) => {
    try {
      const client = requireApi();
      await client.deleteAsn(id);
      setAsns((prev) => {
        const remaining = prev.filter((a) => a.id !== id);
        setActiveAsnNumber((curr) =>
          remaining.some((r) => r.asnNumber === curr)
            ? curr
            : remaining[0]?.asnNumber || ''
        );
        return remaining;
      });
      setLastNotification({
        type: 'info',
        text: 'Deleted ASN record from live API host.',
      });
    } catch (err) {
      setLastNotification({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete ASN.',
      });
    }
  };

  const importAsns = async (records: Omit<AsnRecord, 'id'>[]) => {
    try {
      const client = requireApi();
      const imported = await client.importAsns(records);
      setAsns((prev) => [...imported, ...prev]);
      setLastNotification({
        type: 'success',
        text: `Imported ${imported.length} ASN record(s) to live API host.`,
      });
    } catch (err) {
      setLastNotification({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to import ASNs.',
      });
    }
  };

  const submitInspection = async (
    record: Omit<OperatorInspectionRecord, 'id' | 'inspectedAt'>
  ) => {
    try {
      const client = requireApi();
      const saved = await client.submitInspection(record);
      setInspections((prev) => [saved, ...prev]);
      setLastNotification({
        type: saved.decision === 'Approved' ? 'success' : 'warning',
        text: `Inspection ${saved.decision.toLowerCase()} saved for ${saved.epc}.`,
      });
    } catch (err) {
      setLastNotification({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit inspection.',
      });
    }
  };

  const dismissStrayException = async (
    asnNumber: string,
    epc: string,
    reason: string
  ) => {
    try {
      const client = requireApi();
      await client.dismissException({ asnNumber, epc, reason });
      const key = `${asnNumber}:${epc}`;
      setDismissedExceptionEpcs((prev) => Array.from(new Set([...prev, key])));
      setLastNotification({
        type: 'info',
        text: `Dismissed ${epc} stray read exception on live API host.`,
      });
    } catch (err) {
      setLastNotification({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to dismiss exception.',
      });
    }
  };

  const commitWmsReceipt = async (payload: {
    asnNumber: string;
    approvedBy: string;
    notes: string;
    lines: WmsReceiptLine[];
  }) => {
    try {
      const client = requireApi();
      const receipt = await client.commitWmsReceipt({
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
    } catch (err) {
      setLastNotification({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to commit WMS receipt.',
      });
    }
  };

  const updateSettings = (next: VerificationSettings) => {
    setSettings(next);
    setLastNotification({
      type: 'success',
      text: next.apiHost.trim()
        ? `Settings saved. Active API host: ${next.apiHost.trim()}`
        : 'Settings saved. API host cleared.',
    });
  };

  const toggleAutoPoll = () => {
    setSettings((prev) => ({ ...prev, autoPoll: !prev.autoPoll }));
  };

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
        irEvents,
        passage: verification.passage,
        analyses: verification.analyses,
        exceptions: mergedExceptions,
        stackLight: verification.stackLight,
        overallSummary: verification.overallSummary,
        inspections,
        wmsReceipts,
        auditLogs,
        settings,
        connectionStatus,
        isLoading,
        lastNotification,
        clearNotification: () => setLastNotification(null),
        refreshAll,
        testApiHost,
        toggleAutoPoll,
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
