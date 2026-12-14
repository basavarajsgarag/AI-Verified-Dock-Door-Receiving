import React from 'react';
import { AlertTriangle, ClipboardCheck } from 'lucide-react';
import { useReceiving } from '../../context/ReceivingContext';
import { ApiConnectionBanner } from '../ui/StatusText';
import { ExceptionsView } from './ExceptionsView';
import { OperatorInspectionView } from './OperatorInspectionView';

export const ExceptionsInspectionView: React.FC = () => {
  const {
    exceptions,
    inspections,
    exceptionsSubTab,
    setExceptionsSubTab,
    settings,
    connectionStatus,
    isLoading,
    refreshAll,
    setActiveNav,
  } = useReceiving();

  const openExceptionsCount = exceptions.filter((e) => !e.resolved).length;

  return (
    <div className="space-y-5">
      <ApiConnectionBanner
        status={connectionStatus}
        operatingMode={settings.operatingMode}
        onOpenSettings={() => setActiveNav('settings')}
        onRetry={() => void refreshAll()}
        isLoading={isLoading}
      />

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">
            Exceptions &amp; Inspection
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Review missing, unexpected, weak, or stray RFID discrepancies and record physical operator audits.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EFF5FC] border border-[#D6E3F3] rounded-full self-start md:self-auto">
          <button
            type="button"
            onClick={() => setExceptionsSubTab('exceptions')}
            className={`min-h-[38px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              exceptionsSubTab === 'exceptions'
                ? 'bg-[#0B398C] text-white shadow-2xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="tabular-nums">
              Discrepancy Queue ({openExceptionsCount} open / {exceptions.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setExceptionsSubTab('inspection')}
            className={`min-h-[38px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              exceptionsSubTab === 'inspection'
                ? 'bg-[#0B398C] text-white shadow-2xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="tabular-nums">Operator Inspection ({inspections.length})</span>
          </button>
        </div>
      </div>

      {exceptionsSubTab === 'exceptions' ? (
        <ExceptionsView embedded />
      ) : (
        <OperatorInspectionView embedded />
      )}
    </div>
  );
};
