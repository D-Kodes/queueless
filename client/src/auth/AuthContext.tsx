import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, refreshSession, setAccessToken, setSessionExpiredHandler } from '../lib/api';
import type { Business, User } from '../lib/types';

interface Session { user: User; business: Business; accessToken: string }
interface AuthState {
  user: User | null;
  business: Business | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: Record<string, string>) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Omit<Session, 'accessToken'> | null>(null);
  const [ready, setReady] = useState(false);
  const qc = useQueryClient();

  const apply = useCallback((s: Session) => {
    setAccessToken(s.accessToken);
    setSession({ user: s.user, business: s.business });
  }, []);

  // Silent login on page load using the httpOnly refresh cookie
  useEffect(() => {
    setSessionExpiredHandler(() => setSession(null));
    refreshSession()
      .then(async (token) => {
        if (!token) return;
        const me = await api.get('/auth/me');
        setSession(me.data);
      })
      .finally(() => setReady(true));
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user: session?.user ?? null,
      business: session?.business ?? null,
      ready,
      login: async (email, password) => apply((await api.post('/auth/login', { email, password })).data),
      register: async (data) => apply((await api.post('/auth/register', data)).data),
      logout: async () => {
        await api.post('/auth/logout').catch(() => {});
        setAccessToken(null);
        setSession(null);
        qc.clear();
      },
    }),
    [session, ready, apply, qc],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
