import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import type { AuthMePayload, OrganizationType } from '@/types/api';

interface AuthContextValue {
  auth: AuthMePayload | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    password_confirmation: string;
    phone?: string;
    organization_name?: string;
    organization_type?: OrganizationType;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_CACHE_KEY = 'auth_me_v1';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthMePayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setAuth(null);
      setIsLoading(false);
      return;
    }

    try {
      const response = await apiRequest<{ data: AuthMePayload }>('/auth/me');
      setAuth(response.data);
      await writeOfflineCache(AUTH_CACHE_KEY, response.data);
    } catch {
      if (!navigator.onLine) {
        const cached = await readOfflineCache<AuthMePayload>(AUTH_CACHE_KEY);
        if (cached) {
          setAuth(cached);
          setIsLoading(false);
          return;
        }
      }
      setAuth(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await apiRequest<{ data: { token: string } }>('/auth/login', {
        method: 'POST',
        body: { email, password, device_name: 'agronex-pwa-web' },
      });
      setStoredToken(response.data.token);
      await refreshMe();
    },
    [refreshMe]
  );

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      password_confirmation: string;
      phone?: string;
      organization_name?: string;
      organization_type?: OrganizationType;
    }) => {
      const response = await apiRequest<{ data: { token: string } }>('/auth/register', {
        method: 'POST',
        body: { ...payload, device_name: 'agronex-pwa-web' },
      });
      setStoredToken(response.data.token);
      await refreshMe();
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      if (navigator.onLine && getStoredToken()) {
        await apiRequest('/auth/logout', { method: 'POST' });
      }
    } finally {
      setStoredToken(null);
      setAuth(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        auth,
        isLoading,
        isAuthenticated: auth !== null,
        login,
        register,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

