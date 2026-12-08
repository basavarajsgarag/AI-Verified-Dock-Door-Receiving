import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  buildOverrideRecords,
  computeSensorAndSignalDrift,
  DEFAULT_ALERT_RULES,
  evaluateSystemAlerts,
  SensorDriftSummary,
} from '../engine/monitoringEngine';
import {
  deduplicateRfidEvents,
  evaluateStackLightState,
  PassageInference,
  runAiVerificationEngine,
  SystemHealthState,
} from '../engine/verificationEngine';
import {
  AiImageVerificationResult,
  AlertRuleConfig,
  ApiConnectionStatus,
  AsnRecord,
  AuditLogEntry,
  EpcVerificationAnalysis,
  ExceptionsSubTab,
  IrSensorEvent,
  NavSection,
  OperatorDecision,
  OperatorInspectionRecord,
  OperatorOverrideRecord,
  ReceivingException,
  RfidReadEvent,
  SystemAlert,
  VerificationSettings,
  VerificationSubTab,
  WmsReceipt,
  WmsReceiptLine,
} from '../types/receiving';
import { useAuth } from './AuthContext';

const SETTINGS_STORAGE_KEY = 'aperture_dock_live_settings_v2';
const USER_ASNS_KEY = 'aperture_dock_user_asns_v1';
const USER_INSPECTIONS_KEY = 'aperture_dock_user_inspections_v1';
const USER_RECEIPTS_KEY = 'aperture_dock_user_receipts_v1';
const USER_AUDIT_KEY = 'aperture_dock_user_audit_v1';
const USER_AI_VISION_KEY = 'aperture_dock_ai_vision_v1';
const USER_ALERT_RULES_KEY = 'aperture_dock_alert_rules_v1';
const USER_VISITED_MODULES_KEY = 'aperture_dock_visited_modules_v1';

const ENV_API_HOST =
  (import.meta as { env?: Record<string, string> }).env?.VITE_API_HOST?.trim() ||
  DEFAULT_GATEWAY_HOST;

export const DEFAULT_SETTINGS: VerificationSettings = {
  operatingMode: 'live',
  apiHost: ENV_API_HOST,
  rfidLatestUrl: `${ENV_API_HOST.replace(/\/+$/, '')}${DEFAULT_RFID_LATEST_PATH}`,
  rfidHistoryUrl: `${ENV_API_HOST.replace(/\/+$/, '')}${DEFAULT_RFID_HISTORY_PATH}`,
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
  verificationSubTab: VerificationSubTab;
  setVerificationSubTab: (tab: VerificationSubTab) => void;
  exceptionsSubTab: ExceptionsSubTab;
  setExceptionsSubTab: (tab: ExceptionsSubTab) => void;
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
  systemHealth: SystemHealthState;
  inspections: OperatorInspectionRecord[];
  wmsReceipts: WmsReceipt[];
  auditLogs: AuditLogEntry[];
  aiAnalyses: AiImageVerificationResult[];
  addAiAnalysis: (entry: AiImageVerificationResult) => void;
  clearAiAnalyses: () => void;
  recordAiOverride: (
    analysisId: string,
    payload: { decision: OperatorDecision; reason: string; finalOutcome: string }
  ) => void;
  alertRules: AlertRuleConfig;
  updateAlertRules: (next: AlertRuleConfig) => void;
  sensorDrift: SensorDriftSummary;
  overrides: OperatorOverrideRecord[];
  alerts: SystemAlert[];
  acknowledgeAlert: (alertId: string) => void;
  clearAcknowledgedAlerts: () => void;
  visitedModules: NavSection[];
  markModuleVisited: (nav: NavSection) => void;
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
  openInspectionForEpc: (epc: string) => void;
}

const ReceivingContext = createContext<ReceivingContextValue | null>(null);

export const ReceivingProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user } = useAuth();
  const actorLabel = user ? `${user.displayName} (${user.role})` : 'Operator';

  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [verificationSubTab, setVerificationSubTab] =
    useState<VerificationSubTab>('matrix');
  const [exceptionsSubTab, setExceptionsSubTab] =
    useState<ExceptionsSubTab>('exceptions');
  const [settings, setSettings] = useState<VerificationSettings>(loadSavedSettings);
  const [asns, setAsns] = useState<AsnRecord[]>(() =>
    loadJsonStorage<AsnRecord[]>(USER_ASNS_KEY, [])
  );
  const [activeAsnNumber, setActiveAsnNumber] = useState<string>(() => {
    const saved = loadJsonStorage<AsnRecord[]>(USER_ASNS_KEY, []);
    return saved[0]?.asnNumber || '';
  });
  const [liveRfidEvents, setLiveRfidEvents] = useState<RfidReadEvent[]>([]);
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
  const [aiAnalyses, setAiAnalyses] = useState<AiImageVerificationResult[]>(() =>
    loadJsonStorage<AiImageVerificationResult[]>(USER_AI_VISION_KEY, [])
  );
  const [alertRules, setAlertRules] = useState<AlertRuleConfig>(() => ({
    ...DEFAULT_ALERT_RULES,
    ...loadJsonStorage<Partial<AlertRuleConfig>>(USER_ALERT_RULES_KEY, {}),
  }));
  const [acknowledgedAlertIds, setAcknowledgedAlertIds] = useState<string[]>([]);
  const [visitedModules, setVisitedModules] = useState<NavSection[]>(() =>
    loadJsonStorage<NavSection[]>(USER_VISITED_MODULES_KEY, [])
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [selectedInspectionEpc, setSelectedInspectionEpc] = useState<string | null>(null);
  const [lastNotification, setLastNotification] = useState<{
    type: 'info' | 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const [connectionStatus, setConnectionStatus] = useState<ApiConnectionStatus>(() =>
    settings.operatingMode === 'demo'
      ? {
          state: 'unconfigured',
          message:
            'Simulated Mode is active. Live hardware telemetry polling is paused; ASN manifests and inspections run locally.',
          lastSyncedAt: null,
          latencyMs: null,
        }
      : settings.apiHost.trim() ||
        settings.rfidLatestUrl.trim() ||
        settings.rfidHistoryUrl.trim()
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

  const refreshSeqRef = useRef(0);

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
    try {
      window.localStorage.setItem(USER_ALERT_RULES_KEY, JSON.stringify(alertRules));
    } catch {
      // Ignore storage quota errors
    }
  }, [alertRules]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        USER_VISITED_MODULES_KEY,
        JSON.stringify(visitedModules)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [visitedModules]);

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

  useEffect(() => {
    try {
      const compact = aiAnalyses.slice(0, 12).map((item) => ({
        ...item,
        imagePreviewUrl:
          item.imagePreviewUrl.length > 150000 ? '' : item.imagePreviewUrl,
      }));
      window.localStorage.setItem(USER_AI_VISION_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }, [aiAnalyses]);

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
    if (settings.operatingMode === 'demo') {
      refreshSeqRef.current += 1;
      setIsLoading(false);
      setLiveRfidEvents([]);
      setIrEvents([]);
      setLatestBatchReceivedAt(null);
      setLatestBatchCount(0);
      setHistoryBatchCount(0);
      setReaderSerial(null);
      setEndpointSupport({
        rfidLatest: false,
        rfidHistory: false,
        asns: false,
        sensors: false,
        inspections: false,
        wms: false,
        auditLogs: false,
      });
      setConnectionStatus({
        state: 'unconfigured',
        message:
          'Simulated Mode is active. Live hardware telemetry polling is paused; ASN manifests and inspections run locally.',
        lastSyncedAt: null,
        latencyMs: null,
      });
      return;
    }

    if (!apiClient.isConfigured()) {
      refreshSeqRef.current += 1;
      setIsLoading(false);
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

    const seq = ++refreshSeqRef.current;
    setIsLoading(true);
    setConnectionStatus((prev) =>
      prev.state === 'connected'
        ? prev
        : {
            state: 'connecting',
            message: `Connecting to ${apiClient.getBaseUrl()}...`,
            lastSyncedAt: prev.lastSyncedAt,
            latencyMs: prev.latencyMs,
          }
    );
    const started = performance.now();
    try {
      const payload = await apiClient.fetchAll();
      if (seq !== refreshSeqRef.current) return;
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
      if (seq !== refreshSeqRef.current) return;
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
      if (seq === refreshSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [apiClient, settings.operatingMode]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (
      settings.operatingMode !== 'live' ||
      !apiClient.isConfigured() ||
      !settings.autoPoll
    ) {
      return;
    }
    const ms = Math.max(1000, settings.pollingIntervalMs || 3000);
    const id = window.setInterval(() => {
      void refreshAll();
    }, ms);
    return () => window.clearInterval(id);
  }, [
    settings.operatingMode,
    apiClient,
    settings.autoPoll,
    settings.pollingIntervalMs,
    refreshAll,
  ]);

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
    const filtered =
      clearedBeforeMs !== null
        ? liveRfidEvents.filter((ev) => {
            const t = new Date(ev.receivedAt || ev.timestamp).getTime();
            return Number.isNaN(t) || t > clearedBeforeMs;
          })
        : liveRfidEvents;
    return [...filtered].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [liveRfidEvents, clearedBeforeMs]);

  const activeAsn = useMemo(
    () => asns.find((a) => a.asnNumber === activeAsnNumber) || asns[0],
    [asns, activeAsnNumber]
  );

  const { annotatedEvents, deduplicatedEvents, duplicateCount } = useMemo(
    () => deduplicateRfidEvents(rfidEvents, effectiveSettings.dedupWindowSeconds),
    [rfidEvents, effectiveSettings.dedupWindowSeconds]
  );

  const verification = useMemo(
    () =>
      runAiVerificationEngine(activeAsn, rfidEvents, irEvents, effectiveSettings, {
        connectionStatus,
        operatingMode: effectiveSettings.operatingMode,
        sensorsSupported:
          connectionStatus.state === 'connected' ? endpointSupport.sensors : undefined,
      }),
    [
      activeAsn,
      rfidEvents,
      irEvents,
      effectiveSettings,
      connectionStatus,
      endpointSupport.sensors,
    ]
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

  const sensorDrift = useMemo(
    () =>
      computeSensorAndSignalDrift({
        rfidEvents,
        irEvents,
        aiAnalyses,
        rules: alertRules,
      }),
    [rfidEvents, irEvents, aiAnalyses, alertRules]
  );

  const overrides = useMemo(
    () => buildOverrideRecords(inspections, aiAnalyses),
    [inspections, aiAnalyses]
  );

  const alerts = useMemo(
    () =>
      evaluateSystemAlerts({
        operatingMode: effectiveSettings.operatingMode,
        connectionStatus,
        passage: verification.passage,
        drift: sensorDrift,
        aiAnalyses,
        overrides,
        rules: alertRules,
        acknowledgedAlertIds,
      }),
    [
      effectiveSettings.operatingMode,
      connectionStatus,
      verification.passage,
      sensorDrift,
      aiAnalyses,
      overrides,
      alertRules,
      acknowledgedAlertIds,
    ]
  );

  const hasSignalDrift =
    sensorDrift.rssiDriftStatus === 'Drift Warning' ||
    sensorDrift.rssiDriftStatus === 'Critical Drift';

  const systemHealth = useMemo<SystemHealthState>(() => {
    const isResolvedByOperator = (epc: string) =>
      mergedExceptions.some(
        (exc) => exc.epc === epc && (exc.resolved || exc.status === 'Received')
      );

    const receivedCount = verification.analyses.filter(
      (a) => a.status === 'Received' || isResolvedByOperator(a.epc)
    ).length;
    const verifyCount = verification.analyses.filter(
      (a) =>
        (a.status === 'Verify Required' || a.status === 'Not Observed') &&
        !isResolvedByOperator(a.epc)
    ).length;
    const extraCount = verification.analyses.filter(
      (a) => a.status === 'Extra' && !isResolvedByOperator(a.epc)
    ).length;
    const hasHighRisk = verification.analyses.some(
      (a) =>
        a.category === 'Reverse Passage Hold' ||
        ((a.status === 'Not Observed' || a.status === 'Extra') &&
          !isResolvedByOperator(a.epc))
    );
    const hasVerify = verification.analyses.some(
      (a) => a.status === 'Verify Required' && !isResolvedByOperator(a.epc)
    );
    const unresolvedHoldCount = mergedExceptions.filter(
      (e) => !e.resolved && e.status !== 'Received'
    ).length;

    return evaluateStackLightState({
      connectionStatus,
      operatingMode: effectiveSettings.operatingMode,
      passageDirection: verification.passage.direction,
      hasActiveAsn: Boolean(activeAsn),
      asnNumber: activeAsn?.asnNumber,
      expectedCartonCount: activeAsn?.expectedCartonCount,
      analysesCount: verification.analyses.length,
      receivedCount,
      verifyCount,
      extraCount,
      hasHighRisk,
      hasVerify,
      unresolvedHoldCount,
      rfidEventsCount: rfidEvents.length,
      sensorsSupported:
        connectionStatus.state === 'connected' ? endpointSupport.sensors : undefined,
      hasSignalDrift,
    });
  }, [
    connectionStatus,
    effectiveSettings.operatingMode,
    verification.passage.direction,
    verification.analyses,
    activeAsn,
    mergedExceptions,
    rfidEvents.length,
    endpointSupport.sensors,
    hasSignalDrift,
  ]);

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
      actor: actorLabel,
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
      actor: actorLabel,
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
        actor: actorLabel,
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
      actor: actorLabel,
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
      operatorName: record.operatorName || actorLabel,
      id: `insp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      inspectedAt: new Date().toISOString(),
    };
    setInspections((prev) => [saved, ...prev]);
    appendLocalAudit({
      actor: saved.operatorName,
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
      actor: actorLabel,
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
      approvedBy: payload.approvedBy || actorLabel,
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
      actor: receipt.approvedBy,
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
    appendLocalAudit({
      actor: actorLabel,
      action: 'Updated System Settings',
      target: next.operatingMode === 'demo' ? 'Simulated Mode' : next.apiHost || 'Live Mode',
      details: `Mode: ${next.operatingMode} · Weak RSSI: ${next.weakRssiThresholdDbm} dBm`,
      category: 'Settings',
    });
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

  const clearRfidLog = useCallback(() => {
    setClearedBeforeMs(Date.now());
    setLastNotification({
      type: 'info',
      text: 'Cleared RFID event log buffer. Incoming gateway reads will continue appearing.',
    });
  }, []);

  const addAiAnalysis = useCallback(
    (entry: AiImageVerificationResult) => {
      setAiAnalyses((prev) => [entry, ...prev]);
      appendLocalAudit({
        actor: actorLabel,
        action: `AI Visual Inspection (${entry.conditionStatus})`,
        target: entry.asnNumber || entry.fileName,
        details: `${entry.visibleCartonEstimate} visible carton(s) · ${entry.confidenceCategory} (${entry.calibratedConfidencePct}% calibrated)${
          entry.abstained ? ' · Abstained' : ''
        }`,
        category: 'AI',
      });
    },
    [appendLocalAudit, actorLabel]
  );

  const clearAiAnalyses = useCallback(() => {
    setAiAnalyses([]);
  }, []);

  const recordAiOverride = useCallback(
    (
      analysisId: string,
      payload: { decision: OperatorDecision; reason: string; finalOutcome: string }
    ) => {
      const overriddenAt = new Date().toISOString();
      setAiAnalyses((prev) =>
        prev.map((item) =>
          item.id === analysisId
            ? {
                ...item,
                operatorOverride: {
                  decision: payload.decision,
                  reason: payload.reason,
                  finalOutcome: payload.finalOutcome,
                  operatorName: actorLabel,
                  overriddenAt,
                },
              }
            : item
        )
      );
      appendLocalAudit({
        actor: actorLabel,
        action: `AI Decision Override (${payload.decision})`,
        target: analysisId,
        details: `${payload.reason} → ${payload.finalOutcome}`,
        category: 'AI',
      });
      setLastNotification({
        type: 'info',
        text: `Logged operator override (${payload.decision}) for AI inspection.`,
      });
    },
    [actorLabel, appendLocalAudit]
  );

  const updateAlertRules = useCallback(
    (next: AlertRuleConfig) => {
      setAlertRules(next);
      appendLocalAudit({
        actor: actorLabel,
        action: 'Updated Monitoring Alert Rules',
        target: 'Alert Thresholds',
        details: `RSSI Drift ≥ ${next.rssiDriftThresholdDbm} dBm · Low AI Conf < ${next.lowConfidenceAlertPct}%`,
        category: 'Settings',
      });
      setLastNotification({
        type: 'success',
        text: 'Monitoring alert thresholds updated.',
      });
    },
    [actorLabel, appendLocalAudit]
  );

  const acknowledgeAlert = useCallback((alertId: string) => {
    setAcknowledgedAlertIds((prev) => Array.from(new Set([...prev, alertId])));
  }, []);

  const clearAcknowledgedAlerts = useCallback(() => {
    setAcknowledgedAlertIds([]);
  }, []);

  const markModuleVisited = useCallback((nav: NavSection) => {
    setVisitedModules((prev) => (prev.includes(nav) ? prev : [...prev, nav]));
  }, []);

  const openInspectionForEpc = useCallback((epc: string) => {
    setSelectedInspectionEpc(epc);
    setExceptionsSubTab('inspection');
    setActiveNav('exceptions');
  }, []);

  return (
    <ReceivingContext.Provider
      value={{
        activeNav,
        setActiveNav,
        verificationSubTab,
        setVerificationSubTab,
        exceptionsSubTab,
        setExceptionsSubTab,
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
        stackLight: systemHealth.stackLight,
        overallSummary: systemHealth.summary,
        systemHealth,
        inspections,
        wmsReceipts,
        auditLogs,
        aiAnalyses,
        addAiAnalysis,
        clearAiAnalyses,
        recordAiOverride,
        alertRules,
        updateAlertRules,
        sensorDrift,
        overrides,
        alerts,
        acknowledgeAlert,
        clearAcknowledgedAlerts,
        visitedModules,
        markModuleVisited,
        settings: effectiveSettings,
        connectionStatus,
        isLoading,
        lastNotification,
        clearNotification: () => setLastNotification(null),
        refreshAll,
        testApiHost,
        toggleAutoPoll,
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
        openInspectionForEpc,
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
