import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Link2Off,
  PlusCircle,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { ApiConnectionStatus, VerificationStatus } from '../../types/receiving';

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
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Received</span>
      </span>
    );
  }
  if (status === 'Not Observed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Not Observed</span>
      </span>
    );
  }
  if (status === 'Extra') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 whitespace-nowrap">
        <PlusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Extra</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Verify Required</span>
    </span>
  );
};

export const ApiConnectionBanner: React.FC<{
  status: ApiConnectionStatus;
  onOpenSettings: () => void;
  onRetry: () => void;
  isLoading: boolean;
}> = ({ status, onOpenSettings, onRetry, isLoading }) => {
  if (status.state === 'connected') return null;

  const isError = status.state === 'error';

  return (
    <div
      className={`border rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs ${
        isError
          ? 'bg-red-50 border-red-200 text-red-950'
          : 'bg-amber-50 border-amber-200 text-amber-950'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <Link2Off
          className={`w-4 h-4 mt-0.5 shrink-0 ${
            isError ? 'text-red-700' : 'text-amber-700'
          }`}
          aria-hidden="true"
        />
        <div>
          <span className="font-semibold">
            {isError ? 'Live API Connection Error: ' : 'Live API Host Required: '}
          </span>
          <span>{status.message}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isError && (
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-900 font-semibold hover:bg-red-100/60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Retry</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer whitespace-nowrap"
        >
          <Settings className="w-3.5 h-3.5" />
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
