import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
  PlusCircle,
} from 'lucide-react';
import { VerificationStatus } from '../../types/receiving';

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

export const SimulatedNoticeBanner: React.FC<{
  title: string;
  description: string;
  tone?: 'info' | 'warning';
}> = ({ title, description, tone = 'info' }) => {
  const styles =
    tone === 'warning'
      ? 'bg-amber-50 border-amber-200 text-amber-950'
      : 'bg-blue-50/70 border-blue-200 text-slate-800';
  const iconColor = tone === 'warning' ? 'text-amber-700' : 'text-blue-700';

  return (
    <div
      className={`border rounded-lg px-4 py-3 flex items-start gap-3 text-xs leading-relaxed ${styles}`}
    >
      <Info className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} aria-hidden="true" />
      <div>
        <span className="font-semibold text-slate-900">{title}: </span>
        <span className="text-slate-700">{description}</span>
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
