export type NavSection =
  | 'overview'
  | 'asn'
  | 'rfid'
  | 'sensors'
  | 'verification'
  | 'exceptions'
  | 'inspection'
  | 'wms'
  | 'reports'
  | 'settings';

export type ScenarioId =
  | 'correct_shipment'
  | 'unread_carton'
  | 'extra_carton'
  | 'stationary_stray'
  | 'reverse_passage';

export type AsnArrivalStatus =
  | 'Expected'
  | 'In Receiving'
  | 'Verification Required'
  | 'Verified'
  | 'Committed (Sandbox)';

export type PackagingClass =
  | 'Standard Corrugated'
  | 'Metal-Shielded Chassis'
  | 'Liquid-Bearing Container'
  | 'High-Density Electronics';

export interface ExpectedCarton {
  epc: string;
  sku: string;
  description: string;
  packagingClass: PackagingClass;
  expectedQty: number;
}

export interface AsnRecord {
  id: string;
  asnNumber: string;
  supplier: string;
  shipmentReference: string;
  dockDoor: string;
  expectedCartonCount: number;
  expectedEpcs: string[];
  cartonDetails: ExpectedCarton[];
  arrivalStatus: AsnArrivalStatus;
  scheduledArrival: string;
  notes?: string;
  isSimulated: boolean;
}

export interface RfidReadEvent {
  id: string;
  sessionId: string;
  epc: string;
  timestamp: string;
  antenna: 1 | 2 | 3 | 4;
  rssiDbm: number;
  readCount: number;
  readerId: string;
  source: 'Simulated UHF Reader' | 'Live LLRP Adapter';
  isDuplicateInWindow?: boolean;
}

export type IrSensorId = 'IR-1' | 'IR-2';

export interface IrSensorEvent {
  id: string;
  sensorId: IrSensorId;
  sensorLabel: string;
  state: 'Interrupted' | 'Cleared';
  timestamp: string;
  transitSequenceId: string;
  source: 'Simulated IR Gate' | 'Live GPIO/Modbus Adapter';
}

export type PalletDirection = 'Inbound' | 'Outbound / Reverse' | 'Indeterminate' | 'Idle';

export type PalletPassageStatus =
  | 'Passage Confirmed'
  | 'Reverse Passage Alert'
  | 'Gate Active / In Transit'
  | 'Awaiting Passage';

export type VerificationStatus = 'Received' | 'Not Observed' | 'Extra' | 'Verify Required';

export type VerificationCategory =
  | 'Confirmed Receipt'
  | 'Unread vs. Missing Uncertain'
  | 'Unexpected Extra Carton'
  | 'Weak / Intermittent Signal'
  | 'Duplicate Burst Observed'
  | 'Possible Stray Read (Stationary)'
  | 'Reverse Passage Hold';

export interface EpcVerificationAnalysis {
  epc: string;
  asnNumber: string;
  expectedInAsn: boolean;
  status: VerificationStatus;
  category: VerificationCategory;
  confidenceScore: number; // 0-100 simulated rules confidence
  readCount: number;
  uniqueAntennas: number[];
  avgRssiDbm: number | null;
  minRssiDbm: number | null;
  maxRssiDbm: number | null;
  firstSeen: string | null;
  lastSeen: string | null;
  withinPassageWindow: boolean;
  stationaryPersistenceDetected: boolean;
  passageProbability: number; // 0-100
  uncertaintyNote: string;
  explanationFactors: string[];
  recommendedAction: string;
  modelLabel: string;
}

export type ExceptionType =
  | 'Expected Not Detected'
  | 'Unexpected EPC'
  | 'Weak / Intermittent Read'
  | 'Duplicate Read Burst'
  | 'Possible Stray Read'
  | 'Reverse Passage Hold';

export interface ReceivingException {
  id: string;
  asnNumber: string;
  epc: string;
  type: ExceptionType;
  status: VerificationStatus;
  severity: 'High' | 'Medium' | 'Low';
  detectedAt: string;
  summary: string;
  aiRecommendation: string;
  resolved: boolean;
  resolutionNotes?: string;
}

export type PhysicalInspectionOutcome =
  | 'Confirmed Present'
  | 'Confirmed Missing / Short Ship'
  | 'Confirmed Extra / Unlisted'
  | 'Damaged / Relabelled'
  | 'False Read / Adjacent Rack';

export type RescanOutcome =
  | 'Handheld Scan Matched'
  | 'Handheld Scan Unreadable'
  | 'Not Rescanned';

export type OperatorDecision = 'Pending' | 'Approved' | 'Rejected';

export interface OperatorInspectionRecord {
  id: string;
  asnNumber: string;
  epc: string;
  exceptionType: string;
  physicalResult: PhysicalInspectionOutcome;
  rescanResult: RescanOutcome;
  manualBarcode: string;
  correctiveAction: string;
  comments: string;
  operatorName: string;
  decision: OperatorDecision;
  inspectedAt: string;
}

export interface WmsReceiptLine {
  epc: string;
  sku: string;
  description: string;
  verificationSource: 'RFID + IR Confirmed' | 'Operator Approved Override' | 'Manual Barcode Verified';
  finalStatus: 'Accepted' | 'Quarantined Extra' | 'Short Shipped';
  avgRssiDbm: number | null;
}

export interface WmsSandboxReceipt {
  id: string;
  receiptNumber: string;
  asnNumber: string;
  supplier: string;
  shipmentReference: string;
  committedAt: string;
  approvedBy: string;
  palletDirection: PalletDirection;
  lines: WmsReceiptLine[];
  environmentLabel: 'WMS SANDBOX (SIMULATED)';
  notes: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  details: string;
  category: 'Scenario' | 'ASN' | 'Inspection' | 'WMS Sandbox' | 'Settings' | 'Telemetry';
}

export interface VerificationSettings {
  dedupWindowSeconds: number;
  weakRssiThresholdDbm: number;
  minReadCountThreshold: number;
  stationaryPersistenceSeconds: number;
  autoAcceptConfidenceThreshold: number;
  activeSessionId: string;
  readerId: string;
  dockDoorId: string;
  hardwareMode: {
    rfid: 'Simulated' | 'LLRP Ready (Stub)';
    sensors: 'Simulated' | 'GPIO/Modbus Ready (Stub)';
    database: 'LocalStorage' | 'Backend API Ready (Stub)';
    wms: 'Sandbox' | 'Production API Ready (Stub)';
  };
}
