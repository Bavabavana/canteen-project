import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../lib/api';
import type { SetupStatus, User } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  setupStatus: SetupStatus | null;
  loadingSetup: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: {
    name: string;
    email: string;
    phone: string;
    rollNumber: string;
    password: string;
  }) => Promise<User>;
  claimAdmin: (input: {
    name: string;
    email: string;
    password: string;
  }) => Promise<User>;
  logout: () => void;
  refreshSetupStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Session token kept strictly in React memory (never persisted in localStorage)
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [loadingSetup, setLoadingSetup] = useState(true);

  const refreshSetupStatus = useCallback(async () => {
    try {
      const status = await api.getSetupStatus();
      setSetupStatus(status);
    } catch {
      setSetupStatus({
        adminSetupRequired: false,
        envAdminConfigured: false,
        razorpayConfigured: false,
      });
    } finally {
      setLoadingSetup(false);
    }
  }, []);

  useEffect(() => {
    void refreshSetupStatus();
  }, [refreshSetupStatus]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email, password });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (input: {
      name: string;
      email: string;
      phone: string;
      rollNumber: string;
      password: string;
    }) => {
      const res = await api.register(input);
      setToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const claimAdmin = useCallback(
    async (input: { name: string; email: string; password: string }) => {
      const res = await api.claimAdmin(input);
      setToken(res.token);
      setUser(res.user);
      await refreshSetupStatus();
      return res.user;
    },
    [refreshSetupStatus]
  );

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        setupStatus,
        loadingSetup,
        login,
        register,
        claimAdmin,
        logout,
        refreshSetupStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
