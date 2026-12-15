export type NavSection =
  | 'overview'
  | 'asn'
  | 'rfid'
  | 'sensors'
  | 'verification'
  | 'ai-verification'
  | 'exceptions'
  | 'inspection'
  | 'wms'
  | 'reports'
  | 'model-performance'
  | 'monitoring'
  | 'admin'
  | 'settings';

export type VerificationSubTab = 'matrix' | 'sensors' | 'wms';
export type ExceptionsSubTab = 'exceptions' | 'inspection';
export type OperatingMode = 'live' | 'demo';

export type UserRole = 'Operator' | 'Manager' | 'Admin';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  createdAt?: string;
}

export type SystemOperationalStatus = 'LIVE' | 'DEGRADED' | 'OFFLINE' | 'SIMULATED';

export type ConfidenceCategory = 'High' | 'Medium' | 'Needs Check';

export type AiConditionStatus =
  | 'Pass'
  | 'Attention Required'
  | 'Damage / Exception Detected'
  | 'Unclear Image';

export type ClassProbabilityMap = Record<AiConditionStatus, number>;

export interface AiVisualFinding {
  category: string;
  observation: string;
  severity: 'Info' | 'Warning' | 'Critical';
  supportingSignal: string;
}

export interface AiImageVerificationResult {
  id: string;
  fileName: string;
  imagePreviewUrl: string;
  asnNumber: string;
  dockDoor: string;
  model: string;
  analyzedAt: string;
  summary: string;
  conditionStatus: AiConditionStatus;
  rawConfidencePct: number;
  calibratedConfidencePct: number;
  overallConfidencePct: number;
  confidenceCategory: ConfidenceCategory;
  confidenceSource: 'Token Logprobs (Temperature-Calibrated)' | 'Structured Logit Calibration';
  calibrationTemperature: number;
  classProbabilities: ClassProbabilityMap;
  abstained: boolean;
  abstentionReason?: string;
  visibleCartonEstimate: number;
  palletWrapStatus: string;
  visibleIdentifiers: string[];
  supportingEvidence: string[];
  decisionReasons: string[];
  findings: AiVisualFinding[];
  recommendedActions: string[];
  telemetryMetrics?: {
    avgLogprob?: number;
    margin?: number;
    entropy?: number;
  };
  operatorOverride?: {
    decision: OperatorDecision;
    reason: string;
    operatorName: string;
    overriddenAt: string;
    finalOutcome: string;
  };
}

export type AsnArrivalStatus =
  | 'Expected'
  | 'In Receiving'
  | 'Verification Required'
  | 'Verified'
  | 'Committed';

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
}

export interface RfidReadEvent {
  id: string;
  sessionId: string;
  epc: string;
  timestamp: string;
  receivedAt?: string;
  antenna: 1 | 2 | 3 | 4;
  rssiDbm: number;
  rssiRaw?: number;
  readCount: number;
  readerId: string;
  serialNo?: string;
  customCode?: string;
  source: string;
  batchType?: 'latest' | 'history';
  isDuplicateInWindow?: boolean;
}

export type IrSensorId = 'IR-1' | 'IR-2' | 'IR-3';

export interface IrSensorEvent {
  id: string;
  sensorId: IrSensorId;
  sensorLabel: string;
  state: 'Interrupted' | 'Cleared';
  timestamp: string;
  transitSequenceId: string;
  source: string;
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

export type TransitSignalProfile =
  | 'Inbound Aligned'
  | 'Reverse Gate Hold'
  | 'No Gate Match'
  | 'Stationary Noise Profile';

export interface EpcVerificationAnalysis {
  epc: string;
  asnNumber: string;
  expectedInAsn: boolean;
  status: VerificationStatus;
  category: VerificationCategory;
  engineType: 'Deterministic Rule Engine';
  rulesPassed: number;
  rulesTotal: number;
  ruleCheckSummary: string;
  transitSignalProfile: TransitSignalProfile;
  readCount: number;
  uniqueAntennas: number[];
  avgRssiDbm: number | null;
  minRssiDbm: number | null;
  maxRssiDbm: number | null;
  firstSeen: string | null;
  lastSeen: string | null;
  withinPassageWindow: boolean;
  stationaryPersistenceDetected: boolean;
  uncertaintyNote: string;
  explanationFactors: string[];
  recommendedAction: string;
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
  ruleGuidance: string;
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
  originalRecommendation?: string;
  physicalResult: PhysicalInspectionOutcome;
  rescanResult: RescanOutcome;
  manualBarcode: string;
  correctiveAction: string;
  comments: string;
  operatorName: string;
  decision: OperatorDecision;
  inspectedAt: string;
}

export interface OperatorOverrideRecord {
  id: string;
  timestamp: string;
  sourceType: 'AI Visual' | 'Deterministic Rule Engine';
  targetRef: string;
  operatorName: string;
  originalRecommendation: string;
  operatorDecision: OperatorDecision;
  overrideReason: string;
  finalOutcome: string;
}

export interface AlertRuleConfig {
  rssiDriftThresholdDbm: number;
  weakRssiMeanThresholdDbm: number;
  aiAbstentionAlertEnabled: boolean;
  lowConfidenceAlertPct: number;
  overrideRateAlertPct: number;
  apiDisconnectAlertEnabled: boolean;
  reversePassageAlertEnabled: boolean;
}

export interface SystemAlert {
  id: string;
  severity: 'Critical' | 'Warning' | 'Info';
  category: 'Connectivity' | 'Signal Drift' | 'AI Validation' | 'Override Rate' | 'Safety Gate';
  title: string;
  message: string;
  metricValue?: string;
  thresholdValue?: string;
  triggeredAt: string;
  acknowledged: boolean;
}

export interface WmsReceiptLine {
  epc: string;
  sku: string;
  description: string;
  verificationSource: 'RFID + IR Confirmed' | 'Operator Approved Override' | 'Manual Barcode Verified';
  finalStatus: 'Accepted' | 'Quarantined Extra' | 'Short Shipped';
  avgRssiDbm: number | null;
}

export interface WmsReceipt {
  id: string;
  receiptNumber: string;
  asnNumber: string;
  supplier: string;
  shipmentReference: string;
  committedAt: string;
  approvedBy: string;
  palletDirection: PalletDirection;
  lines: WmsReceiptLine[];
  notes: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  details: string;
  category: 'ASN' | 'Inspection' | 'WMS' | 'Settings' | 'Telemetry' | 'Auth' | 'AI';
}

export interface VerificationSettings {
  operatingMode: OperatingMode;
  apiHost: string;
  rfidLatestUrl: string;
  rfidHistoryUrl: string;
  pollingIntervalMs: number;
  autoPoll: boolean;
  dedupWindowSeconds: number;
  weakRssiThresholdDbm: number;
  minReadCountThreshold: number;
  stationaryPersistenceSeconds: number;
  activeSessionId: string;
  readerId: string;
  dockDoorId: string;
}

export interface ApiConnectionStatus {
  state: 'unconfigured' | 'connecting' | 'connected' | 'error';
  message: string;
  lastSyncedAt: string | null;
  latencyMs: number | null;
}

export interface ActivityNotification {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  nav?: NavSection;
}

export interface ObjectDetectionMetrics {
  totalExpected: number;
  uniqueDetectedEpcs: number;
  uniqueExpectedDetected: number;
  unreadExpected: number;
  extraEpcs: number;
  duplicateReads: number;
  withinWindowDuplicateReads: number;
  detectionRatePct: number;
  rawEventCount: number;
  totalHardwareReadBursts: number;
  detectedExpectedEpcs: string[];
  unreadExpectedEpcs: string[];
  extraEpcList: string[];
}

export interface OpticalSensorChannelSummary {
  sensorId: IrSensorId;
  sensorLabel: string;
  totalEvents: number;
  interruptedCount: number;
  clearedCount: number;
  firstInterruptedAt: string | null;
  lastInterruptedAt: string | null;
  lastClearedAt: string | null;
  lastEventAt: string | null;
  currentState: 'Interrupted' | 'Cleared' | 'No Data';
  interruptionTimestamps: string[];
}

export type OpticalMovementDirection = 'IN' | 'OUT' | 'Indeterminate' | 'Idle';

export interface OpticalSensorMetrics {
  sensors: Record<IrSensorId, OpticalSensorChannelSummary>;
  sensorList: OpticalSensorChannelSummary[];
  activationSequence: IrSensorId[];
  activationSequenceLabel: string;
  movementDirection: OpticalMovementDirection;
  totalSensorEvents: number;
  totalInterruptions: number;
  passageCount: number;
  uniqueCartonCount: number;
  isThreeSensorActive: boolean;
  latestSequenceId: string | null;
  sequenceNote: string;
}

export type DockDoorIdentifier = 'Dock Door 1' | 'Dock Door 2';

export interface DoorRfidEvent {
  id: string;
  epc: string;
  dockDoor: DockDoorIdentifier | string;
  timestamp: string;
  antenna?: 1 | 2 | 3 | 4;
  rssiDbm?: number;
  isSimulated?: boolean;
}

export type TwoDoorTransitStatus =
  | 'Matched'
  | 'Missing Door 1'
  | 'Missing Door 2'
  | 'Unmatched'
  | 'Invalid Sequence';

export interface TwoDoorTransitRecord {
  epc: string;
  expectedInAsn: boolean;
  door1Timestamp: string | null;
  door2Timestamp: string | null;
  door1ReadCount: number;
  door2ReadCount: number;
  duplicateEventsIgnored: number;
  transitTimeMs: number | null;
  transitTimeSeconds: number | null;
  transitTimeFormatted: string;
  status: TwoDoorTransitStatus;
  note: string;
}

export interface TwoDoorTrackingSummary {
  records: TwoDoorTransitRecord[];
  matchedCount: number;
  missingDoor1Count: number;
  missingDoor2Count: number;
  unmatchedCount: number;
  invalidSequenceCount: number;
  duplicateEventsIgnored: number;
  avgTransitTimeMs: number | null;
  avgTransitTimeSeconds: number | null;
  isSimulatedData: boolean;
}
