import React from 'react';
import { Layout } from './components/Layout';
import { AsnManagementView } from './components/views/AsnManagementView';
import { ExceptionsInspectionView } from './components/views/ExceptionsInspectionView';
import { LiveRfidView } from './components/views/LiveRfidView';
import { MonitoringView } from './components/views/MonitoringView';
import { OverviewView } from './components/views/OverviewView';
import { ReportsView } from './components/views/ReportsView';
import { SensorMonitoringView } from './components/views/SensorMonitoringView';
import { SettingsView } from './components/views/SettingsView';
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
    case 'sensors':
      return <SensorMonitoringView />;
    case 'exceptions':
      return <ExceptionsInspectionView />;
    case 'reports':
      return <ReportsView />;
    case 'monitoring':
      return <MonitoringView />;
    case 'settings':
      return <SettingsView />;
    default:
      return <OverviewView />;
  }
};

export default function App() {
  return (
    <AppearanceProvider>
      <AuthProvider>
        <ReceivingProvider>
          <Layout>
            <MainRouter />
          </Layout>
        </ReceivingProvider>
      </AuthProvider>
    </AppearanceProvider>
  );
}
