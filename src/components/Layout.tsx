import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Box,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Database,
  FileBarChart2,
  LayoutDashboard,
  LineChart,
  LogOut,
  MapPin,
  Menu,
  Radio,
  RefreshCw,
  ScanSearch,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useReceiving } from '../context/ReceivingContext';
import { getRoleSummary } from '../engine/authUtils';
import { NavSection } from '../types/receiving';
import { SimulatedDataWatermark, SystemStatusBadge } from './ui/CommonPrimitives';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  placement: 'main' | 'bottom';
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
    shortLabel: 'Monitor',
    description: 'Monitor live UHF EPC reads, antenna ports, RSSI levels, and deduplication.',
    icon: Radio,
    placement: 'main',
  },
  {
    id: 'verification',
    label: 'RFID Verification',
    shortLabel: 'Verify',
    description: 'Inspect deterministic ASN verification rules, 3D portal sensors, and WMS sign-off.',
    icon: ShieldCheck,
    placement: 'main',
  },
  {
    id: 'ai-verification',
    label: 'AI Verification',
    shortLabel: 'AI Verify',
    description: 'Analyze cargo condition images with calibrated confidence and evidence.',
    icon: ScanSearch,
    placement: 'main',
  },
  {
    id: 'exceptions',
    label: 'Exceptions & Inspection',
    shortLabel: 'Inspect',
    description: 'Resolve missing tags, stray reads, and physical operator inspections.',
    icon: AlertTriangle,
    placement: 'main',
  },
  {
    id: 'reports',
    label: 'Reports',
    shortLabel: 'Reports',
    description: 'Filter receiving audits, verification summaries, and exportable compliance reports.',
    icon: FileBarChart2,
    placement: 'main',
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    description: 'Configure Live API gateway, UHF reader thresholds, monitoring alerts, and console settings.',
    icon: Settings,
    placement: 'bottom',
  },
];

const FLAT_NAV_META: Array<{ id: NavSection; label: string; description: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Dashboard', description: 'Monitor inbound shipments, RFID tag detections, and dock-door status in real time.', icon: LayoutDashboard },
  { id: 'asn', label: 'ASN Management', description: 'Manage Advance Ship Notices, expected carton manifests, and dock assignments.', icon: ClipboardList },
  { id: 'rfid', label: 'Live Monitoring', description: 'Live EPC tag stream, antenna distribution, RSSI telemetry, and deduplication.', icon: Radio },
  { id: 'verification', label: 'RFID Verification', description: 'Deterministic rule-based comparison of expected cartons against RFID & IR telemetry.', icon: ShieldCheck },
  { id: 'sensors', label: '3D Sensor Monitoring', description: 'Interactive 3D portal schematic, IR break-beam direction gate, and stack light state.', icon: Activity },
  { id: 'wms', label: 'WMS Integration', description: 'Finalize verified inbound receipts and review committed WMS audit records.', icon: Database },
  { id: 'ai-verification', label: 'AI Verification', description: 'Analyze pallet photographs for wrap integrity, label damage, and visible exceptions.', icon: ScanSearch },
  { id: 'exceptions', label: 'Exceptions & Inspection', description: 'Review active receiving discrepancies, severity priorities, and operator resolution.', icon: AlertTriangle },
  { id: 'inspection', label: 'Operator Inspection', description: 'Record physical carton checks, handheld rescans, and corrective inspection outcomes.', icon: ClipboardCheck },
  { id: 'reports', label: 'Reports', description: 'Generate filtered receiving reports, antenna metrics, and audit exports.', icon: FileBarChart2 },
  { id: 'model-performance', label: 'Model Performance', description: 'Calibrated confidence distributions, reliability curves, and weekly model cards.', icon: LineChart },
  { id: 'monitoring', label: 'Monitoring & Alerts', description: 'System alerts, antenna RSSI drift detection, and override governance trail.', icon: Bell },
  { id: 'admin', label: 'Admin Console', description: 'Role-based access control, user directory, and system verification checks.', icon: UserCog },
  { id: 'settings', label: 'Settings', description: 'Live API host configuration, deduplication window, and operating mode controls.', icon: Settings },
];

function isSidebarItemActive(itemId: NavSection, activeNav: NavSection): boolean {
  if (itemId === 'verification') {
    return activeNav === 'verification' || activeNav === 'sensors' || activeNav === 'wms';
  }
  if (itemId === 'ai-verification') {
    return activeNav === 'ai-verification' || activeNav === 'model-performance';
  }
  if (itemId === 'exceptions') {
    return activeNav === 'exceptions' || activeNav === 'inspection';
  }
  if (itemId === 'settings') {
    return activeNav === 'settings' || activeNav === 'monitoring' || activeNav === 'admin';
  }
  return activeNav === itemId;
}

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, canAccessNav, canPerform } = useAuth();
  const {
    activeNav,
    setActiveNav,
    asns,
    activeAsnNumber,
    setActiveAsnNumber,
    rfidEvents,
    analyses,
    exceptions,
    alerts,
    acknowledgeAlert,
    systemHealth,
    settings,
    isLoading,
    refreshAll,
    lastNotification,
    clearNotification,
  } = useReceiving();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [alertsPopoverOpen, setAlertsPopoverOpen] = useState(false);

  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const closeDrawerButtonRef = useRef<HTMLButtonElement>(null);
  const alertsContainerRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const openExceptionsCount = exceptions.filter((e) => !e.resolved).length;
  const activeAlerts = alerts.filter((a) => !a.acknowledged);
  const activeAlertsCount = activeAlerts.length;
  const activeNavMeta = FLAT_NAV_META.find((n) => n.id === activeNav) || FLAT_NAV_META[0];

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
      if (canAccessNav(view.id) && view.label.toLowerCase().includes(q)) {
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
              ? 'absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 text-[10px]'
              : 'px-1.5 py-0.5 text-[10.5px]'
          } inline-flex items-center justify-center rounded-full font-mono tabular-nums font-semibold shrink-0 border ${
            isActive && !compact
              ? 'bg-white/20 border-white/30 text-white'
              : 'bg-[#FEF7E6] border-[#FBE2A8] text-[#B57B00]'
          }`}
        >
          {openExceptionsCount}
        </span>
      );
    }
    return null;
  };

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = isSidebarItemActive(item.id, activeNav);
    return (
      <button
        key={item.id}
        type="button"
        aria-current={isActive ? 'page' : undefined}
        onClick={() => handleSelectNav(item.id)}
        className={`w-full min-h-[36px] flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-[13px] transition-colors text-left cursor-pointer ${
          isActive
            ? 'bg-[#FF5A1F] text-white font-semibold shadow-xs'
            : 'text-[#555555] font-medium hover:bg-[#F7F7F9] hover:text-[#252525]'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isActive ? 'text-white' : 'text-[#777777]'
            }`}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {renderBadgeCount(item.id, isActive)}
      </button>
    );
  };

  const renderSidebarNavigation = () => {
    const mainItems = SIDEBAR_NAV_ITEMS.filter(
      (item) => item.placement === 'main' && canAccessNav(item.id)
    );
    const bottomItems = SIDEBAR_NAV_ITEMS.filter(
      (item) => item.placement === 'bottom' && canAccessNav(item.id)
    );

    return (
      <div className="flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-0.5">{mainItems.map(renderNavButton)}</div>
        {bottomItems.length > 0 && (
          <div className="pt-2.5 border-t border-[#EBECEF] space-y-0.5">
            {bottomItems.map(renderNavButton)}
          </div>
        )}
      </div>
    );
  };

  const renderCompactTabletRail = () => {
    const mainItems = SIDEBAR_NAV_ITEMS.filter(
      (item) => item.placement === 'main' && canAccessNav(item.id)
    );
    const bottomItems = SIDEBAR_NAV_ITEMS.filter(
      (item) => item.placement === 'bottom' && canAccessNav(item.id)
    );

    const renderCompactButton = (item: NavItem) => {
      const Icon = item.icon;
      const isActive = isSidebarItemActive(item.id, activeNav);
      return (
        <button
          key={item.id}
          type="button"
          aria-current={isActive ? 'page' : undefined}
          aria-label={item.label}
          title={item.label}
          onClick={() => handleSelectNav(item.id)}
          className={`relative w-full min-h-[42px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-lg transition-colors cursor-pointer ${
            isActive
              ? 'bg-[#FF5A1F] text-white shadow-xs'
              : 'text-[#777777] hover:bg-[#F7F7F9] hover:text-[#252525]'
          }`}
        >
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isActive ? 'text-white' : 'text-[#777777]'
            }`}
          />
          <span className="text-[10px] font-medium leading-tight truncate max-w-full">
            {item.shortLabel}
          </span>
          {renderBadgeCount(item.id, isActive, true)}
        </button>
      );
    };

    return (
      <div className="h-full flex flex-col justify-between gap-2">
        <div className="space-y-1">{mainItems.map(renderCompactButton)}</div>
        {bottomItems.length > 0 && (
          <div className="pt-2 border-t border-[#EBECEF] space-y-1">
            {bottomItems.map(renderCompactButton)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F7F7F9] text-[#252525] overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded-xl focus:bg-[#FF5A1F] focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Desktop Fixed Left Sidebar (>= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white border-r border-[#EBECEF] z-30">
        {/* Brand Logo */}
        <div className="px-4 h-16 flex items-center gap-2.5 border-b border-[#EBECEF]">
          <div className="w-8 h-8 rounded-lg bg-[#FF5A1F] flex items-center justify-center text-white shrink-0 shadow-xs">
            <Box className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-bold tracking-tight text-[#252525] truncate">
              Aperture Studio
            </div>
            <div className="text-[11px] text-[#777777] truncate">
              Dock-Door Receiving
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
        <div className="px-4 py-3 border-t border-[#EBECEF] bg-[#FAFAFB] text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#252525]">{settings.dockDoorId}</span>
            <SystemStatusBadge status={systemHealth.operationalStatus} size="sm" />
          </div>
          <div className="text-[11px] font-mono text-[#777777] truncate">
            {isDemoMode
              ? 'Simulated local session'
              : settings.apiHost.trim() ||
                settings.rfidLatestUrl.trim() ||
                'Host not configured'}
          </div>
        </div>
      </aside>

      {/* Tablet Compact Rail (768px - 1023px) */}
      <aside className="hidden md:flex lg:hidden md:flex-col md:w-20 md:fixed md:inset-y-0 bg-white border-r border-[#EBECEF] z-30">
        <div className="h-16 flex items-center justify-center border-b border-[#EBECEF]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="w-10 h-10 rounded-xl bg-[#FF5A1F] text-white flex items-center justify-center shadow-xs hover:bg-[#E54B12] cursor-pointer transition-colors"
            aria-label="Expand full navigation drawer"
            title="Expand full navigation"
          >
            <Box className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <nav
          className="flex-1 flex flex-col overflow-y-auto px-2 py-3"
          aria-label="Compact Tablet Navigation"
        >
          {renderCompactTabletRail()}
        </nav>
        <div className="p-2 border-t border-[#EBECEF] flex flex-col items-center gap-2">
          {user && (
            <button
              type="button"
              onClick={() => void logout()}
              className="w-10 h-10 rounded-xl border border-[#EBECEF] bg-white text-[#777777] hover:text-[#252525] hover:bg-[#F7F7F9] flex items-center justify-center cursor-pointer"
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
            className="animate-fade-fast fixed inset-0 bg-[#252525]/35"
            onClick={() => {
              setMobileMenuOpen(false);
              menuTriggerRef.current?.focus();
            }}
          />
          <aside className="animate-drawer-in relative w-72 max-w-[88vw] bg-white h-full border-r border-[#EBECEF] flex flex-col z-10">
            <div className="px-4 h-16 border-b border-[#EBECEF] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#FF5A1F] flex items-center justify-center text-white shrink-0">
                  <Box className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#252525] truncate">
                    Aperture Studio
                  </div>
                  <div className="text-[11px] text-[#777777] truncate">
                    Dock-Door Receiving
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
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#777777] hover:bg-[#F7F7F9] hover:text-[#252525] cursor-pointer"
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
            <div className="p-4 border-t border-[#EBECEF] bg-[#FAFAFB] text-xs space-y-3">
              {user && roleMeta && (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#252525] truncate">{user.displayName}</div>
                    <div className="text-[11px] text-[#777777] truncate">@{user.username}</div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${roleMeta.badgeClass}`}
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
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#EBECEF] bg-white text-[#252525] font-semibold cursor-pointer"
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
      <div className="flex-1 md:pl-20 lg:pl-60 flex flex-col min-w-0">
        {/* Clean White Top Bar (Search + Notification Bell + User Profile) */}
        <header className="sticky top-0 z-20 bg-white border-b border-[#EBECEF]">
          <div className="px-4 lg:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                ref={menuTriggerRef}
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden min-h-[40px] min-w-[40px] -ml-1 inline-flex items-center justify-center rounded-xl text-[#252525] hover:bg-[#F7F7F9] border border-transparent hover:border-[#EBECEF] cursor-pointer"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Search Input matching WareSync header */}
              <div ref={searchContainerRef} className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[#A0A0A0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search ASN, EPC, or Dock Door..."
                  aria-label="Search ASNs, EPC tags, or modules"
                  className="w-full h-9 pl-9 pr-4 rounded-full bg-[#F7F7F9] border border-[#EBECEF] text-xs text-[#252525] placeholder:text-[#A0A0A0] focus:outline-none focus:bg-white focus:border-[#5141A8] transition-colors"
                />
                {searchFocused && searchQuery.trim().length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 bg-white border border-[#EBECEF] rounded-xl shadow-lg py-1.5 z-40">
                    {searchResults.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-[#777777]">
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
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#F7F7F9] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#252525] truncate font-mono">
                              {res.title}
                            </div>
                            <div className="text-[11px] text-[#777777] truncate">
                              {res.subtitle}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F0EDFF] text-[#5141A8] shrink-0">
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
              {/* Alert Bell Popover */}
              <div ref={alertsContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAlertsPopoverOpen((prev) => !prev)}
                  className={`h-9 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    activeAlertsCount > 0
                      ? 'bg-[#FFF0E8] border-[#FFD6C4] text-[#FF5A1F]'
                      : 'bg-white border-[#EBECEF] text-[#777777] hover:text-[#252525] hover:bg-[#F7F7F9]'
                  }`}
                  aria-label={`Notifications (${activeAlertsCount} unread)`}
                >
                  <Bell className="w-4 h-4 shrink-0" />
                  {activeAlertsCount > 0 && (
                    <span className="font-mono tabular-nums text-[11px] font-bold">
                      {activeAlertsCount}
                    </span>
                  )}
                </button>

                {alertsPopoverOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white border border-[#EBECEF] rounded-2xl shadow-lg p-3 z-40 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-[#EBECEF] pb-2">
                      <span className="text-xs font-bold text-[#252525]">
                        System Alerts ({activeAlertsCount} active)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectNav('monitoring')}
                        className="text-[11px] font-semibold text-[#5141A8] hover:underline cursor-pointer"
                      >
                        View all
                      </button>
                    </div>
                    {activeAlerts.length === 0 ? (
                      <div className="py-4 text-center text-xs text-[#777777]">
                        No unacknowledged system alerts.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {activeAlerts.slice(0, 5).map((alert) => (
                          <div
                            key={alert.id}
                            className="p-2.5 rounded-xl bg-[#F7F7F9] border border-[#EBECEF] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                  alert.severity === 'Critical'
                                    ? 'bg-[#FDECEC] text-[#C62F35]'
                                    : alert.severity === 'Warning'
                                    ? 'bg-[#FEF7E6] text-[#B57B00]'
                                    : 'bg-[#EDF3FD] text-[#285BB5]'
                                }`}
                              >
                                {alert.severity}
                              </span>
                              {canPerform('acknowledge_alerts') && (
                                <button
                                  type="button"
                                  onClick={() => acknowledgeAlert(alert.id)}
                                  className="text-[11px] font-semibold text-[#5141A8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Acknowledge</span>
                                </button>
                              )}
                            </div>
                            <div className="text-xs font-semibold text-[#252525]">
                              {alert.title}
                            </div>
                            <div className="text-[11px] text-[#777777] line-clamp-2">
                              {alert.message}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {user && roleMeta && (
                <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-[#EBECEF]">
                  <div className="w-8 h-8 rounded-full bg-[#F0EDFF] border border-[#DCD6FF] text-[#5141A8] flex items-center justify-center text-xs font-bold shrink-0">
                    {userInitials}
                  </div>
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-semibold text-[#252525] truncate max-w-[130px]">
                      {user.displayName}
                    </div>
                    <div className="text-[10px] font-semibold text-[#777777]">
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
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold border border-[#EBECEF] bg-white text-[#252525] hover:bg-[#F7F7F9] cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#777777]" aria-hidden="true" />
                  <span className="hidden md:inline">Sign Out</span>
                </button>
              )}
            </div>
          </div>

          {/* Page Title & Dock Context Strip */}
          <div
            role="region"
            aria-label="Dock Context Bar"
            className="px-4 lg:px-6 py-3 border-t border-[#EBECEF] bg-white flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-[#252525] tracking-tight truncate">
                  {activeNavMeta.label}
                </h1>
                <SystemStatusBadge
                  status={systemHealth.operationalStatus}
                  detailLabel={systemHealth.statusLabel}
                  showDetailAlways={false}
                />
              </div>
              <p className="text-xs text-[#777777] truncate mt-0.5">
                {activeNavMeta.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-xl bg-[#F7F7F9] border border-[#EBECEF] text-xs font-semibold text-[#252525]">
                <MapPin className="w-3.5 h-3.5 text-[#FF5A1F] shrink-0" aria-hidden="true" />
                <span>{settings.dockDoorId}</span>
                <span className="text-[#777777] font-normal hidden sm:inline">
                  · {settings.readerId}
                </span>
              </div>

              {asns.length > 0 && (
                <label className="flex items-center gap-2 text-xs text-[#777777] flex-1 sm:flex-initial min-w-0">
                  <span className="whitespace-nowrap font-medium hidden sm:inline">Active ASN</span>
                  <select
                    value={activeAsnNumber}
                    onChange={(e) => setActiveAsnNumber(e.target.value)}
                    aria-label="Active ASN selector"
                    className="h-9 w-full sm:w-auto border border-[#EBECEF] bg-[#F7F7F9] rounded-xl px-2.5 text-xs font-mono font-semibold text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#5141A8]"
                  >
                    {asns.map((asn) => (
                      <option key={asn.id} value={asn.asnNumber}>
                        {asn.asnNumber} ({asn.expectedCartonCount})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {isDemoMode ? (
                <button
                  type="button"
                  onClick={() => setActiveNav('settings')}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold border border-[#FFD6C4] bg-[#FFF0E8] text-[#FF5A1F] hover:bg-[#FFE3D3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Switch Mode</span>
                </button>
              ) : settings.apiHost.trim() ||
                settings.rfidLatestUrl.trim() ||
                settings.rfidHistoryUrl.trim() ? (
                <button
                  type="button"
                  onClick={() => void refreshAll()}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold bg-[#FF5A1F] text-white hover:bg-[#E54B12] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Sync Live API</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveNav('settings')}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold bg-[#FF5A1F] text-white hover:bg-[#E54B12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Set API Host</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {lastNotification && (
          <div className="px-4 lg:px-6 pt-4">
            <div
              className={`surface-solid flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
                lastNotification.type === 'success'
                  ? 'bg-[#EAF9F1] border-[#BCEAD3] text-[#0E834B]'
                  : lastNotification.type === 'warning'
                  ? 'bg-[#FEF7E6] border-[#FBE2A8] text-[#B57B00]'
                  : lastNotification.type === 'error'
                  ? 'bg-[#FDECEC] border-[#F8C4C6] text-[#C62F35]'
                  : 'bg-[#EDF3FD] border-[#C5D9FA] text-[#285BB5]'
              }`}
              role="status"
            >
              <span>{lastNotification.text}</span>
              <button
                type="button"
                onClick={clearNotification}
                className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-[#777777] hover:text-[#252525] cursor-pointer"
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
          className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto relative"
        >
          <SimulatedDataWatermark visible={isDemoMode} />
          {children}
        </main>
      </div>
    </div>
  );
};
