import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  LocalStorageDatabaseAdapter,
  SandboxWmsAdapter,
  SimulatedIrSensorAdapter,
  SimulatedRfidReaderAdapter,
} from '../adapters/hardwareAdapters';
import {
  DEFAULT_SETTINGS,
  generateScenarioTelemetry,
  INITIAL_ASNS,
  INITIAL_AUDIT_LOGS,
  INITIAL_INSPECTIONS,
  INITIAL_WMS_RECEIPTS,
  SCENARIO_CATALOG,
} from '../data/seedData';
import {
  deduplicateRfidEvents,
  PassageInference,
  runAiVerificationEngine,
} from '../engine/verificationEngine';
import {
  AsnRecord,
  AuditLogEntry,
  EpcVerificationAnalysis,
  IrSensorEvent,
  IrSensorId,
  NavSection,
  OperatorInspectionRecord,
  ReceivingException,
  RfidReadEvent,
  ScenarioId,
  VerificationSettings,
  WmsReceiptLine,
  WmsSandboxReceipt,
} from '../types/receiving';

interface PersistedState {
  asns: AsnRecord[];
  activeAsnNumber: string;
  activeScenario: ScenarioId;
  rfidEvents: RfidReadEvent[];
  irEvents: IrSensorEvent[];
  inspections: OperatorInspectionRecord[];
  dismissedExceptionEpcs: string[]; // `${asnNumber}:${epc}`
  wmsReceipts: WmsSandboxReceipt[];
  auditLogs: AuditLogEntry[];
  settings: VerificationSettings;
}

const dbAdapter = new LocalStorageDatabaseAdapter<PersistedState>(
  'aperture_dock_receiving_v1'
);

function buildDefaultState(): PersistedState {
  const initialTelemetry = generateScenarioTelemetry(
    'correct_shipment',
    DEFAULT_SETTINGS.activeSessionId,
    DEFAULT_SETTINGS.readerId
  );
  return {
    asns: INITIAL_ASNS,
    activeAsnNumber: 'ASN-1001',
    activeScenario: 'correct_shipment',
    rfidEvents: initialTelemetry.rfidEvents,
    irEvents: initialTelemetry.irEvents,
    inspections: INITIAL_INSPECTIONS,
    dismissedExceptionEpcs: [],
    wmsReceipts: INITIAL_WMS_RECEIPTS,
    auditLogs: INITIAL_AUDIT_LOGS,
    settings: DEFAULT_SETTINGS,
  };
}

interface ReceivingContextValue {
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  asns: AsnRecord[];
  activeAsnNumber: string;
  setActiveAsnNumber: (asnNumber: string) => void;
  activeAsn: AsnRecord | undefined;
  activeScenario: ScenarioId;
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
  wmsReceipts: WmsSandboxReceipt[];
  auditLogs: AuditLogEntry[];
  settings: VerificationSettings;
  isStreaming: boolean;
  isSimulatingTransition: boolean;
  lastNotification: { type: 'info' | 'success' | 'warning' | 'error'; text: string } | null;
  clearNotification: () => void;
  toggleStream: () => void;
  runScenario: (scenario: ScenarioId) => void;
  injectSingleRfidEvent: (payload: {
    epc: string;
    antenna: 1 | 2 | 3 | 4;
    rssiDbm: number;
    readCount: number;
  }) => void;
  clearRfidEvents: () => void;
  triggerIrEvent: (sensorId: IrSensorId, state: 'Interrupted' | 'Cleared') => void;
  simulateIrPassage: (direction: 'Inbound' | 'Outbound') => void;
  clearIrEvents: () => void;
  addAsn: (asn: Omit<AsnRecord, 'id' | 'isSimulated'>) => void;
  updateAsn: (asn: AsnRecord) => void;
  deleteAsn: (id: string) => void;
  importAsns: (records: Omit<AsnRecord, 'id' | 'isSimulated'>[]) => void;
  submitInspection: (
    record: Omit<OperatorInspectionRecord, 'id' | 'inspectedAt'>
  ) => void;
  dismissStrayException: (asnNumber: string, epc: string, reason: string) => void;
  simulateTargetedRescan: (epc: string) => void;
  commitWmsReceipt: (payload: {
    asnNumber: string;
    approvedBy: string;
    notes: string;
    lines: WmsReceiptLine[];
  }) => void;
  updateSettings: (next: VerificationSettings) => void;
  resetDemoData: () => void;
  selectedInspectionEpc: string | null;
  setSelectedInspectionEpc: (epc: string | null) => void;
  readerAdapter: SimulatedRfidReaderAdapter;
  sensorAdapter: SimulatedIrSensorAdapter;
  wmsAdapter: SandboxWmsAdapter;
}

const ReceivingContext = createContext<ReceivingContextValue | null>(null);

export const ReceivingProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [state, setState] = useState<PersistedState>(() => {
    const loaded = dbAdapter.loadState();
    if (loaded && Array.isArray(loaded.asns) && loaded.asns.length > 0) {
      return loaded;
    }
    return buildDefaultState();
  });

  const [isStreaming, setIsStreaming] = useState(false);
  const [isSimulatingTransition, setIsSimulatingTransition] = useState(false);
  const [selectedInspectionEpc, setSelectedInspectionEpc] = useState<string | null>(null);
  const [lastNotification, setLastNotification] = useState<{
    type: 'info' | 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const readerAdapter = useMemo(
    () => new SimulatedRfidReaderAdapter(state.settings.readerId),
    [state.settings.readerId]
  );
  const sensorAdapter = useMemo(() => new SimulatedIrSensorAdapter(), []);
  const wmsAdapter = useMemo(() => new SandboxWmsAdapter(), []);

  useEffect(() => {
    dbAdapter.saveState(state);
  }, [state]);

  const appendAudit = (
    prevLogs: AuditLogEntry[],
    entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
  ): AuditLogEntry[] => {
    const newEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    return [newEntry, ...prevLogs].slice(0, 150);
  };

  // Continuous live telemetry stream simulation when toggled ON
  useEffect(() => {
    if (!isStreaming) return;
    const interval = window.setInterval(() => {
      setState((prev) => {
        const asn =
          prev.asns.find((a) => a.asnNumber === prev.activeAsnNumber) || prev.asns[0];
        const pool = asn ? [...asn.expectedEpcs] : ['EPC001', 'EPC002'];
        if (prev.activeScenario === 'stationary_stray') {
          pool.push('EPC888');
        }
        const chosenEpc = pool[Math.floor(Math.random() * pool.length)];
        const isStray = chosenEpc === 'EPC888';
        const antenna = (isStray ? 1 : ((Math.floor(Math.random() * 4) + 1) as 1 | 2 | 3 | 4));
        const rssiDbm = isStray
          ? -71 - Math.floor(Math.random() * 4)
          : -46 - Math.floor(Math.random() * 11);

        const newEvt: RfidReadEvent = {
          id: `rfid-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sessionId: prev.settings.activeSessionId,
          epc: chosenEpc,
          timestamp: new Date().toISOString(),
          antenna,
          rssiDbm,
          readCount: 1 + Math.floor(Math.random() * 3),
          readerId: prev.settings.readerId,
          source: 'Simulated UHF Reader',
        };
        return {
          ...prev,
          rfidEvents: [newEvt, ...prev.rfidEvents].slice(0, 300),
        };
      });
    }, 1800);

    return () => window.clearInterval(interval);
  }, [isStreaming]);

  const activeAsn = useMemo(
    () => state.asns.find((a) => a.asnNumber === state.activeAsnNumber) || state.asns[0],
    [state.asns, state.activeAsnNumber]
  );

  const { annotatedEvents, deduplicatedEvents, duplicateCount } = useMemo(
    () => deduplicateRfidEvents(state.rfidEvents, state.settings.dedupWindowSeconds),
    [state.rfidEvents, state.settings.dedupWindowSeconds]
  );

  const verification = useMemo(
    () =>
      runAiVerificationEngine(
        activeAsn,
        state.rfidEvents,
        state.irEvents,
        state.settings
      ),
    [activeAsn, state.rfidEvents, state.irEvents, state.settings]
  );

  // Merge operator inspection approvals and dismissed stray flags into exceptions & analyses
  const mergedExceptions = useMemo(() => {
    return verification.exceptions.map((exc) => {
      const key = `${exc.asnNumber}:${exc.epc}`;
      const isDismissed = state.dismissedExceptionEpcs.includes(key);
      const matchingInspection = state.inspections.find(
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
  }, [verification.exceptions, state.dismissedExceptionEpcs, state.inspections]);

  const runScenario = (scenario: ScenarioId) => {
    setIsSimulatingTransition(true);
    window.setTimeout(() => {
      const scenarioMeta = SCENARIO_CATALOG.find((s) => s.id === scenario);
      setState((prev) => {
        const nextSessionId = `SESS-${scenario.toUpperCase().slice(0, 6)}-${Date.now()
          .toString()
          .slice(-4)}`;
        const telemetry = generateScenarioTelemetry(
          scenario,
          nextSessionId,
          prev.settings.readerId
        );

        const nextStatus =
          scenario === 'correct_shipment' ? 'In Receiving' : 'Verification Required';

        return {
          ...prev,
          activeAsnNumber: 'ASN-1001',
          activeScenario: scenario,
          rfidEvents: [...telemetry.rfidEvents].reverse(),
          irEvents: telemetry.irEvents,
          dismissedExceptionEpcs: [],
          asns: prev.asns.map((a) =>
            a.asnNumber === 'ASN-1001' ? { ...a, arrivalStatus: nextStatus } : a
          ),
          settings: {
            ...prev.settings,
            activeSessionId: nextSessionId,
          },
          auditLogs: appendAudit(prev.auditLogs, {
            actor: 'Scenario Simulator',
            action: `Executed Scenario: ${scenarioMeta?.shortLabel || scenario}`,
            target: 'ASN-1001',
            details: telemetry.transitSummary,
            category: 'Scenario',
          }),
        };
      });
      setIsSimulatingTransition(false);
      setLastNotification({
        type: scenario === 'correct_shipment' ? 'success' : 'warning',
        text: `Simulated "${scenarioMeta?.shortLabel}" on ASN-1001.`,
      });
    }, 220);
  };

  const injectSingleRfidEvent = (payload: {
    epc: string;
    antenna: 1 | 2 | 3 | 4;
    rssiDbm: number;
    readCount: number;
  }) => {
    const cleanEpc = payload.epc.trim().toUpperCase();
    if (!cleanEpc) return;
    setState((prev) => {
      const evt: RfidReadEvent = {
        id: `rfid-man-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sessionId: prev.settings.activeSessionId,
        epc: cleanEpc,
        timestamp: new Date().toISOString(),
        antenna: payload.antenna,
        rssiDbm: payload.rssiDbm,
        readCount: payload.readCount,
        readerId: prev.settings.readerId,
        source: 'Simulated UHF Reader',
      };
      return {
        ...prev,
        rfidEvents: [evt, ...prev.rfidEvents],
        auditLogs: appendAudit(prev.auditLogs, {
          actor: 'Operator Simulator',
          action: 'Injected Simulated RFID Read',
          target: cleanEpc,
          details: `ANT-${payload.antenna}, ${payload.rssiDbm} dBm, ${payload.readCount} read(s).`,
          category: 'Telemetry',
        }),
      };
    });
    setLastNotification({
      type: 'info',
      text: `Injected simulated RFID read for ${cleanEpc} on ANT-${payload.antenna}.`,
    });
  };

  const clearRfidEvents = () => {
    setState((prev) => ({
      ...prev,
      rfidEvents: [],
      auditLogs: appendAudit(prev.auditLogs, {
        actor: 'Operator',
        action: 'Cleared RFID Event Log',
        target: prev.settings.activeSessionId,
        details: 'Cleared simulated UHF portal read buffer.',
        category: 'Telemetry',
      }),
    }));
  };

  const triggerIrEvent = (sensorId: IrSensorId, sensorState: 'Interrupted' | 'Cleared') => {
    setState((prev) => {
      const latestSeq =
        prev.irEvents.length > 0
          ? prev.irEvents[prev.irEvents.length - 1].transitSequenceId
          : `TR-MAN-${Math.floor(Date.now() / 1000)}`;
      const evt: IrSensorEvent = {
        id: `ir-man-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sensorId,
        sensorLabel: sensorId === 'IR-1' ? 'Outer Yard Gate' : 'Inner Dock Gate',
        state: sensorState,
        timestamp: new Date().toISOString(),
        transitSequenceId: latestSeq,
        source: 'Simulated IR Gate',
      };
      return {
        ...prev,
        irEvents: [...prev.irEvents, evt],
      };
    });
  };

  const simulateIrPassage = (direction: 'Inbound' | 'Outbound') => {
    const now = Date.now();
    const seqId = `TR-SIM-${Math.floor(now / 1000)}`;
    const first: IrSensorId = direction === 'Inbound' ? 'IR-1' : 'IR-2';
    const second: IrSensorId = direction === 'Inbound' ? 'IR-2' : 'IR-1';

    const events: IrSensorEvent[] = [
      {
        id: `ir-${seqId}-1`,
        sensorId: first,
        sensorLabel: first === 'IR-1' ? 'Outer Yard Gate' : 'Inner Dock Gate',
        state: 'Interrupted',
        timestamp: new Date(now - 2400).toISOString(),
        transitSequenceId: seqId,
        source: 'Simulated IR Gate',
      },
      {
        id: `ir-${seqId}-2`,
        sensorId: first,
        sensorLabel: first === 'IR-1' ? 'Outer Yard Gate' : 'Inner Dock Gate',
        state: 'Cleared',
        timestamp: new Date(now - 1500).toISOString(),
        transitSequenceId: seqId,
        source: 'Simulated IR Gate',
      },
      {
        id: `ir-${seqId}-3`,
        sensorId: second,
        sensorLabel: second === 'IR-1' ? 'Outer Yard Gate' : 'Inner Dock Gate',
        state: 'Interrupted',
        timestamp: new Date(now - 1200).toISOString(),
        transitSequenceId: seqId,
        source: 'Simulated IR Gate',
      },
      {
        id: `ir-${seqId}-4`,
        sensorId: second,
        sensorLabel: second === 'IR-1' ? 'Outer Yard Gate' : 'Inner Dock Gate',
        state: 'Cleared',
        timestamp: new Date(now - 200).toISOString(),
        transitSequenceId: seqId,
        source: 'Simulated IR Gate',
      },
    ];

    setState((prev) => ({
      ...prev,
      irEvents: events,
      auditLogs: appendAudit(prev.auditLogs, {
        actor: 'Sensor Simulator',
        action: `Simulated ${direction} Optical Gate Sequence`,
        target: seqId,
        details: `${first} triggered before ${second}.`,
        category: 'Telemetry',
      }),
    }));

    setLastNotification({
      type: direction === 'Inbound' ? 'success' : 'warning',
      text: `Simulated ${direction} optical gate passage (${first} -> ${second}).`,
    });
  };

  const clearIrEvents = () => {
    setState((prev) => ({
      ...prev,
      irEvents: [],
    }));
  };

  const addAsn = (asnInput: Omit<AsnRecord, 'id' | 'isSimulated'>) => {
    const newAsn: AsnRecord = {
      ...asnInput,
      id: `asn-${Date.now()}`,
      isSimulated: true,
    };
    setState((prev) => ({
      ...prev,
      asns: [newAsn, ...prev.asns],
      activeAsnNumber: newAsn.asnNumber,
      auditLogs: appendAudit(prev.auditLogs, {
        actor: 'Operator',
        action: 'Created ASN Record',
        target: newAsn.asnNumber,
        details: `Supplier: ${newAsn.supplier} (${newAsn.expectedCartonCount} cartons).`,
        category: 'ASN',
      }),
    }));
    setLastNotification({
      type: 'success',
      text: `Created ${newAsn.asnNumber} with ${newAsn.expectedCartonCount} expected carton(s).`,
    });
  };

  const updateAsn = (updated: AsnRecord) => {
    setState((prev) => ({
      ...prev,
      asns: prev.asns.map((a) => (a.id === updated.id ? updated : a)),
      auditLogs: appendAudit(prev.auditLogs, {
        actor: 'Operator',
        action: 'Updated ASN Record',
        target: updated.asnNumber,
        details: `Updated expected EPC list (${updated.expectedEpcs.length} EPCs) and status "${updated.arrivalStatus}".`,
        category: 'ASN',
      }),
    }));
    setLastNotification({
      type: 'success',
      text: `Updated ${updated.asnNumber}.`,
    });
  };

  const deleteAsn = (id: string) => {
    setState((prev) => {
      const target = prev.asns.find((a) => a.id === id);
      const remaining = prev.asns.filter((a) => a.id !== id);
      const nextActive =
        prev.activeAsnNumber === target?.asnNumber
          ? remaining[0]?.asnNumber || ''
          : prev.activeAsnNumber;
      return {
        ...prev,
        asns: remaining,
        activeAsnNumber: nextActive,
        auditLogs: appendAudit(prev.auditLogs, {
          actor: 'Operator',
          action: 'Deleted ASN Record',
          target: target?.asnNumber || id,
          details: 'Removed ASN from local demo store.',
          category: 'ASN',
        }),
      };
    });
  };

  const importAsns = (records: Omit<AsnRecord, 'id' | 'isSimulated'>[]) => {
    const stamped = records.map((r, idx) => ({
      ...r,
      id: `asn-imp-${Date.now()}-${idx}`,
      isSimulated: true,
    }));
    setState((prev) => ({
      ...prev,
      asns: [...stamped, ...prev.asns],
      auditLogs: appendAudit(prev.auditLogs, {
        actor: 'Operator',
        action: 'Imported ASN Batch',
        target: `${stamped.length} record(s)`,
        details: `Imported ASNs: ${stamped.map((s) => s.asnNumber).join(', ')}`,
        category: 'ASN',
      }),
    }));
    setLastNotification({
      type: 'success',
      text: `Imported ${stamped.length} ASN record(s).`,
    });
  };

  const submitInspection = (
    record: Omit<OperatorInspectionRecord, 'id' | 'inspectedAt'>
  ) => {
    const newRecord: OperatorInspectionRecord = {
      ...record,
      id: `insp-${Date.now()}`,
      inspectedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      inspections: [newRecord, ...prev.inspections],
      auditLogs: appendAudit(prev.auditLogs, {
        actor: record.operatorName || 'Dock Operator',
        action: `Operator Inspection ${record.decision}`,
        target: `${record.asnNumber} / ${record.epc}`,
        details: `${record.physicalResult} · ${record.rescanResult} · Action: ${record.correctiveAction}`,
        category: 'Inspection',
      }),
    }));
    setLastNotification({
      type: record.decision === 'Approved' ? 'success' : 'warning',
      text: `Inspection ${record.decision.toLowerCase()} for ${record.epc}.`,
    });
  };

  const dismissStrayException = (asnNumber: string, epc: string, reason: string) => {
    const key = `${asnNumber}:${epc}`;
    setState((prev) => ({
      ...prev,
      dismissedExceptionEpcs: Array.from(new Set([...prev.dismissedExceptionEpcs, key])),
      auditLogs: appendAudit(prev.auditLogs, {
        actor: 'Dock Operator',
        action: 'Dismissed Stray Read Exception',
        target: `${asnNumber} / ${epc}`,
        details: reason,
        category: 'Inspection',
      }),
    }));
    setLastNotification({
      type: 'info',
      text: `Dismissed ${epc} as stationary stray read.`,
    });
  };

  const simulateTargetedRescan = (epc: string) => {
    setState((prev) => {
      const now = Date.now();
      const burst: RfidReadEvent[] = [
        {
          id: `rfid-rescan-${now}-1`,
          sessionId: prev.settings.activeSessionId,
          epc,
          timestamp: new Date(now - 200).toISOString(),
          antenna: 2,
          rssiDbm: -45,
          readCount: 4,
          readerId: prev.settings.readerId,
          source: 'Simulated UHF Reader',
        },
        {
          id: `rfid-rescan-${now}-2`,
          sessionId: prev.settings.activeSessionId,
          epc,
          timestamp: new Date(now).toISOString(),
          antenna: 3,
          rssiDbm: -48,
          readCount: 3,
          readerId: prev.settings.readerId,
          source: 'Simulated UHF Reader',
        },
      ];
      return {
        ...prev,
        rfidEvents: [...burst, ...prev.rfidEvents],
        auditLogs: appendAudit(prev.auditLogs, {
          actor: 'Operator Rescan Simulator',
          action: 'Targeted Rescan Executed',
          target: epc,
          details: 'Simulated handheld/portal targeted rescan captured 7 reads across ANT-2 and ANT-3.',
          category: 'Telemetry',
        }),
      };
    });
    setLastNotification({
      type: 'success',
      text: `Targeted rescan captured strong simulated reads for ${epc}.`,
    });
  };

  const commitWmsReceipt = (payload: {
    asnNumber: string;
    approvedBy: string;
    notes: string;
    lines: WmsReceiptLine[];
  }) => {
    const asn = state.asns.find((a) => a.asnNumber === payload.asnNumber);
    const receiptNum = `SBX-RCPT-${String(state.wmsReceipts.length + 99).padStart(4, '0')}`;
    const newReceipt: WmsSandboxReceipt = {
      id: `rcpt-${Date.now()}`,
      receiptNumber: receiptNum,
      asnNumber: payload.asnNumber,
      supplier: asn?.supplier || 'Unknown Supplier',
      shipmentReference: asn?.shipmentReference || 'N/A',
      committedAt: new Date().toISOString(),
      approvedBy: payload.approvedBy,
      palletDirection: verification.passage.direction,
      environmentLabel: 'WMS SANDBOX (SIMULATED)',
      notes: payload.notes,
      lines: payload.lines,
    };

    setState((prev) => ({
      ...prev,
      wmsReceipts: [newReceipt, ...prev.wmsReceipts],
      asns: prev.asns.map((a) =>
        a.asnNumber === payload.asnNumber
          ? { ...a, arrivalStatus: 'Committed (Sandbox)' }
          : a
      ),
      auditLogs: appendAudit(prev.auditLogs, {
        actor: payload.approvedBy,
        action: 'Committed Simulated WMS Receipt',
        target: `${payload.asnNumber} / ${receiptNum}`,
        details: `${payload.lines.length} carton line(s) recorded in WMS Sandbox (not live production).`,
        category: 'WMS Sandbox',
      }),
    }));

    setLastNotification({
      type: 'success',
      text: `Simulated receipt ${receiptNum} committed to WMS Sandbox.`,
    });
  };

  const updateSettings = (next: VerificationSettings) => {
    setState((prev) => ({
      ...prev,
      settings: next,
      auditLogs: appendAudit(prev.auditLogs, {
        actor: 'Administrator',
        action: 'Updated Verification Settings',
        target: next.dockDoorId,
        details: `Dedup: ${next.dedupWindowSeconds}s, Weak RSSI: ${next.weakRssiThresholdDbm} dBm, Min Reads: ${next.minReadCountThreshold}.`,
        category: 'Settings',
      }),
    }));
    setLastNotification({
      type: 'success',
      text: 'Verification thresholds and adapter configuration saved.',
    });
  };

  const resetDemoData = () => {
    setIsStreaming(false);
    dbAdapter.clearState();
    const fresh = buildDefaultState();
    setState({
      ...fresh,
      auditLogs: [
        {
          id: `aud-reset-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: 'Operator',
          action: 'Reset Demo Environment',
          target: 'All Local State',
          details: 'Restored sample ASN-1001..1003 and baseline Correct Shipment telemetry.',
          category: 'Settings',
        },
      ],
    });
    setLastNotification({
      type: 'info',
      text: 'Demo data reset to clean baseline (ASN-1001 Correct Shipment).',
    });
  };

  return (
    <ReceivingContext.Provider
      value={{
        activeNav,
        setActiveNav,
        asns: state.asns,
        activeAsnNumber: state.activeAsnNumber,
        setActiveAsnNumber: (asnNumber) =>
          setState((prev) => ({ ...prev, activeAsnNumber: asnNumber })),
        activeAsn,
        activeScenario: state.activeScenario,
        rfidEvents: state.rfidEvents,
        annotatedRfidEvents: annotatedEvents,
        deduplicatedRfidEvents: deduplicatedEvents,
        duplicateReadCount: duplicateCount,
        irEvents: state.irEvents,
        passage: verification.passage,
        analyses: verification.analyses,
        exceptions: mergedExceptions,
        stackLight: verification.stackLight,
        overallSummary: verification.overallSummary,
        inspections: state.inspections,
        wmsReceipts: state.wmsReceipts,
        auditLogs: state.auditLogs,
        settings: state.settings,
        isStreaming,
        isSimulatingTransition,
        lastNotification,
        clearNotification: () => setLastNotification(null),
        toggleStream: () => setIsStreaming((v) => !v),
        runScenario,
        injectSingleRfidEvent,
        clearRfidEvents,
        triggerIrEvent,
        simulateIrPassage,
        clearIrEvents,
        addAsn,
        updateAsn,
        deleteAsn,
        importAsns,
        submitInspection,
        dismissStrayException,
        simulateTargetedRescan,
        commitWmsReceipt,
        updateSettings,
        resetDemoData,
        selectedInspectionEpc,
        setSelectedInspectionEpc,
        readerAdapter,
        sensorAdapter,
        wmsAdapter,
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
