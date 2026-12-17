import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE_SETTINGS,
  DEFAULT_COMPANY_BRANDING,
  deriveThemePalette,
  formatBrandTagline,
  getContrastRatio,
  GRAPH_COLOR_PRESETS,
  loadSavedAppearanceSettings,
  sanitizeAppearanceSettings,
  saveAppearanceSettings,
} from '../src/engine/appearanceSettings';

test('sanitizeAppearanceSettings normalizes invalid fields and retains valid theme color, font, graph colors, and branding', () => {
  const sampleLogo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const valid = sanitizeAppearanceSettings({
    appThemeColor: '#ea580c',
    fontFamily: 'inter',
    graphColors: GRAPH_COLOR_PRESETS[1].colors,
    branding: {
      companyLogoDataUrl: sampleLogo,
      companyName: 'AIoT Warehouse',
      brandName: 'Intelligent Inventory',
      brandSubtitle: 'AIoT',
    },
  });

  assert.equal(valid.appThemeColor, '#EA580C');
  assert.equal(valid.fontFamily, 'inter');
  assert.equal(valid.graphColors.expected, '#EA580C');
  assert.equal(valid.branding.companyLogoDataUrl, sampleLogo);
  assert.equal(valid.branding.companyName, 'AIoT Warehouse');
  assert.equal(formatBrandTagline(valid.branding), 'Intelligent Inventory · AIoT');

  const invalid = sanitizeAppearanceSettings({
    appThemeColor: 'not-a-hex',
    fontFamily: 'unknown-font',
    graphColors: { expected: '123', verified: '#059669' },
    branding: {
      companyLogoDataUrl: 'javascript:alert(1)',
      companyName: 42,
      brandName: 'Only Brand',
      brandSubtitle: '',
    },
  });

  assert.equal(invalid.appThemeColor, DEFAULT_APPEARANCE_SETTINGS.appThemeColor);
  assert.equal(invalid.fontFamily, DEFAULT_APPEARANCE_SETTINGS.fontFamily);
  assert.equal(invalid.graphColors.expected, DEFAULT_APPEARANCE_SETTINGS.graphColors.expected);
  assert.equal(invalid.graphColors.verified, '#059669');
  assert.equal(invalid.branding.companyLogoDataUrl, '');
  assert.equal(invalid.branding.companyName, DEFAULT_COMPANY_BRANDING.companyName);
  assert.equal(formatBrandTagline(invalid.branding), 'Only Brand');
});

test('deriveThemePalette guarantees readable text contrast for light and dark custom theme colors', () => {
  const brightYellow = deriveThemePalette('#FDE047');
  assert.equal(brightYellow.onPrimaryText, '#0F172A');
  assert.ok(getContrastRatio(brightYellow.accentTextOnWhite, '#FFFFFF') >= 4.5);

  const orange = deriveThemePalette('#EA580C');
  assert.equal(orange.onPrimaryText, '#FFFFFF');
  assert.ok(getContrastRatio(orange.accentTextOnWhite, '#FFFFFF') >= 4.5);
});

test('appearance settings including company branding persist to and restore from localStorage', () => {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };

  try {
    const custom = sanitizeAppearanceSettings({
      appThemeColor: '#059669',
      fontFamily: 'roboto',
      graphColors: GRAPH_COLOR_PRESETS[4].colors,
      branding: {
        companyLogoDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        companyName: 'Global Logistics Co',
        brandName: 'Smart Dock',
        brandSubtitle: 'RFID Portal',
      },
    });
    saveAppearanceSettings(custom);
    assert.ok(store.has(APPEARANCE_STORAGE_KEY));

    const reloaded = loadSavedAppearanceSettings();
    assert.deepEqual(reloaded, custom);
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
  }
});
