import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  canAccessNavSection,
  hasPermission,
  PermissionAction,
} from '../engine/authUtils';
import { AuthUser, NavSection } from '../types/receiving';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  needsInitialSetup: boolean;
  envAdminPasscodeConfigured: boolean;
  isAuthChecking: boolean;
  login: (username: string, password: string) => Promise<AuthUser>;
  bootstrapAdmin: (params: {
    username: string;
    displayName: string;
    password: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshAuthStatus: () => Promise<void>;
  canAccessNav: (nav: NavSection) => boolean;
  canPerform: (action: PermissionAction) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  // Token is strictly held in React memory (never persisted to localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsInitialSetup, setNeedsInitialSetup] = useState<boolean>(false);
  const [envAdminPasscodeConfigured, setEnvAdminPasscodeConfigured] =
    useState<boolean>(false);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);

  const refreshAuthStatus = useCallback(async () => {
    setIsAuthChecking(true);
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as {
          needsInitialSetup?: boolean;
          envAdminPasscodeConfigured?: boolean;
        };
        setNeedsInitialSetup(Boolean(data.needsInitialSetup));
        setEnvAdminPasscodeConfigured(Boolean(data.envAdminPasscodeConfigured));
      }
    } catch {
      // Network status failure falls back to login screen
    } finally {
      setIsAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const login = useCallback(
    async (username: string, password: string): Promise<AuthUser> => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.user || !data.token) {
        throw new Error(data.error || `Authentication failed (HTTP ${res.status}).`);
      }
      setUser(data.user);
      setToken(data.token);
      setNeedsInitialSetup(false);
      return data.user;
    },
    []
  );

  const bootstrapAdmin = useCallback(
    async (params: {
      username: string;
      displayName: string;
      password: string;
    }): Promise<AuthUser> => {
      const res = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.user || !data.token) {
        throw new Error(data.error || `Workspace setup failed (HTTP ${res.status}).`);
      }
      setUser(data.user);
      setToken(data.token);
      setNeedsInitialSetup(false);
      return data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    const activeToken = token;
    setUser(null);
    setToken(null);
    if (activeToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    await refreshAuthStatus();
  }, [token, refreshAuthStatus]);

  const canAccessNav = useCallback(
    (nav: NavSection) => canAccessNavSection(user?.role, nav),
    [user?.role]
  );

  const canPerform = useCallback(
    (action: PermissionAction) => hasPermission(user?.role, action),
    [user?.role]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        needsInitialSetup,
        envAdminPasscodeConfigured,
        isAuthChecking,
        login,
        bootstrapAdmin,
        logout,
        refreshAuthStatus,
        canAccessNav,
        canPerform,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
