import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Box,
  BrainCircuit,
  ClipboardCheck,
  Database,
  FileText,
  LayoutDashboard,
  Menu,
  Radio,
  RotateCcw,
  Settings,
  X,
} from 'lucide-react';
import { useReceiving } from '../context/ReceivingContext';
import { NavSection } from '../types/receiving';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'asn', label: 'ASN Management', icon: FileText },
  { id: 'rfid', label: 'Live RFID Monitoring', icon: Radio },
  { id: 'sensors', label: 'Sensor Monitoring', icon: Activity },
  { id: 'verification', label: 'AI Verification', icon: BrainCircuit },
  { id: 'exceptions', label: 'Receiving Exceptions', icon: AlertTriangle },
  { id: 'inspection', label: 'Operator Inspection', icon: ClipboardCheck },
  { id: 'wms', label: 'WMS Sandbox', icon: Database },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeNav,
    setActiveNav,
    asns,
    activeAsnNumber,
    setActiveAsnNumber,
    exceptions,
    resetDemoData,
    lastNotification,
    clearNotification,
  } = useReceiving();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const openExceptionsCount = exceptions.filter((e) => !e.resolved).length;
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeNav);

  const handleSelectNav = (id: NavSection) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    resetDemoData();
    setConfirmReset(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7FB] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="px-5 py-5 flex items-center gap-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-xs">
            <Box className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-slate-900 truncate">
              Aperture Studio
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Dock-Door Receiving
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors text-left cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 text-blue-600 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'exceptions' && openExceptionsCount > 0 && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-amber-700 shrink-0">
                    {openExceptionsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 text-xs text-slate-500 space-y-1">
          <div className="font-semibold text-slate-700">Simulated Demo Mode</div>
          <div className="leading-relaxed text-[11px]">
            Local telemetry & sandbox WMS active. Ready for live adapter integration.
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-full bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="px-4 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                  <Box className="w-4 h-4" />
                </div>
                <div className="text-sm font-bold text-slate-900">
                  Aperture Studio
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-left ${
                      isActive
                        ? 'bg-blue-50 text-blue-600 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'exceptions' && openExceptionsCount > 0 && (
                      <span className="text-xs font-mono tabular-nums font-semibold text-amber-700">
                        {openExceptionsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean Top Header Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                Dock Door 04
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {activeNavMeta?.label || 'Overview'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label className="hidden sm:flex items-center gap-2 text-xs text-slate-600">
              <span className="whitespace-nowrap">Active ASN</span>
              <select
                value={activeAsnNumber}
                onChange={(e) => setActiveAsnNumber(e.target.value)}
                className="border border-slate-200 bg-slate-50 rounded-lg px-2.5 py-1.5 text-xs font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {asns.map((asn) => (
                  <option key={asn.id} value={asn.asnNumber}>
                    {asn.asnNumber} · {asn.expectedCartonCount} ctns
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleReset}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                confirmReset
                  ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{confirmReset ? 'Confirm Reset' : 'Reset Demo Data'}</span>
            </button>
          </div>
        </header>

        {/* Action Feedback Banner */}
        {lastNotification && (
          <div className="px-4 sm:px-6 pt-4">
            <div
              className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs font-medium ${
                lastNotification.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : lastNotification.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : lastNotification.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
              role="status"
            >
              <span>{lastNotification.text}</span>
              <button
                type="button"
                onClick={clearNotification}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
