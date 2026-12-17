import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  APPEARANCE_STORAGE_KEY,
  AppearanceSettings,
  applyAppearanceToDocument,
  DEFAULT_APPEARANCE_SETTINGS,
  deriveThemePalette,
  DerivedThemePalette,
  loadSavedAppearanceSettings,
  sanitizeAppearanceSettings,
  saveAppearanceSettings,
} from '../engine/appearanceSettings';

interface AppearanceContextValue {
  appearance: AppearanceSettings;
  themePalette: DerivedThemePalette;
  updateAppearance: (next: AppearanceSettings) => void;
  resetAppearanceToDefaults: () => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export const AppearanceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [appearance, setAppearance] = useState<AppearanceSettings>(() =>
    loadSavedAppearanceSettings()
  );

  useEffect(() => {
    applyAppearanceToDocument(appearance);
    saveAppearanceSettings(appearance);
  }, [appearance]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === APPEARANCE_STORAGE_KEY && e.newValue) {
        try {
          setAppearance(sanitizeAppearanceSettings(JSON.parse(e.newValue)));
        } catch {
          // Ignore malformed cross-tab data
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const updateAppearance = useCallback((next: AppearanceSettings) => {
    const clean = sanitizeAppearanceSettings(next);
    setAppearance(clean);
    applyAppearanceToDocument(clean);
    saveAppearanceSettings(clean);
  }, []);

  const resetAppearanceToDefaults = useCallback(() => {
    const defaults: AppearanceSettings = {
      ...DEFAULT_APPEARANCE_SETTINGS,
      graphColors: { ...DEFAULT_APPEARANCE_SETTINGS.graphColors },
      branding: { ...DEFAULT_APPEARANCE_SETTINGS.branding },
    };
    setAppearance(defaults);
    applyAppearanceToDocument(defaults);
    saveAppearanceSettings(defaults);
  }, []);

  const themePalette = useMemo(
    () => deriveThemePalette(appearance.appThemeColor),
    [appearance.appThemeColor]
  );

  return (
    <AppearanceContext.Provider
      value={{
        appearance,
        themePalette,
        updateAppearance,
        resetAppearanceToDefaults,
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
};

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) {
    return {
      appearance: DEFAULT_APPEARANCE_SETTINGS,
      themePalette: deriveThemePalette(DEFAULT_APPEARANCE_SETTINGS.appThemeColor),
      updateAppearance: () => {},
      resetAppearanceToDefaults: () => {},
    };
  }
  return ctx;
}
