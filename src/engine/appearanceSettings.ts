export type AppFontFamilyId =
  | 'public-sans'
  | 'inter'
  | 'plus-jakarta'
  | 'roboto'
  | 'ibm-plex-mono'
  | 'system';

export interface GraphColorSettings {
  expected: string;
  observed: string;
  verified: string;
  reviewHold: string;
  missing: string;
  exception: string;
}

export interface CompanyBrandingSettings {
  companyLogoDataUrl: string;
  companyName: string;
  brandName: string;
  brandSubtitle: string;
}

export interface AppearanceSettings {
  appThemeColor: string;
  fontFamily: AppFontFamilyId;
  graphColors: GraphColorSettings;
  branding: CompanyBrandingSettings;
}

export interface ThemeColorPreset {
  id: string;
  label: string;
  hex: string;
}

export interface FontFamilyOption {
  id: AppFontFamilyId;
  label: string;
  stack: string;
}

export interface GraphColorPreset {
  id: string;
  label: string;
  colors: GraphColorSettings;
}

export const APPEARANCE_STORAGE_KEY = 'aperture_dock_appearance_v1';

export const APP_THEME_SWATCHES: ThemeColorPreset[] = [
  { id: 'orange', label: 'AIoT Orange', hex: '#EA580C' },
  { id: 'navy', label: 'Aperture Navy', hex: '#0B398C' },
  { id: 'royal', label: 'Royal Blue', hex: '#2563EB' },
  { id: 'emerald', label: 'Emerald Green', hex: '#059669' },
  { id: 'indigo', label: 'Deep Indigo', hex: '#4F46E5' },
  { id: 'crimson', label: 'Crimson Red', hex: '#DC2626' },
  { id: 'teal', label: 'Ocean Teal', hex: '#0D9488' },
  { id: 'violet', label: 'Studio Violet', hex: '#7C3AED' },
  { id: 'amber', label: 'Industrial Amber', hex: '#D97706' },
  { id: 'rose', label: 'Signal Rose', hex: '#E11D48' },
  { id: 'slate', label: 'Midnight Slate', hex: '#0F172A' },
];

export const FONT_FAMILY_OPTIONS: FontFamilyOption[] = [
  {
    id: 'public-sans',
    label: 'Public Sans (Default)',
    stack: '"Public Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'inter',
    label: 'Inter (Modern Sans)',
    stack: '"Inter", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta Sans (Geometric)',
    stack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'roboto',
    label: 'Roboto (Industrial UI)',
    stack: '"Roboto", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'ibm-plex-mono',
    label: 'IBM Plex Mono (Technical)',
    stack: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'system',
    label: 'System UI (Native)',
    stack: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
];

export const GRAPH_COLOR_PRESETS: GraphColorPreset[] = [
  {
    id: 'aperture-blue',
    label: 'Aperture Blue',
    colors: {
      expected: '#0B398C',
      observed: '#1D56B8',
      verified: '#16B86A',
      reviewHold: '#F2A900',
      missing: '#64748B',
      exception: '#E5484D',
    },
  },
  {
    id: 'aiot-orange',
    label: 'AIoT Orange',
    colors: {
      expected: '#EA580C',
      observed: '#F59E0B',
      verified: '#16B86A',
      reviewHold: '#D97706',
      missing: '#94A3B8',
      exception: '#DC2626',
    },
  },
  {
    id: 'ocean-cyan',
    label: 'Ocean & Cyan',
    colors: {
      expected: '#2563EB',
      observed: '#0891B2',
      verified: '#10B981',
      reviewHold: '#F59E0B',
      missing: '#64748B',
      exception: '#E11D48',
    },
  },
  {
    id: 'high-contrast',
    label: 'High Contrast',
    colors: {
      expected: '#1E3A8A',
      observed: '#0F172A',
      verified: '#15803D',
      reviewHold: '#B45309',
      missing: '#475569',
      exception: '#B91C1C',
    },
  },
  {
    id: 'forest-gold',
    label: 'Forest & Gold',
    colors: {
      expected: '#047857',
      observed: '#0D9488',
      verified: '#16A34A',
      reviewHold: '#CA8A04',
      missing: '#64748B',
      exception: '#DC2626',
    },
  },
  {
    id: 'vibrant-studio',
    label: 'Vibrant Studio',
    colors: {
      expected: '#7C3AED',
      observed: '#06B6D4',
      verified: '#10B981',
      reviewHold: '#F59E0B',
      missing: '#6366F1',
      exception: '#EC4899',
    },
  },
];

export const DEFAULT_COMPANY_BRANDING: CompanyBrandingSettings = {
  companyLogoDataUrl: '',
  companyName: 'Aperture Studio',
  brandName: 'Dock-Door Receiving',
  brandSubtitle: 'AI-Verified',
};

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  appThemeColor: '#0B398C',
  fontFamily: 'public-sans',
  graphColors: { ...GRAPH_COLOR_PRESETS[0].colors },
  branding: { ...DEFAULT_COMPANY_BRANDING },
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return fallback;
  return trimmed.toUpperCase();
}

function sanitizeLogoDataUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/jpg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,') ||
    trimmed.startsWith('data:image/svg+xml;base64,')
  ) {
    return trimmed.slice(0, 2_200_000);
  }
  return '';
}

export function formatBrandTagline(branding: CompanyBrandingSettings): string {
  const name = branding.brandName.trim();
  const sub = branding.brandSubtitle.trim();
  if (name && sub) return `${name} · ${sub}`;
  return name || sub;
}

export function sanitizeAppearanceSettings(raw: unknown): AppearanceSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const validFonts = new Set<AppFontFamilyId>(FONT_FAMILY_OPTIONS.map((f) => f.id));
  const fontFamily: AppFontFamilyId =
    typeof obj.fontFamily === 'string' && validFonts.has(obj.fontFamily as AppFontFamilyId)
      ? (obj.fontFamily as AppFontFamilyId)
      : DEFAULT_APPEARANCE_SETTINGS.fontFamily;

  const rawGraph =
    obj.graphColors && typeof obj.graphColors === 'object'
      ? (obj.graphColors as Record<string, unknown>)
      : {};

  const rawBranding =
    obj.branding && typeof obj.branding === 'object'
      ? (obj.branding as Record<string, unknown>)
      : {};

  return {
    appThemeColor: normalizeHex(obj.appThemeColor, DEFAULT_APPEARANCE_SETTINGS.appThemeColor),
    fontFamily,
    graphColors: {
      expected: normalizeHex(
        rawGraph.expected,
        DEFAULT_APPEARANCE_SETTINGS.graphColors.expected
      ),
      observed: normalizeHex(
        rawGraph.observed,
        DEFAULT_APPEARANCE_SETTINGS.graphColors.observed
      ),
      verified: normalizeHex(
        rawGraph.verified,
        DEFAULT_APPEARANCE_SETTINGS.graphColors.verified
      ),
      reviewHold: normalizeHex(
        rawGraph.reviewHold,
        DEFAULT_APPEARANCE_SETTINGS.graphColors.reviewHold
      ),
      missing: normalizeHex(
        rawGraph.missing,
        DEFAULT_APPEARANCE_SETTINGS.graphColors.missing
      ),
      exception: normalizeHex(
        rawGraph.exception,
        DEFAULT_APPEARANCE_SETTINGS.graphColors.exception
      ),
    },
    branding: {
      companyLogoDataUrl: sanitizeLogoDataUrl(rawBranding.companyLogoDataUrl),
      companyName:
        typeof rawBranding.companyName === 'string'
          ? rawBranding.companyName.slice(0, 60)
          : DEFAULT_COMPANY_BRANDING.companyName,
      brandName:
        typeof rawBranding.brandName === 'string'
          ? rawBranding.brandName.slice(0, 60)
          : DEFAULT_COMPANY_BRANDING.brandName,
      brandSubtitle:
        typeof rawBranding.brandSubtitle === 'string'
          ? rawBranding.brandSubtitle.slice(0, 60)
          : DEFAULT_COMPANY_BRANDING.brandSubtitle,
    },
  };
}

export function getFontFamilyOption(id: AppFontFamilyId): FontFamilyOption {
  return FONT_FAMILY_OPTIONS.find((f) => f.id === id) || FONT_FAMILY_OPTIONS[0];
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHex(hex, '#0B398C').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(
    a.r * w + b.r * (1 - w),
    a.g * w + b.g * (1 - w),
    a.b * w + b.b * (1 - w)
  );
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = getRelativeLuminance(hex1);
  const l2 = getRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface DerivedThemePalette {
  primary: string;
  hover: string;
  secondary: string;
  onPrimaryText: string;
  accentTextOnWhite: string;
  lightTint: string;
  lighterTint: string;
  hoverTint: string;
  border: string;
  borderSoft: string;
}

export function deriveThemePalette(primaryHex: string): DerivedThemePalette {
  const primary = normalizeHex(primaryHex, '#0B398C');
  const hover = mixHex(primary, '#000000', 0.8);
  const secondary = mixHex(primary, '#FFFFFF', 0.85);

  // Pick crisp white or dark ink on solid primary buttons & active nav items
  const contrastWithWhite = getContrastRatio(primary, '#FFFFFF');
  const onPrimaryText = contrastWithWhite >= 3.2 ? '#FFFFFF' : '#0F172A';

  // Ensure text links/badges using the theme color maintain >= 4.5:1 contrast on white
  let accentTextOnWhite = primary;
  if (getContrastRatio(accentTextOnWhite, '#FFFFFF') < 4.5) {
    for (let step = 0.85; step >= 0.2; step -= 0.1) {
      const candidate = mixHex(primary, '#0F172A', step);
      if (getContrastRatio(candidate, '#FFFFFF') >= 4.5) {
        accentTextOnWhite = candidate;
        break;
      }
    }
  }

  return {
    primary,
    hover,
    secondary,
    onPrimaryText,
    accentTextOnWhite,
    lightTint: mixHex(primary, '#FFFFFF', 0.12),
    lighterTint: mixHex(primary, '#FFFFFF', 0.07),
    hoverTint: mixHex(primary, '#FFFFFF', 0.18),
    border: mixHex(primary, '#FFFFFF', 0.28),
    borderSoft: mixHex(primary, '#FFFFFF', 0.22),
  };
}

export function loadSavedAppearanceSettings(): AppearanceSettings {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE_SETTINGS;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE_SETTINGS;
    return sanitizeAppearanceSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_APPEARANCE_SETTINGS;
  }
}

export function saveAppearanceSettings(settings: AppearanceSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyAppearanceToDocument(settings: AppearanceSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const palette = deriveThemePalette(settings.appThemeColor);
  const fontOpt = getFontFamilyOption(settings.fontFamily);

  root.style.setProperty('--ws-brand-primary', palette.primary);
  root.style.setProperty('--ws-brand-primary-hover', palette.hover);
  root.style.setProperty('--ws-brand-primary-light', palette.lightTint);
  root.style.setProperty('--ws-brand-secondary', palette.secondary);
  root.style.setProperty('--ws-brand-secondary-hover', palette.primary);
  root.style.setProperty('--ws-brand-secondary-light', palette.lighterTint);
  root.style.setProperty('--ws-brand-on-primary', palette.onPrimaryText);
  root.style.setProperty('--ws-brand-accent-text', palette.accentTextOnWhite);
  root.style.setProperty('--ws-brand-hover-tint', palette.hoverTint);
  root.style.setProperty('--ws-brand-border', palette.border);
  root.style.setProperty('--ws-brand-border-soft', palette.borderSoft);

  root.style.setProperty('--ws-font-family', fontOpt.stack);
  root.style.setProperty('--ws-font-display', fontOpt.stack);
  root.style.setProperty('--font-sans', fontOpt.stack);
  root.style.setProperty('--font-display', fontOpt.stack);

  root.style.setProperty('--ws-graph-expected', settings.graphColors.expected);
  root.style.setProperty('--ws-graph-observed', settings.graphColors.observed);
  root.style.setProperty('--ws-graph-verified', settings.graphColors.verified);
  root.style.setProperty('--ws-graph-review', settings.graphColors.reviewHold);
  root.style.setProperty('--ws-graph-missing', settings.graphColors.missing);
  root.style.setProperty('--ws-graph-exception', settings.graphColors.exception);
}
