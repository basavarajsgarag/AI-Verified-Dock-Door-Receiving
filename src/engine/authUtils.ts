import { NavSection, UserRole } from '../types/receiving';

export type PermissionAction =
  | 'view_operations'
  | 'run_ai_inspection'
  | 'submit_operator_inspection'
  | 'override_ai_decision'
  | 'manage_asn'
  | 'commit_wms'
  | 'view_model_performance'
  | 'export_model_card'
  | 'view_monitoring'
  | 'acknowledge_alerts'
  | 'configure_alert_rules'
  | 'edit_system_settings'
  | 'manage_users'
  | 'run_qa_diagnostics';

const ROLE_PERMISSIONS: Record<UserRole, Set<PermissionAction>> = {
  Operator: new Set<PermissionAction>([
    'view_operations',
    'run_ai_inspection',
    'submit_operator_inspection',
    'override_ai_decision',
    'commit_wms',
    'view_monitoring',
    'acknowledge_alerts',
  ]),
  Manager: new Set<PermissionAction>([
    'view_operations',
    'run_ai_inspection',
    'submit_operator_inspection',
    'override_ai_decision',
    'manage_asn',
    'commit_wms',
    'view_model_performance',
    'export_model_card',
    'view_monitoring',
    'acknowledge_alerts',
    'configure_alert_rules',
    'edit_system_settings',
  ]),
  Admin: new Set<PermissionAction>([
    'view_operations',
    'run_ai_inspection',
    'submit_operator_inspection',
    'override_ai_decision',
    'manage_asn',
    'commit_wms',
    'view_model_performance',
    'export_model_card',
    'view_monitoring',
    'acknowledge_alerts',
    'configure_alert_rules',
    'edit_system_settings',
    'manage_users',
    'run_qa_diagnostics',
  ]),
};

export const NAV_ALLOWED_ROLES: Record<NavSection, UserRole[]> = {
  overview: ['Operator', 'Manager', 'Admin'],
  asn: ['Operator', 'Manager', 'Admin'],
  rfid: ['Operator', 'Manager', 'Admin'],
  sensors: ['Operator', 'Manager', 'Admin'],
  verification: ['Operator', 'Manager', 'Admin'],
  'ai-verification': ['Operator', 'Manager', 'Admin'],
  exceptions: ['Operator', 'Manager', 'Admin'],
  inspection: ['Operator', 'Manager', 'Admin'],
  wms: ['Operator', 'Manager', 'Admin'],
  reports: ['Operator', 'Manager', 'Admin'],
  'model-performance': ['Manager', 'Admin'],
  monitoring: ['Operator', 'Manager', 'Admin'],
  admin: ['Admin'],
  settings: ['Operator', 'Manager', 'Admin'],
};

export function hasPermission(
  role: UserRole | null | undefined,
  action: PermissionAction
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}

export function canAccessNavSection(
  role: UserRole | null | undefined,
  nav: NavSection
): boolean {
  if (!role) return false;
  return NAV_ALLOWED_ROLES[nav]?.includes(role) ?? false;
}

export function getRoleSummary(role: UserRole): {
  title: string;
  scopeDescription: string;
  badgeClass: string;
} {
  switch (role) {
    case 'Admin':
      return {
        title: 'System Administrator',
        scopeDescription:
          'Full platform governance: user provisioning, RBAC enforcement, alert rule thresholds, live gateway config, and QA diagnostics.',
        badgeClass: 'bg-[#F0EDFF] text-[#5141A8] border-[#DCD6FF]',
      };
    case 'Manager':
      return {
        title: 'Warehouse Operations Manager',
        scopeDescription:
          'Oversees receiving accuracy, operator override audits, model evaluation & weekly model cards, alert thresholds, and WMS commits.',
        badgeClass: 'bg-[#EDF3FD] text-[#285BB5] border-[#C5D9FA]',
      };
    case 'Operator':
    default:
      return {
        title: 'Dock-Door Receiving Operator',
        scopeDescription:
          'Executes live pallet verification, visual AI cargo inspection, physical exception resolution, alert acknowledgment, and WMS commit.',
        badgeClass: 'bg-[#EAF9F1] text-[#0E834B] border-[#BCEAD3]',
      };
  }
}

export const ALL_PERMISSION_LABELS: Array<{
  action: PermissionAction;
  label: string;
}> = [
  { action: 'view_operations', label: 'View Live Dock & Verification Matrix' },
  { action: 'run_ai_inspection', label: 'Run AI Visual Cargo Inspection' },
  { action: 'submit_operator_inspection', label: 'Submit Physical Inspection & Exception Resolution' },
  { action: 'override_ai_decision', label: 'Log Operator Override with Audit Reason' },
  { action: 'manage_asn', label: 'Create / Edit / Delete ASN Manifests' },
  { action: 'commit_wms', label: 'Commit Verified WMS Receipts' },
  { action: 'view_model_performance', label: 'View Model Performance, CIs & Baselines' },
  { action: 'export_model_card', label: 'Export Weekly Model Cards' },
  { action: 'view_monitoring', label: 'View Signal Drift & Override Audit Trail' },
  { action: 'acknowledge_alerts', label: 'Acknowledge Active Event Notifications' },
  { action: 'configure_alert_rules', label: 'Configure Monitoring Alert Triggers' },
  { action: 'edit_system_settings', label: 'Modify Gateway Host & Polling Rules' },
  { action: 'manage_users', label: 'Provision & Remove User Accounts' },
  { action: 'run_qa_diagnostics', label: 'Run Platform QA & Calibration Checks' },
];
