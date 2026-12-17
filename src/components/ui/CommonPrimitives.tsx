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
import { useAppearance } from '../../context/AppearanceContext';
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
      text: 'text-[#855800]',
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
      bg: 'bg-[#EBF3FF]',
      text: 'text-[#1D56B8]',
      border: 'border-[#C5DAFA]',
      icon: FlaskConical,
    },
  };

  const cfg = styles[status];
  const Icon = cfg.icon;
  const padClass = size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1 text-xs';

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
    <div
      role="region"
      aria-label="Simulated Data Notice"
      className="mb-5 rounded-2xl border border-[#FBE2A8] bg-[#FEF7E6] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#0F172A]"
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <FlaskConical className="w-4 h-4 text-[#855800] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <div className="min-w-0">
          <span className="font-bold tracking-wider uppercase mr-2 text-[#855800]">{label}</span>
          <span className="text-[#475569]">
            Demo / Local simulation mode is active. Telemetry, pallet events, and receipts shown below are not live warehouse production reads.
          </span>
        </div>
      </div>
      <span className="text-[12px] font-mono font-semibold text-[#855800] shrink-0">
        Local Session
      </span>
    </div>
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
      className={`rounded-2xl border px-5 py-4.5 mb-5 ${
        isEmptyState
          ? 'bg-[#EBF3FF] border-[#B9D3F7] text-[#0F172A]'
          : 'surface-solid text-[#0F172A]'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-[#DCEBFF] text-[#0B398C] flex items-center justify-center shrink-0 mt-0.5">
            <Info className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <div className="space-y-3 min-w-0 flex-1">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">{title}</h2>
              <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">{description}</p>
            </div>
            <ol className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#D6E3F3] border-t border-[#D6E3F3] pt-3 text-xs text-[#0F172A]">
              {steps.map((step, idx) => (
                <li
                  key={idx}
                  className={`flex items-start gap-2.5 ${
                    idx === 0
                      ? 'pb-2.5 md:pb-0 md:pr-4'
                      : idx === 1
                      ? 'py-2.5 md:py-0 md:px-4'
                      : 'pt-2.5 md:pt-0 md:pl-4'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-[#DCEBFF] text-[#0B398C] font-mono text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="text-[#334155] leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
            {actionLabel && onAction && (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={onAction}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full bg-[#0B398C] text-white text-xs font-semibold hover:bg-[#082C6E] cursor-pointer transition-colors"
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
            className="min-h-[40px] min-w-[40px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer shrink-0 transition-colors"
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
  valueColorClass = 'text-[#0F172A]',
  icon: Icon,
  sparkBars,
  accentTone = 'orange',
}) => {
  const { appearance } = useAppearance();
  const iconToneMap = {
    orange: 'bg-[#DCEBFF] text-[#0B398C]',
    purple: 'bg-[#EBF3FF] text-[#1D56B8]',
    green: 'bg-[#EAF9F1] text-[#16B86A]',
    blue: 'bg-[#EBF3FF] text-[#1D56B8]',
  };
  const barHexMap = {
    orange: appearance.graphColors.expected,
    purple: appearance.graphColors.observed,
    green: appearance.graphColors.verified,
    blue: appearance.graphColors.observed,
  };

  if (!available) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-[#D6E3F3] px-5 py-4 shadow-[0_1px_3px_rgba(11,57,140,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-medium text-[#475569]">{label}</div>
          {Icon && <Icon className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />}
        </div>
        <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
          <HelpCircle className="w-3.5 h-3.5 text-[#475569] shrink-0" aria-hidden="true" />
          <span>Metric Unavailable</span>
        </div>
        <p className="text-[13px] text-[#475569] mt-1.5 leading-snug">
          {unavailableReason}
        </p>
      </div>
    );
  }

  return (
    <div className="surface-solid rounded-2xl px-5 py-4.5 flex flex-col justify-between transition-colors hover:border-[#B9D3F7]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && (
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconToneMap[accentTone]}`}>
              <Icon className="w-4 h-4" aria-hidden="true" />
            </div>
          )}
          <div className="text-xs font-semibold text-[#475569] truncate">{label}</div>
        </div>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div
            className={`text-2xl sm:text-[30px] font-bold tabular-nums tracking-tight leading-none ${valueColorClass}`}
          >
            {value}
          </div>
          {subtext && (
            <div className="text-[13px] text-[#475569] mt-2 leading-snug truncate">
              {subtext}
            </div>
          )}
        </div>

        {sparkBars && sparkBars.length > 0 && (
          <div className="flex items-end gap-1 h-9 shrink-0" aria-hidden="true">
            {sparkBars.map((pct, i) => (
              <span
                key={i}
                className="w-1.5 rounded-t-sm transition-colors"
                style={{
                  height: `${Math.max(18, Math.min(100, pct))}%`,
                  backgroundColor: barHexMap[accentTone],
                  opacity: i === sparkBars.length - 1 ? 1 : 0.65,
                }}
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
    Medium: 'bg-[#EBF3FF] text-[#1D56B8] border-[#C5DAFA]',
    'Needs Check': 'bg-[#FEF7E6] text-[#855800] border-[#FBE2A8]',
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
