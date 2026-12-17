import React from 'react';
import { Layout } from './components/Layout';
import { LoginView } from './components/LoginView';
import { AdminConsoleView } from './components/views/AdminConsoleView';
import { AsnManagementView } from './components/views/AsnManagementView';
import { ExceptionsInspectionView } from './components/views/ExceptionsInspectionView';
import { LiveRfidView } from './components/views/LiveRfidView';
import { ModelPerformanceView } from './components/views/ModelPerformanceView';
import { MonitoringView } from './components/views/MonitoringView';
import { OverviewView } from './components/views/OverviewView';
import { ReportsView } from './components/views/ReportsView';
import { SettingsView } from './components/views/SettingsView';
import { VerificationView } from './components/views/VerificationView';
import { AppearanceProvider } from './context/AppearanceContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ReceivingProvider, useReceiving } from './context/ReceivingContext';

const MainRouter: React.FC = () => {
  const { canAccessNav } = useAuth();
  const { activeNav } = useReceiving();

  const resolvedNav = canAccessNav(activeNav) ? activeNav : 'overview';

  switch (resolvedNav) {
    case 'overview':
      return <OverviewView />;
    case 'asn':
      return <AsnManagementView />;
    case 'rfid':
      return <LiveRfidView />;
    case 'verification':
      return <VerificationView />;
    case 'exceptions':
      return <ExceptionsInspectionView />;
    case 'reports':
      return <ReportsView />;
    case 'model-performance':
      return <ModelPerformanceView />;
    case 'monitoring':
      return <MonitoringView />;
    case 'admin':
      return <AdminConsoleView />;
    case 'settings':
      return <SettingsView />;
    default:
      return <OverviewView />;
  }
};

const AuthenticatedGate: React.FC = () => {
  const { isAuthenticated, isAuthChecking } = useAuth();

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-[#EFF5FC] flex items-center justify-center p-4">
        <div className="bg-white border border-[#D6E3F3] rounded-2xl px-6 py-4 text-xs text-[#475569] shadow-[0_1px_3px_rgba(11,57,140,0.05)]">
          Checking Aperture Venture workspace session...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginView />;
  }

  return (
    <ReceivingProvider>
      <Layout>
        <MainRouter />
      </Layout>
    </ReceivingProvider>
  );
};

export default function App() {
  return (
    <AppearanceProvider>
      <AuthProvider>
        <AuthenticatedGate />
      </AuthProvider>
    </AppearanceProvider>
  );
}
