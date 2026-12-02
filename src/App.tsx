import React from 'react';
import { Layout } from './components/Layout';
import { AiVerificationView } from './components/views/AiVerificationView';
import { AsnManagementView } from './components/views/AsnManagementView';
import { ExceptionsView } from './components/views/ExceptionsView';
import { LiveRfidView } from './components/views/LiveRfidView';
import { OperatorInspectionView } from './components/views/OperatorInspectionView';
import { OverviewView } from './components/views/OverviewView';
import { ReportsView } from './components/views/ReportsView';
import { SensorMonitoringView } from './components/views/SensorMonitoringView';
import { SettingsView } from './components/views/SettingsView';
import { WmsIntegrationView } from './components/views/WmsIntegrationView';
import { ReceivingProvider, useReceiving } from './context/ReceivingContext';

const MainRouter: React.FC = () => {
  const { activeNav } = useReceiving();

  switch (activeNav) {
    case 'overview':
      return <OverviewView />;
    case 'asn':
      return <AsnManagementView />;
    case 'rfid':
      return <LiveRfidView />;
    case 'sensors':
      return <SensorMonitoringView />;
    case 'verification':
      return <AiVerificationView />;
    case 'exceptions':
      return <ExceptionsView />;
    case 'inspection':
      return <OperatorInspectionView />;
    case 'wms':
      return <WmsIntegrationView />;
    case 'reports':
      return <ReportsView />;
    case 'settings':
      return <SettingsView />;
    default:
      return <OverviewView />;
  }
};

export default function App() {
  return (
    <ReceivingProvider>
      <Layout>
        <MainRouter />
      </Layout>
    </ReceivingProvider>
  );
}
