import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../api/client';
import { SystemConfig, UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  config: SystemConfig | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    tenantName: string;
    department: string;
  }) => Promise<void>;
  logout: () => void;
  refreshConfig: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshConfig = useCallback(async () => {
    try {
      const cfg = await api.getConfig();
      setConfig(cfg);
    } catch {
      // Backend might be waking up on free tier
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function init() {
      await refreshConfig();
      const token = getStoredToken();
      if (token) {
        try {
          const { user: me } = await api.me();
          if (mounted) setUser(me);
        } catch {
          setStoredToken(null);
          if (mounted) setUser(null);
        }
      }
      if (mounted) setLoading(false);
    }
    init();
    return () => {
      mounted = false;
    };
  }, [refreshConfig]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login(email, password);
      setStoredToken(res.token);
      setUser(res.user);
      await refreshConfig();
    },
    [refreshConfig]
  );

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
      tenantName: string;
      department: string;
    }) => {
      const res = await api.register(payload);
      setStoredToken(res.token);
      setUser(res.user);
      await refreshConfig();
    },
    [refreshConfig]
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, config, loading, login, register, logout, refreshConfig }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
