import React, { useRef } from 'react';
import { Palette, RotateCcw, Type } from 'lucide-react';
import { useAppearance } from '../../context/AppearanceContext';
import { useReceiving } from '../../context/ReceivingContext';
import {
  APP_THEME_SWATCHES,
  DEFAULT_APPEARANCE_SETTINGS,
  FONT_FAMILY_OPTIONS,
  getFontFamilyOption,
  GRAPH_COLOR_PRESETS,
  GraphColorSettings,
} from '../../engine/appearanceSettings';
import { ConfirmationCheckmark } from '../ui/CommonPrimitives';

interface GraphCategoryChip {
  key: keyof GraphColorSettings;
  label: string;
}

const GRAPH_CATEGORY_CHIPS: GraphCategoryChip[] = [
  { key: 'expected', label: 'Expected' },
  { key: 'observed', label: 'Observed' },
  { key: 'verified', label: 'Verified' },
  { key: 'reviewHold', label: 'Review / Hold' },
  { key: 'missing', label: 'Missing' },
  { key: 'exception', label: 'Exception' },
];

export const AppearanceSettingsSection: React.FC<{
  onFeedback?: (label: string) => void;
}> = ({ onFeedback }) => {
  const { appearance, updateAppearance, resetAppearanceToDefaults } =
    useAppearance();
  const { settings, activeAsn } = useReceiving();
  const customColorInputRef = useRef<HTMLInputElement>(null);
  const [localSaved, setLocalSaved] = React.useState<string | null>(null);

  const notifySaved = (label: string) => {
    setLocalSaved(label);
    onFeedback?.(label);
    window.setTimeout(() => {
      setLocalSaved((prev) => (prev === label ? null : prev));
    }, 2000);
  };

  const activePreset = GRAPH_COLOR_PRESETS.find(
    (p) =>
      p.colors.expected === appearance.graphColors.expected &&
      p.colors.observed === appearance.graphColors.observed &&
      p.colors.verified === appearance.graphColors.verified &&
      p.colors.reviewHold === appearance.graphColors.reviewHold &&
      p.colors.missing === appearance.graphColors.missing &&
      p.colors.exception === appearance.graphColors.exception
  );

  const isDefault =
    appearance.appThemeColor === DEFAULT_APPEARANCE_SETTINGS.appThemeColor &&
    appearance.fontFamily === DEFAULT_APPEARANCE_SETTINGS.fontFamily &&
    appearance.graphColors.expected ===
      DEFAULT_APPEARANCE_SETTINGS.graphColors.expected &&
    appearance.graphColors.observed ===
      DEFAULT_APPEARANCE_SETTINGS.graphColors.observed &&
    appearance.graphColors.verified ===
      DEFAULT_APPEARANCE_SETTINGS.graphColors.verified &&
    appearance.graphColors.reviewHold ===
      DEFAULT_APPEARANCE_SETTINGS.graphColors.reviewHold &&
    appearance.graphColors.missing ===
      DEFAULT_APPEARANCE_SETTINGS.graphColors.missing &&
    appearance.graphColors.exception ===
      DEFAULT_APPEARANCE_SETTINGS.graphColors.exception;

  const selectedFont = getFontFamilyOption(appearance.fontFamily);

  return (
    <section
      aria-labelledby="theme-font-graph-heading"
      className="surface-solid rounded-2xl p-5 sm:p-6 space-y-5"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Palette className="w-4.5 h-4.5 text-[#0B398C] shrink-0" aria-hidden="true" />
          <h3
            id="theme-font-graph-heading"
            className="text-sm font-bold text-[#0F172A]"
          >
            Theme, Font &amp; Graph Colors
          </h3>
          {localSaved && <ConfirmationCheckmark label={localSaved} />}
        </div>

        <div className="flex items-center gap-2.5">
          {!isDefault && (
            <button
              type="button"
              onClick={() => {
                resetAppearanceToDefaults();
                notifySaved('Default Appearance Restored');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#D6E3F3] bg-white text-[12px] font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
          <span className="font-mono text-xs font-semibold text-[#475569] tabular-nums">
            {appearance.appThemeColor}
          </span>
        </div>
      </div>

      {/* 1. App Theme Color */}
      <div className="space-y-2.5">
        <label className="block text-xs font-semibold text-[#0F172A]">
          App Theme Color
        </label>
        <div className="flex flex-wrap items-center gap-2.5">
          {APP_THEME_SWATCHES.map((swatch) => {
            const isSelected =
              appearance.appThemeColor.toUpperCase() === swatch.hex.toUpperCase();
            return (
              <button
                key={swatch.id}
                type="button"
                aria-label={`Set app theme color to ${swatch.label} (${swatch.hex})`}
                aria-pressed={isSelected}
                title={`${swatch.label} (${swatch.hex})`}
                onClick={() => {
                  updateAppearance({
                    ...appearance,
                    appThemeColor: swatch.hex,
                  });
                  notifySaved(`${swatch.label} Applied`);
                }}
                className={`relative w-8 h-8 rounded-full cursor-pointer transition-transform hover:scale-105 flex items-center justify-center ${
                  isSelected
                    ? 'ring-2 ring-offset-2 ring-[#0F172A]'
                    : 'ring-1 ring-black/10'
                }`}
                style={{ backgroundColor: swatch.hex }}
              >
                {isSelected && (
                  <span className="w-2.5 h-2.5 rounded-full bg-white shadow-2xs" />
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => customColorInputRef.current?.click()}
            className="inline-flex items-center gap-2 min-h-[34px] px-3 py-1 rounded-lg border border-[#D6E3F3] bg-white hover:bg-[#EFF5FC] text-xs font-semibold text-[#0F172A] cursor-pointer transition-colors"
          >
            <span
              className="w-3.5 h-3.5 rounded-xs border border-black/15 shrink-0"
              style={{ backgroundColor: appearance.appThemeColor }}
              aria-hidden="true"
            />
            <span>Custom</span>
          </button>
          <input
            ref={customColorInputRef}
            type="color"
            aria-label="Custom app theme color"
            value={appearance.appThemeColor}
            onChange={(e) => {
              updateAppearance({
                ...appearance,
                appThemeColor: e.target.value.toUpperCase(),
              });
              notifySaved('Custom Theme Color Applied');
            }}
            className="sr-only"
          />
        </div>
      </div>

      {/* 2. Unified Font Theme (All Pages) */}
      <div className="space-y-2">
        <label
          htmlFor="unified-font-theme"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]"
        >
          <Type className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
          <span>Unified Font Theme (All Pages)</span>
        </label>
        <select
          id="unified-font-theme"
          value={appearance.fontFamily}
          onChange={(e) => {
            updateAppearance({
              ...appearance,
              fontFamily: e.target.value as typeof appearance.fontFamily,
            });
            notifySaved('Font Updated');
          }}
          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#D6E3F3] bg-white text-xs font-medium text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
        >
          {FONT_FAMILY_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
        <p
          className="text-xs text-[#475569]"
          style={{ fontFamily: selectedFont.stack }}
        >
          Preview: {appearance.branding.companyName.trim() || 'Aperture Studio'} | {settings.dockDoorId} |{' '}
          {activeAsn ? `${activeAsn.asnNumber} (${activeAsn.expectedCartonCount} Cartons)` : 'Active Session'}
        </p>
      </div>

      {/* 3. Graph Color Combinations */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#0F172A]">
            Graph Color Combinations
          </span>
          <span className="text-[11px] font-mono font-semibold uppercase tracking-wide text-[#475569]">
            {activePreset ? activePreset.label : 'Custom'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {GRAPH_COLOR_PRESETS.map((preset) => {
            const isSelected = activePreset?.id === preset.id;
            const dotColors = [
              preset.colors.expected,
              preset.colors.observed,
              preset.colors.verified,
              preset.colors.exception,
              preset.colors.missing,
            ];
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  updateAppearance({
                    ...appearance,
                    graphColors: { ...preset.colors },
                  });
                  notifySaved(`${preset.label} Palette`);
                }}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border flex items-center justify-between gap-3 text-xs font-semibold cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-[#0B398C] bg-[#EBF3FF]/60 text-[#0F172A]'
                    : 'border-[#D6E3F3] bg-white text-[#0F172A] hover:bg-[#EFF5FC]'
                }`}
              >
                <span className="truncate">{preset.label}</span>
                <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                  {dotColors.map((hex, i) => (
                    <span
                      key={i}
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clickable Graph Category Swatch Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {GRAPH_CATEGORY_CHIPS.map((chip) => {
            const hex = appearance.graphColors[chip.key];
            return (
              <label
                key={chip.key}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#D6E3F3] bg-[#F8FBFF] hover:bg-[#EFF5FC] text-xs font-medium text-[#0F172A] cursor-pointer transition-colors"
                title={`Click to customize ${chip.label} graph color (${hex})`}
              >
                <span>{chip.label}</span>
                <span
                  className="w-3.5 h-3.5 rounded-xs border border-black/15 shrink-0"
                  style={{ backgroundColor: hex }}
                  aria-hidden="true"
                />
                <input
                  type="color"
                  aria-label={`${chip.label} graph color`}
                  value={hex}
                  onChange={(e) => {
                    updateAppearance({
                      ...appearance,
                      graphColors: {
                        ...appearance.graphColors,
                        [chip.key]: e.target.value.toUpperCase(),
                      },
                    });
                    notifySaved(`${chip.label} Color Updated`);
                  }}
                  className="sr-only"
                />
              </label>
            );
          })}
        </div>
      </div>
    </section>
  );
};
