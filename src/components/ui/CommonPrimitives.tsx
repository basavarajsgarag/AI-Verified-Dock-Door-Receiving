import React from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  HelpCircle,
  Info,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ConfidenceCategory,
  SystemOperationalStatus,
} from '../../types/receiving';

export const SystemStatusBadge: React.FC<{
  status: SystemOperationalStatus;
  detailLabel?: string;
  size?: 'sm' | 'md';
  showDetailAlways?: boolean;
}> = ({ status, detailLabel, size = 'md', showDetailAlways = false }) => {
  const styles: Record<
    SystemOperationalStatus,
    { bg: string; text: string; border: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    LIVE: {
      bg: 'bg-[#EAF9F1]',
      text: 'text-[#0E834B]',
      border: 'border-[#BCEAD3]',
      icon: Activity,
    },
    DEGRADED: {
      bg: 'bg-[#FEF7E6]',
      text: 'text-[#9A6B00]',
      border: 'border-[#FBE2A8]',
      icon: AlertTriangle,
    },
    OFFLINE: {
      bg: 'bg-[#FDECEC]',
      text: 'text-[#B92D32]',
      border: 'border-[#F8C4C6]',
      icon: WifiOff,
    },
    SIMULATED: {
      bg: 'bg-[#F0EDFF]',
      text: 'text-[#5141A8]',
      border: 'border-[#DCD6FF]',
      icon: FlaskConical,
    },
  };

  const cfg = styles[status];
  const Icon = cfg.icon;
  const padClass = size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1 text-xs';

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${padClass} ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="tracking-wide">{status}</span>
      {detailLabel && (
        <span
          className={`font-normal opacity-85 ${
            showDetailAlways ? 'inline' : 'hidden md:inline'
          }`}
        >
          · {detailLabel}
        </span>
      )}
    </span>
  );
};

export const SimulatedDataWatermark: React.FC<{
  visible: boolean;
  label?: string;
}> = ({ visible, label = 'SIMULATED DATA' }) => {
  if (!visible) return null;
  return (
    <>
      <div
        role="region"
        aria-label="Simulated Data Notice"
        className="mb-4 rounded-xl border border-dashed border-[#F2A900] bg-[#FEF7E6] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#252525]"
      >
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <FlaskConical className="w-4 h-4 text-[#9A6B00] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="font-bold tracking-wider uppercase mr-2 text-[#9A6B00]">{label}</span>
            <span className="text-[#777777]">
              Demo / Local simulation mode is active. Telemetry, pallet events, and receipts shown below are not live warehouse production reads.
            </span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#FBE2A8] text-[#9A6B00] font-mono text-[11px] font-bold tracking-wider uppercase shrink-0">
          <FlaskConical className="w-3 h-3" aria-hidden="true" />
          <span>SIMULATED</span>
        </span>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none opacity-[0.03]"
      >
        <div className="grid grid-cols-3 gap-24 -rotate-12 scale-125 py-24">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="text-2xl font-black tracking-[0.3em] text-[#252525] uppercase text-center whitespace-nowrap"
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

export const ModuleOnboardingCard: React.FC<{
  title: string;
  description: string;
  steps: string[];
  isEmptyState?: boolean;
  onDismiss?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}> = ({
  title,
  description,
  steps,
  isEmptyState = false,
  onDismiss,
  actionLabel,
  onAction,
}) => {
  return (
    <section
      aria-label={`Onboarding: ${title}`}
      className={`rounded-2xl border px-4 sm:px-5 py-4 mb-5 ${
        isEmptyState
          ? 'bg-[#FFF0E8]/60 border-[#FFD6C4] text-[#252525]'
          : 'surface-solid text-[#252525]'
      }`}
    >
      <div className="flex items-start justify-between gap-3 sm:gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#FFF0E8] text-[#FF5A1F] flex items-center justify-center shrink-0 mt-0.5">
            <Info className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-2.5 min-w-0">
            <div>
              <h2 className="text-sm font-bold text-[#252525]">{title}</h2>
              <p className="text-xs text-[#777777] mt-0.5 leading-relaxed">{description}</p>
            </div>
            <ol className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs text-[#252525]">
              {steps.map((step, idx) => (
                <li
                  key={idx}
                  className="bg-[#F7F7F9] border border-[#EBECEF] rounded-xl px-3 py-2 flex items-start gap-2"
                >
                  <span className="font-mono font-bold text-[#FF5A1F] shrink-0">
                    {idx + 1}.
                  </span>
                  <span className="text-[#777777]">{step}</span>
                </li>
              ))}
            </ol>
            {actionLabel && onAction && (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={onAction}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-4 py-2 rounded-xl bg-[#FF5A1F] text-white text-xs font-semibold hover:bg-[#E54B12] cursor-pointer transition-colors"
                >
                  {actionLabel}
                </button>
              </div>
            )}
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-xl text-[#777777] hover:text-[#252525] hover:bg-[#F7F7F9] cursor-pointer shrink-0"
            aria-label={`Dismiss ${title} guide`}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </section>
  );
};

export const KpiMetricCard: React.FC<{
  label: string;
  available: boolean;
  value?: string | number;
  subtext?: string;
  unavailableReason?: string;
  valueColorClass?: string;
  surface?: 'solid' | 'glass';
  icon?: React.ComponentType<{ className?: string }>;
  sparkBars?: number[];
  accentTone?: 'orange' | 'purple' | 'green' | 'blue';
}> = ({
  label,
  available,
  value,
  subtext,
  unavailableReason = 'Waiting for supporting live telemetry or ASN data.',
  valueColorClass = 'text-[#252525]',
  icon: Icon,
  sparkBars,
  accentTone = 'orange',
}) => {
  const iconToneMap = {
    orange: 'bg-[#FFF0E8] text-[#FF5A1F]',
    purple: 'bg-[#F0EDFF] text-[#5141A8]',
    green: 'bg-[#EAF9F1] text-[#16B86A]',
    blue: 'bg-[#EDF3FD] text-[#3678E8]',
  };
  const barColorMap = {
    orange: 'bg-[#FF5A1F]',
    purple: 'bg-[#5141A8]',
    green: 'bg-[#16B86A]',
    blue: 'bg-[#3678E8]',
  };

  if (!available) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-[#EBECEF] px-5 py-4 shadow-[0_1px_3px_rgba(37,37,37,0.03)]">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-medium text-[#777777]">{label}</div>
          {Icon && <Icon className="w-4 h-4 text-[#A0A0A0] shrink-0" aria-hidden="true" />}
        </div>
        <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#252525]">
          <HelpCircle className="w-3.5 h-3.5 text-[#777777] shrink-0" aria-hidden="true" />
          <span>Metric Unavailable</span>
        </div>
        <p className="text-[11px] text-[#777777] mt-1.5 leading-snug">
          {unavailableReason}
        </p>
      </div>
    );
  }

  return (
    <div className="surface-solid rounded-2xl px-5 py-4 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {Icon && (
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${iconToneMap[accentTone]}`}>
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
          )}
          <div className="text-xs font-medium text-[#777777] truncate">{label}</div>
        </div>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div
            className={`text-2xl sm:text-[26px] font-bold tabular-nums tracking-tight leading-none ${valueColorClass}`}
          >
            {value}
          </div>
          {subtext && (
            <div className="text-[11px] text-[#777777] mt-2 leading-snug truncate">
              {subtext}
            </div>
          )}
        </div>

        {sparkBars && sparkBars.length > 0 && (
          <div className="flex items-end gap-1 h-9 shrink-0" aria-hidden="true">
            {sparkBars.map((pct, i) => (
              <span
                key={i}
                className={`w-1.5 rounded-t-sm ${
                  i === sparkBars.length - 1 ? barColorMap[accentTone] : `${barColorMap[accentTone]} opacity-70`
                }`}
                style={{ height: `${Math.max(18, Math.min(100, pct))}%` }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const ConfidenceBadge: React.FC<{
  category: ConfidenceCategory;
  calibratedPct: number;
  abstained?: boolean;
}> = ({ category, calibratedPct, abstained = false }) => {
  const styleMap: Record<ConfidenceCategory, string> = {
    High: 'bg-[#EAF9F1] text-[#0E834B] border-[#BCEAD3]',
    Medium: 'bg-[#EDF3FD] text-[#285BB5] border-[#C5D9FA]',
    'Needs Check': 'bg-[#FEF7E6] text-[#9A6B00] border-[#FBE2A8]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold whitespace-nowrap ${styleMap[category]}`}
    >
      {category === 'High' ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : category === 'Needs Check' ? (
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="tabular-nums">
        {category} ({calibratedPct}%){abstained ? ' · Abstained' : ''}
      </span>
    </span>
  );
};

export const ConfirmationCheckmark: React.FC<{
  label: string;
}> = ({ label }) => (
  <span
    role="status"
    className="animate-confirm-pop inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EAF9F1] border border-[#BCEAD3] text-[#0E834B] text-xs font-semibold"
  >
    <CheckCircle2 className="w-4 h-4 text-[#16B86A] shrink-0" aria-hidden="true" />
    <span>{label}</span>
  </span>
);
