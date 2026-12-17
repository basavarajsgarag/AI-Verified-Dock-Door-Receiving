import { NavSection } from '../types/receiving';

export interface NavRouteConfig {
  id: NavSection;
  path: string;
  label: string;
  shortLabel: string;
}

export const NAV_ROUTE_CONFIGS: NavRouteConfig[] = [
  { id: 'overview', path: '/dashboard', label: 'Dashboard', shortLabel: 'Dash' },
  { id: 'asn', path: '/asn', label: 'ASN Management', shortLabel: 'ASNs' },
  { id: 'rfid', path: '/live-monitoring', label: 'Live Monitoring', shortLabel: 'RFID' },
  { id: 'verification', path: '/rfid-verification', label: 'RFID Verification', shortLabel: 'Verify' },
  { id: 'exceptions', path: '/exceptions', label: 'Exceptions', shortLabel: 'Except' },
  { id: 'reports', path: '/reports', label: 'Reports', shortLabel: 'Reports' },
  { id: 'model-performance', path: '/model-performance', label: 'Model Performance', shortLabel: 'Models' },
  { id: 'monitoring', path: '/monitoring', label: 'Monitoring & Alerts', shortLabel: 'Alerts' },
  { id: 'admin', path: '/admin', label: 'Admin Console', shortLabel: 'Admin' },
  { id: 'settings', path: '/settings', label: 'Settings', shortLabel: 'Settings' },
];

const PATH_TO_NAV = new Map<string, NavSection>(
  NAV_ROUTE_CONFIGS.map((cfg) => [cfg.path, cfg.id])
);
PATH_TO_NAV.set('/', 'overview');
PATH_TO_NAV.set('/overview', 'overview');

const NAV_TO_CONFIG = new Map<NavSection, NavRouteConfig>(
  NAV_ROUTE_CONFIGS.map((cfg) => [cfg.id, cfg])
);

export function getNavPath(nav: NavSection): string {
  return NAV_TO_CONFIG.get(nav)?.path || '/dashboard';
}

export function getNavLabel(nav: NavSection): string {
  return NAV_TO_CONFIG.get(nav)?.label || 'Dashboard';
}

export function resolveNavFromPath(pathname: string): NavSection {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_NAV.get(normalized.toLowerCase()) || 'overview';
}
