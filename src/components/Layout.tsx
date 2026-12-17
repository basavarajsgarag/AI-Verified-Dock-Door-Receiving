import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardList,
  FileBarChart2,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { useAppearance } from '../context/AppearanceContext';
import { useAuth } from '../context/AuthContext';
import { useReceiving } from '../context/ReceivingContext';
import { formatBrandTagline } from '../engine/appearanceSettings';
import { getRoleSummary } from '../engine/authUtils';
import { getNavPath } from '../engine/navRoutes';
import { NavSection } from '../types/receiving';
import { SimulatedDataWatermark, SystemStatusBadge } from './ui/CommonPrimitives';

const ApertureMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <path d="M16 4L5 27H11.5L16 16.5L20.5 27H27L16 4Z" fill="var(--ws-brand-primary, #0B398C)" />
    <path d="M16 4L16 16.5L20.5 27H27L16 4Z" fill="var(--ws-brand-secondary, #2864C7)" />
    <path d="M12.2 20.5H19.8L18.2 24H13.8L12.2 20.5Z" fill="var(--ws-brand-primary, #0B398C)" />
  </svg>
);

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  placement: 'main' | 'analytics' | 'bottom';
}

const SIDEBAR_NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'Dashboard',
    shortLabel: 'Dash',
    description: 'Real-time dock-door receiving status, carton verification, and activity feed.',
    icon: LayoutDashboard,
    placement: 'main',
  },
  {
    id: 'asn',
    label: 'ASN Management',
    shortLabel: 'ASNs',
    description: 'Manage inbound Advance Ship Notices, expected cartons, and dock assignments.',
    icon: ClipboardList,
    placement: 'main',
  },
  {
    id: 'rfid',
    label: 'Live Monitoring',
    shortLabel: 'RFID',
    description: 'Monitor live UHF EPC reads, antenna ports, RSSI levels, and deduplication.',
    icon: Radio,
    placement: 'main',
  },
  {
    id: 'verification',
    label: 'RFID Verification',
    shortLabel: 'Verify',
    description: 'Deterministic rule-based comparison of expected cartons against RFID & IR telemetry.',
    icon: ShieldCheck,
    placement: 'main',
  },
  {
    id: 'exceptions',
    label: 'Exceptions',
    shortLabel: 'Except',
    description: 'Review active receiving discrepancies, severity priorities, and resolution status.',
    icon: AlertTriangle,
    placement: 'main',
  },
  {
    id: 'reports',
    label: 'Reports',
    shortLabel: 'Reports',
    description: 'Filter receiving audits, verification summaries, and exportable compliance reports.',
    icon: FileBarChart2,
    placement: 'analytics',
  },
  {
    id: 'model-performance',
    label: 'Model Performance',
    shortLabel: 'Models',
    description: 'Calibrated confidence distributions, reliability curves, and weekly model cards.',
    icon: LineChart,
    placement: 'analytics',
  },
  {
    id: 'monitoring',
    label: 'Monitoring & Alerts',
    shortLabel: 'Alerts',
    description: 'System alerts, antenna RSSI drift detection, and override governance trail.',
    icon: Bell,
    placement: 'bottom',
  },
  {
    id: 'admin',
    label: 'Admin Console',
    shortLabel: 'Admin',
    description: 'Role-based access control, user directory, and system verification checks.',
    icon: UserCog,
    placement: 'bottom',
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    description: 'Configure Live API gateway, UHF reader thresholds, and operating mode controls.',
    icon: Settings,
    placement: 'bottom',
  },
];

const FLAT_NAV_META: Array<{ id: NavSection; label: string; description: string; icon: React.ComponentType<{ className?: string }> }> =
  SIDEBAR_NAV_ITEMS.map(({ id, label, description, icon }) => ({
    id,
    label,
    description,
    icon,
  }));

function isSidebarItemActive(itemId: NavSection, activeNav: NavSection): boolean {
  return activeNav === itemId;
}

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { appearance } = useAppearance();
  const { user, logout, canAccessNav, canPerform } = useAuth();
  const branding = appearance.branding;
  const companyTitle = branding.companyName.trim() || 'Aperture Studio';
  const brandTagline = formatBrandTagline(branding) || 'Dock-Door Receiving';
  const {
    activeNav,
    setActiveNav,
    asns,
    activeAsn,
    setActiveAsnNumber,
    rfidEvents,
    analyses,
    exceptions,
    alerts,
    acknowledgeAlert,
    systemHealth,
    connectionStatus,
    settings,
    lastNotification,
    clearNotification,
    activityNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    openInspectionForEpc,
  } = useReceiving();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [alertsPopoverOpen, setAlertsPopoverOpen] = useState(false);

  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const closeDrawerButtonRef = useRef<HTMLButtonElement>(null);
  const alertsContainerRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const openExceptions = exceptions.filter((e) => !e.resolved);
  const openExceptionsCount = openExceptions.length;
  const activeAlerts = alerts.filter((a) => !a.acknowledged);
  const activeAlertsCount = activeAlerts.length;
  const asnsNeedingAttention = asns.filter(
    (a) =>
      (a.arrivalStatus === 'Verification Required' || a.arrivalStatus === 'In Receiving') &&
      !(a.asnNumber === activeAsn?.asnNumber && openExceptionsCount > 0)
  );
  const unreadActivity = activityNotifications.filter((n) => !n.read);
  const hasSetupAdvisory =
    connectionStatus.state === 'unconfigured' && settings.operatingMode === 'live';
  const totalBellCount =
    activeAlertsCount +
    openExceptionsCount +
    asnsNeedingAttention.length +
    unreadActivity.length +
    (hasSetupAdvisory ? 1 : 0);
  const hasAnyPopoverContent =
    activeAlertsCount > 0 ||
    openExceptionsCount > 0 ||
    asnsNeedingAttention.length > 0 ||
    hasSetupAdvisory ||
    activityNotifications.length > 0;

  const handleSelectNav = (id: NavSection) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
    setAlertsPopoverOpen(false);
    setSearchFocused(false);
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    closeDrawerButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAlertsPopoverOpen(false);
        setSearchFocused(false);
        return;
      }
      if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (alertsContainerRef.current && !alertsContainerRef.current.contains(e.target as Node)) {
        setAlertsPopoverOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      id: string;
      title: string;
      subtitle: string;
      kind: 'ASN' | 'EPC' | 'View';
      nav: NavSection;
      asnNumber?: string;
    }> = [];

    for (const asn of asns) {
      if (
        asn.asnNumber.toLowerCase().includes(q) ||
        asn.supplier.toLowerCase().includes(q) ||
        asn.dockDoor.toLowerCase().includes(q)
      ) {
        results.push({
          id: `asn-${asn.id}`,
          title: asn.asnNumber,
          subtitle: `${asn.supplier} · ${asn.dockDoor} (${asn.arrivalStatus})`,
          kind: 'ASN',
          nav: 'asn',
          asnNumber: asn.asnNumber,
        });
      }
    }

    const seenEpcs = new Set<string>();
    for (const item of analyses) {
      if (item.epc.toLowerCase().includes(q) && !seenEpcs.has(item.epc)) {
        seenEpcs.add(item.epc);
        results.push({
          id: `epc-a-${item.epc}`,
          title: item.epc,
          subtitle: `${item.status} · ${item.category}`,
          kind: 'EPC',
          nav: 'verification',
        });
      }
    }
    for (const ev of rfidEvents) {
      if (ev.epc.toLowerCase().includes(q) && !seenEpcs.has(ev.epc)) {
        seenEpcs.add(ev.epc);
        results.push({
          id: `epc-r-${ev.epc}`,
          title: ev.epc,
          subtitle: `ANT-${ev.antenna} · ${ev.rssiDbm} dBm`,
          kind: 'EPC',
          nav: 'rfid',
        });
      }
    }

    for (const view of FLAT_NAV_META) {
      if (
        canAccessNav(view.id) &&
        view.label.toLowerCase().includes(q)
      ) {
        results.push({
          id: `view-${view.id}`,
          title: view.label,
          subtitle: 'Navigate to module',
          kind: 'View',
          nav: view.id,
        });
      }
    }

    return results.slice(0, 7);
  }, [searchQuery, asns, analyses, rfidEvents, canAccessNav]);

  const isDemoMode = settings.operatingMode === 'demo';
  const roleMeta = user ? getRoleSummary(user.role) : null;
  const userInitials = user
    ? user.displayName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'OP';

  const renderBadgeCount = (id: NavSection, isActive: boolean, compact = false) => {
    if (id === 'exceptions' && openExceptionsCount > 0) {
      return (
        <span
          className={`${
            compact
              ? 'absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 text-[11px]'
              : 'px-2 py-0.5 text-[12px]'
          } inline-flex items-center justify-center rounded-full font-mono tabular-nums font-semibold shrink-0 border ${
            isActive && !compact
              ? 'bg-white/20 border-white/30 text-white'
              : 'bg-[#FEF7E6] border-[#FBE2A8] text-[#855800]'
          }`}
        >
          {openExceptionsCount}
        </span>
      );
    }
    return null;
  };

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, id: NavSection) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    handleSelectNav(id);
  };

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = isSidebarItemActive(item.id, activeNav);
    return (
      <a
        key={item.id}
        href={getNavPath(item.id)}
        aria-current={isActive ? 'page' : undefined}
        onClick={(e) => handleLinkClick(e, item.id)}
        className={`w-full min-h-[38px] flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-[14px] transition-colors text-left cursor-pointer ${
          isActive
            ? 'bg-[#0B398C] text-white font-semibold shadow-xs'
            : 'text-[#334155] font-medium hover:bg-[#EFF5FC] hover:text-[#0F172A]'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isActive ? 'text-white' : 'text-[#475569]'
            }`}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {renderBadgeCount(item.id, isActive)}
      </a>
    );
  };

  const renderSidebarNavigation = () => {
    const mainItems = SIDEBAR_NAV_ITEMS.filter(
      (item) => item.placement === 'main' && canAccessNav(item.id)
    );
    const analyticsItems = SIDEBAR_NAV_ITEMS.filter(
      (item) => item.placement === 'analytics' && canAccessNav(item.id)
    );
    const bottomItems = SIDEBAR_NAV_ITEMS.filter(
      (item) => item.placement === 'bottom' && canAccessNav(item.id)
    );

    return (
      <div className="flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[12px] font-semibold text-[#64748B]">
              Dock Operations
            </div>
            {mainItems.map(renderNavButton)}
          </div>
          {analyticsItems.length > 0 && (
            <div className="pt-3 border-t border-[#D6E3F3] space-y-1">
              <div className="px-3 pb-1 text-[12px] font-semibold text-[#64748B]">
                Quality &amp; AI
              </div>
              {analyticsItems.map(renderNavButton)}
            </div>
          )}
        </div>
        {bottomItems.length > 0 && (
          <div className="pt-3 border-t border-[#D6E3F3] space-y-1">
            <div className="px-3 pb-1 text-[12px] font-semibold text-[#64748B]">
              System &amp; Settings
            </div>
            {bottomItems.map(renderNavButton)}
          </div>
        )}
      </div>
    );
  };

  const renderCompactTabletRail = () => {
    const mainItems = SIDEBAR_NAV_ITEMS.filter(
      (item) =>
        (item.placement === 'main' || item.placement === 'analytics') &&
        canAccessNav(item.id)
    );
    const bottomItems = SIDEBAR_NAV_ITEMS.filter(
      (item) => item.placement === 'bottom' && canAccessNav(item.id)
    );

    const renderCompactButton = (item: NavItem) => {
      const Icon = item.icon;
      const isActive = isSidebarItemActive(item.id, activeNav);
      return (
        <a
          key={item.id}
          href={getNavPath(item.id)}
          aria-current={isActive ? 'page' : undefined}
          aria-label={item.label}
          title={item.label}
          onClick={(e) => handleLinkClick(e, item.id)}
          className={`relative w-full min-h-[38px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-lg transition-colors cursor-pointer ${
            isActive
              ? 'bg-[#0B398C] text-white shadow-xs'
              : 'text-[#475569] hover:bg-[#EFF5FC] hover:text-[#0F172A]'
          }`}
        >
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isActive ? 'text-white' : 'text-[#475569]'
            }`}
          />
          <span className="text-[11px] font-medium leading-tight truncate max-w-full">
            {item.shortLabel}
          </span>
          {renderBadgeCount(item.id, isActive, true)}
        </a>
      );
    };

    return (
      <div className="h-full flex flex-col justify-between gap-3">
        <div className="space-y-1.5">{mainItems.map(renderCompactButton)}</div>
        {bottomItems.length > 0 && (
          <div className="pt-2.5 border-t border-[#D6E3F3] space-y-1.5">
            {bottomItems.map(renderCompactButton)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#EFF5FC] text-[#0F172A] overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded-xl focus:bg-[#0B398C] focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Desktop Fixed Left Sidebar (>= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#D6E3F3] z-30">
        {/* Brand Logo */}
        <div className="px-4 h-16 flex items-center gap-2.5 border-b border-[#D6E3F3]">
          <div className="w-8 h-8 rounded-lg bg-[#EBF3FF] border border-[#C5DAFA] flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
            {branding.companyLogoDataUrl ? (
              <img
                src={branding.companyLogoDataUrl}
                alt={`${companyTitle} logo`}
                className="w-6 h-6 object-contain"
              />
            ) : (
              <ApertureMark className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[16px] font-bold tracking-tight text-[#0B398C] truncate">
              {companyTitle}
            </div>
            <div className="text-[12px] text-[#475569] truncate">
              {brandTagline}
            </div>
          </div>
        </div>

        <nav
          className="flex-1 flex flex-col overflow-y-auto px-3 py-3"
          aria-label="Primary Navigation"
        >
          {renderSidebarNavigation()}
        </nav>

        {/* Bottom Dock Status Card */}
        <div className="px-4 py-3 border-t border-[#D6E3F3] bg-[#F5F9FF] text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#0F172A]">{settings.dockDoorId}</span>
            <SystemStatusBadge status={systemHealth.operationalStatus} size="sm" />
          </div>
          <div className="text-[13px] font-mono text-[#475569] truncate">
            {isDemoMode
              ? 'Simulated local session'
              : settings.apiHost.trim() ||
                settings.rfidLatestUrl.trim() ||
                'Host not configured'}
          </div>
        </div>
      </aside>

      {/* Tablet Compact Rail (768px - 1023px) */}
      <aside className="hidden md:flex lg:hidden md:flex-col md:w-20 md:fixed md:inset-y-0 bg-white border-r border-[#D6E3F3] z-30">
        <div className="h-16 flex items-center justify-center border-b border-[#D6E3F3]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="w-10 h-10 rounded-xl bg-[#EBF3FF] border border-[#C5DAFA] flex items-center justify-center shadow-xs hover:bg-[#DCEBFF] cursor-pointer transition-colors overflow-hidden"
            aria-label="Expand full navigation drawer"
            title={`${companyTitle} — Expand full navigation`}
          >
            {branding.companyLogoDataUrl ? (
              <img
                src={branding.companyLogoDataUrl}
                alt={`${companyTitle} logo`}
                className="w-6 h-6 object-contain"
              />
            ) : (
              <ApertureMark className="w-5 h-5" />
            )}
          </button>
        </div>
        <nav
          className="flex-1 flex flex-col overflow-y-auto px-2 py-3"
          aria-label="Compact Tablet Navigation"
        >
          {renderCompactTabletRail()}
        </nav>
        <div className="p-2 border-t border-[#D6E3F3] flex flex-col items-center gap-2">
          {user && (
            <button
              type="button"
              onClick={() => void logout()}
              className="w-10 h-10 rounded-xl border border-[#D6E3F3] bg-white text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC] flex items-center justify-center cursor-pointer"
              aria-label={`Sign out ${user.displayName}`}
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </aside>

      {/* Phone & Expanded Tablet Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation Drawer">
          <div
            className="animate-fade-fast fixed inset-0 bg-[#0F172A]/35"
            onClick={() => {
              setMobileMenuOpen(false);
              menuTriggerRef.current?.focus();
            }}
          />
          <aside className="animate-drawer-in relative w-72 max-w-[88vw] bg-white h-full border-r border-[#D6E3F3] flex flex-col z-10">
            <div className="px-4 h-16 border-b border-[#D6E3F3] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#EBF3FF] border border-[#C5DAFA] flex items-center justify-center shrink-0 overflow-hidden">
                  {branding.companyLogoDataUrl ? (
                    <img
                      src={branding.companyLogoDataUrl}
                      alt={`${companyTitle} logo`}
                      className="w-6 h-6 object-contain"
                    />
                  ) : (
                    <ApertureMark className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-base font-bold text-[#0B398C] truncate">
                    {companyTitle}
                  </div>
                  <div className="text-[12px] text-[#475569] truncate">
                    {brandTagline}
                  </div>
                </div>
              </div>
              <button
                ref={closeDrawerButtonRef}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  menuTriggerRef.current?.focus();
                }}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#EFF5FC] hover:text-[#0F172A] cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav
              className="flex-1 flex flex-col overflow-y-auto px-3 py-3"
              aria-label="Drawer Navigation"
            >
              {renderSidebarNavigation()}
            </nav>
            <div className="p-4 border-t border-[#D6E3F3] bg-[#F5F9FF] text-xs space-y-3">
              {user && roleMeta && (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] truncate">{user.displayName}</div>
                    <div className="text-[13px] text-[#475569] truncate">@{user.username}</div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[12px] font-bold uppercase ${roleMeta.badgeClass}`}
                  >
                    <UserCheck className="w-3 h-3" aria-hidden="true" />
                    <span>{user.role}</span>
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <SystemStatusBadge status={systemHealth.operationalStatus} size="sm" />
                {user && (
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#D6E3F3] bg-white text-[#0F172A] font-semibold cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 md:pl-20 lg:pl-64 flex flex-col min-w-0">
        {/* Clean White Top Bar (Search + Notification Bell + User Profile) */}
        <header className="sticky top-0 z-20 bg-white border-b border-[#D6E3F3]">
          <div className="px-3 sm:px-4 lg:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <button
                ref={menuTriggerRef}
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden min-h-[40px] min-w-[40px] -ml-1 inline-flex items-center justify-center rounded-xl text-[#0F172A] hover:bg-[#EFF5FC] border border-transparent hover:border-[#D6E3F3] cursor-pointer shrink-0"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Search Input matching Aperture Studio header */}
              <div ref={searchContainerRef} className="relative flex-1 min-w-0 max-w-md">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search ASN, EPC, or Dock Door..."
                  aria-label="Search ASNs, EPC tags, or modules"
                  className="w-full h-10 pl-9 pr-3 sm:pr-11 rounded-full bg-[#EFF5FC] border border-[#D6E3F3] text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#1D56B8] transition-colors"
                />
                {!searchQuery && (
                  <kbd
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 text-[12px] font-mono text-[#64748B] bg-white border border-[#D6E3F3] rounded-md absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  >
                    /
                  </kbd>
                )}
                {searchFocused && searchQuery.trim().length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 bg-white border border-[#D6E3F3] rounded-xl shadow-lg py-1.5 z-40">
                    {searchResults.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-[#475569]">
                        No matching ASNs or EPC tags found.
                      </div>
                    ) : (
                      searchResults.map((res) => (
                        <button
                          key={res.id}
                          type="button"
                          onClick={() => {
                            if (res.asnNumber) setActiveAsnNumber(res.asnNumber);
                            handleSelectNav(res.nav);
                            setSearchQuery('');
                          }}
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#EFF5FC] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#0F172A] truncate font-mono">
                              {res.title}
                            </div>
                            <div className="text-[13px] text-[#475569] truncate">
                              {res.subtitle}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[12px] font-semibold bg-[#EBF3FF] text-[#1D56B8] shrink-0">
                            {res.kind}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Controls: System Status + Notification Bell + User Profile */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="hidden sm:block">
                <SystemStatusBadge status={systemHealth.operationalStatus} size="sm" />
              </div>
              {/* Notification Bell Popover */}
              <div ref={alertsContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAlertsPopoverOpen((prev) => !prev)}
                  aria-expanded={alertsPopoverOpen}
                  aria-haspopup="dialog"
                  className={`h-9 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    totalBellCount > 0
                      ? 'bg-[#DCEBFF] border-[#B9D3F7] text-[#0B398C] hover:bg-[#CBE0FC]'
                      : 'bg-white border-[#D6E3F3] text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC]'
                  }`}
                  aria-label={`Notifications (${totalBellCount} active)`}
                >
                  <Bell className="w-4 h-4 shrink-0" />
                  {totalBellCount > 0 && (
                    <span className="font-mono tabular-nums text-[12px] font-bold">
                      {totalBellCount > 99 ? '99+' : totalBellCount}
                    </span>
                  )}
                </button>

                {alertsPopoverOpen && (
                  <div
                    role="dialog"
                    aria-label="Notifications and Alerts"
                    className="fixed inset-x-3 top-[68px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-white border border-[#D6E3F3] rounded-2xl shadow-lg z-40 overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-[#D6E3F3] bg-[#F8FBFF] flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F172A]">
                        Notifications ({totalBellCount})
                      </span>
                      <div className="flex items-center gap-3">
                        {unreadActivity.length > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotificationsRead}
                            className="text-[12px] font-semibold text-[#475569] hover:text-[#0B398C] cursor-pointer"
                          >
                            Mark all read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSelectNav('monitoring')}
                          className="text-[12px] font-semibold text-[#1D56B8] hover:underline cursor-pointer"
                        >
                          Monitoring →
                        </button>
                      </div>
                    </div>

                    {!hasAnyPopoverContent ? (
                      <div className="py-8 px-4 text-center text-xs text-[#475569] space-y-1">
                        <CheckCircle2 className="w-5 h-5 text-[#16B86A] mx-auto" aria-hidden="true" />
                        <div className="font-semibold text-[#0F172A]">All caught up</div>
                        <p>No active system alerts, receiving holds, or recent notifications.</p>
                      </div>
                    ) : (
                      <div className="max-h-[70vh] overflow-y-auto divide-y divide-[#D6E3F3]">
                        {/* 1. Unacknowledged Threshold Alerts */}
                        {activeAlerts.map((alert) => (
                          <div key={alert.id} className="p-3.5 space-y-1.5 bg-[#FEF7E6]/35">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-[11px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                  alert.severity === 'Critical'
                                    ? 'bg-[#FDECEC] text-[#B92D32]'
                                    : alert.severity === 'Warning'
                                    ? 'bg-[#FEF7E6] text-[#855800]'
                                    : 'bg-[#EBF3FF] text-[#1D56B8]'
                                }`}
                              >
                                Alert · {alert.severity}
                              </span>
                              {canPerform('acknowledge_alerts') && (
                                <button
                                  type="button"
                                  onClick={() => acknowledgeAlert(alert.id)}
                                  className="text-[12px] font-semibold text-[#1D56B8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Acknowledge</span>
                                </button>
                              )}
                            </div>
                            <div className="text-xs font-semibold text-[#0F172A]">
                              {alert.title}
                            </div>
                            <div className="text-[12px] text-[#475569] line-clamp-2">
                              {alert.message}
                            </div>
                          </div>
                        ))}

                        {/* 2. Unresolved Receiving Exceptions */}
                        {openExceptions.slice(0, 6).map((exc) => (
                          <div
                            key={exc.id}
                            className="p-3.5 space-y-1 hover:bg-[#EFF5FC]/60 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-[11px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                  exc.severity === 'High'
                                    ? 'bg-[#FDECEC] text-[#B92D32]'
                                    : exc.severity === 'Medium'
                                    ? 'bg-[#FEF7E6] text-[#855800]'
                                    : 'bg-[#EBF3FF] text-[#1D56B8]'
                                }`}
                              >
                                Exception · {exc.severity}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  openInspectionForEpc(exc.epc);
                                  setAlertsPopoverOpen(false);
                                }}
                                className="text-[12px] font-semibold text-[#1D56B8] hover:underline cursor-pointer"
                              >
                                Inspect →
                              </button>
                            </div>
                            <div className="text-xs font-semibold text-[#0F172A] font-mono truncate">
                              {exc.asnNumber} · {exc.epc}
                            </div>
                            <div className="text-[12px] text-[#475569] line-clamp-2">
                              {exc.type} — {exc.summary}
                            </div>
                          </div>
                        ))}

                        {/* 3. ASNs Awaiting Verification / In Receiving */}
                        {asnsNeedingAttention.slice(0, 4).map((asn) => (
                          <div
                            key={asn.id}
                            className="p-3.5 space-y-1 hover:bg-[#EFF5FC]/60 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-[11px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                  asn.arrivalStatus === 'Verification Required'
                                    ? 'bg-[#FEF7E6] text-[#855800]'
                                    : 'bg-[#EBF3FF] text-[#1D56B8]'
                                }`}
                              >
                                {asn.arrivalStatus}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveAsnNumber(asn.asnNumber);
                                  handleSelectNav('verification');
                                }}
                                className="text-[12px] font-semibold text-[#1D56B8] hover:underline cursor-pointer"
                              >
                                Verify →
                              </button>
                            </div>
                            <div className="text-xs font-semibold text-[#0F172A] font-mono">
                              {asn.asnNumber} · {asn.supplier}
                            </div>
                            <div className="text-[12px] text-[#475569]">
                              {asn.dockDoor} · {asn.expectedCartonCount} expected carton(s)
                            </div>
                          </div>
                        ))}

                        {/* 4. Gateway Configuration Advisory */}
                        {hasSetupAdvisory && (
                          <div className="p-3.5 space-y-1 hover:bg-[#EFF5FC]/60 transition-colors">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#EBF3FF] text-[#1D56B8]">
                                Gateway Setup
                              </span>
                              <button
                                type="button"
                                onClick={() => handleSelectNav('settings')}
                                className="text-[12px] font-semibold text-[#1D56B8] hover:underline cursor-pointer"
                              >
                                Settings →
                              </button>
                            </div>
                            <div className="text-xs font-semibold text-[#0F172A]">
                              Live API host not configured
                            </div>
                            <div className="text-[12px] text-[#475569]">
                              {connectionStatus.message}
                            </div>
                          </div>
                        )}

                        {/* 5. Recent Activity & Sync Updates */}
                        {activityNotifications.slice(0, 8).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              markNotificationRead(item.id);
                              if (item.nav && canAccessNav(item.nav)) {
                                handleSelectNav(item.nav);
                              }
                            }}
                            className={`w-full text-left p-3.5 space-y-1 hover:bg-[#EFF5FC] transition-colors cursor-pointer ${
                              item.read ? 'opacity-75' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="inline-flex items-center gap-1.5">
                                {!item.read && (
                                  <span
                                    className="w-2 h-2 rounded-full bg-[#1D56B8] shrink-0"
                                    aria-label="Unread"
                                  />
                                )}
                                <span className="text-xs font-semibold text-[#0F172A]">
                                  {item.title}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono tabular-nums text-[#64748B] shrink-0">
                                {new Date(item.timestamp).toISOString().slice(11, 19)} UTC
                              </span>
                            </div>
                            <div className="text-[12px] text-[#475569] line-clamp-2">
                              {item.message}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {(openExceptionsCount > 0 || asnsNeedingAttention.length > 4) && (
                      <div className="px-4 py-2.5 border-t border-[#D6E3F3] bg-[#F8FBFF] flex items-center justify-between gap-2 text-[12px]">
                        {openExceptionsCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleSelectNav('exceptions')}
                            className="font-semibold text-[#1D56B8] hover:underline cursor-pointer"
                          >
                            View all exceptions ({openExceptionsCount}) →
                          </button>
                        ) : (
                          <span />
                        )}
                        {asnsNeedingAttention.length > 4 && (
                          <button
                            type="button"
                            onClick={() => handleSelectNav('asn')}
                            className="font-semibold text-[#475569] hover:text-[#0B398C] cursor-pointer"
                          >
                            All ASNs →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {user && roleMeta && (
                <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-[#D6E3F3]">
                  <div className="w-8 h-8 rounded-full bg-[#EBF3FF] border border-[#C5DAFA] text-[#1D56B8] flex items-center justify-center text-xs font-bold shrink-0">
                    {userInitials}
                  </div>
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-semibold text-[#0F172A] truncate max-w-[140px]">
                      {user.displayName}
                    </div>
                    <div className="text-[12px] font-semibold text-[#475569]">
                      {user.role}
                    </div>
                  </div>
                </div>
              )}

              {user && (
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label={`Sign out ${user.displayName}`}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold border border-[#D6E3F3] bg-white text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
                  <span className="hidden md:inline">Sign Out</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {lastNotification && (
          <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-5 lg:px-6 pt-3 sm:pt-4">
            <div
              className={`surface-solid flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
                lastNotification.type === 'success'
                  ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                  : lastNotification.type === 'warning'
                  ? 'bg-[#FEF7E6] border-[#FBE2A8] text-[#855800]'
                  : lastNotification.type === 'error'
                  ? 'bg-[#FDECEC] border-[#F8C4C6] text-[#B92D32]'
                  : 'bg-[#EBF3FF] border-[#C5DAFA] text-[#1D56B8]'
              }`}
              role="status"
            >
              <span>{lastNotification.text}</span>
              <button
                type="button"
                onClick={clearNotification}
                className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-3 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto relative"
        >
          <SimulatedDataWatermark visible={isDemoMode} />
          {children}
        </main>
      </div>
    </div>
  );
};
