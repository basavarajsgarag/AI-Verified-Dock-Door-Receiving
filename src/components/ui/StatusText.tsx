import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  HelpCircle,
  Link2Off,
  PlusCircle,
  RefreshCw,
  Settings,
} from 'lucide-react';
import {
  ApiConnectionStatus,
  OperatingMode,
  VerificationStatus,
} from '../../types/receiving';

export function formatUtcTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return iso;
  }
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toISOString().slice(11, 23);
  } catch {
    return iso;
  }
}

export const VerificationStatusText: React.FC<{ status: VerificationStatus }> = ({
  status,
}) => {
  if (status === 'Received') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#BCEAD3] bg-[#EAF9F1] text-xs font-semibold text-[#0E834B] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#16B86A]" aria-hidden="true" />
        <span>Received</span>
      </span>
    );
  }
  if (status === 'Not Observed') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#FBE2A8] bg-[#FEF7E6] text-xs font-semibold text-[#855800] whitespace-nowrap">
        <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#F2A900]" aria-hidden="true" />
        <span>Not Observed</span>
      </span>
    );
  }
  if (status === 'Extra') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#C5DAFA] bg-[#EBF3FF] text-xs font-semibold text-[#1D56B8] whitespace-nowrap">
        <PlusCircle className="w-3.5 h-3.5 shrink-0 text-[#1D56B8]" aria-hidden="true" />
        <span>Extra</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#F8C4C6] bg-[#FDECEC] text-xs font-semibold text-[#B92D32] whitespace-nowrap">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#E5484D]" aria-hidden="true" />
      <span>Verify Required</span>
    </span>
  );
};

export const ApiConnectionBanner: React.FC<{
  status: ApiConnectionStatus;
  operatingMode?: OperatingMode;
  onOpenSettings: () => void;
  onRetry: () => void;
  isLoading: boolean;
}> = ({ status, operatingMode = 'live', onOpenSettings, onRetry, isLoading }) => {
  if (operatingMode === 'demo') {
    return (
      <div className="surface-solid border-[#C5DAFA] bg-[#EBF3FF]/65 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#475569]">
        <div className="flex items-start sm:items-center gap-2.5">
          <FlaskConical className="w-4 h-4 text-[#1D56B8] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <div>
            <span className="font-semibold text-[#0F172A]">Demo / Local Mode: </span>
            <span>
              Live hardware polling is paused. Local ASN manifests, inspections, and AI visual verification remain active, or switch back to Live Mode in Settings.
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl border border-[#C5DAFA] bg-white text-[#1D56B8] font-semibold hover:bg-[#EBF3FF] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Mode Settings</span>
        </button>
      </div>
    );
  }

  if (status.state === 'connected') return null;

  const isError = status.state === 'error';

  return (
    <div
      className={`border rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs shadow-[0_1px_3px_rgba(11,57,140,0.05)] ${
        isError
          ? 'bg-[#FDECEC] border-[#F8C4C6] text-[#0F172A]'
          : 'bg-[#FEF7E6] border-[#FBE2A8] text-[#0F172A]'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <Link2Off
          className={`w-4 h-4 mt-0.5 shrink-0 ${
            isError ? 'text-[#E5484D]' : 'text-[#F2A900]'
          }`}
          aria-hidden="true"
        />
        <div>
          <span className={`font-semibold ${isError ? 'text-[#B92D32]' : 'text-[#855800]'}`}>
            {isError ? 'Live API Connection Error: ' : 'Live API Host Required: '}
          </span>
          <span className="text-[#0F172A]">{status.message}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {isError && (
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl bg-white border border-[#F8C4C6] text-[#B92D32] font-semibold hover:bg-white/80 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Retry</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl bg-[#0B398C] text-white font-semibold hover:bg-[#082C6E] cursor-pointer whitespace-nowrap transition-colors"
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Configure API Host</span>
        </button>
      </div>
    </div>
  );
};

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
