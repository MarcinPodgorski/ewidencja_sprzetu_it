import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AppUserRole } from 'shared';
import { api } from '../lib/api';

export interface CurrentUser {
  id: number;
  imie: string;
  nazwisko: string;
  login: string;
  rola: AppUserRole;
  /** Czy konto ma włączone logowanie dwuskładnikowe. */
  ma2fa: boolean;
}

/** Po poprawnym haśle: zalogowano albo potrzebny jeszcze kod 2FA (token = przepustka do drugiego kroku). */
export type WynikLogowania = { wymaga2fa: false } | { wymaga2fa: true; tokenLogowania: string };

interface AuthContextValue {
  user: CurrentUser | null;
  loading: boolean;
  login: (login: string, haslo: string) => Promise<WynikLogowania>;
  zaloguj2fa: (tokenLogowania: string, kod: string) => Promise<void>;
  odswiezUzytkownika: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<{ user: CurrentUser }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(loginValue: string, haslo: string) {
    const res = await api.post<{ user: CurrentUser } | { wymaga2fa: true; tokenLogowania: string }>('/auth/login', {
      login: loginValue,
      haslo,
    });
    if ('wymaga2fa' in res) return res;
    setUser(res.user);
    return { wymaga2fa: false } as const;
  }

  async function zaloguj2fa(tokenLogowania: string, kod: string) {
    const res = await api.post<{ user: CurrentUser }>('/auth/login/2fa', { tokenLogowania, kod });
    setUser(res.user);
  }

  async function odswiezUzytkownika() {
    const res = await api.get<{ user: CurrentUser }>('/auth/me');
    setUser(res.user);
  }

  async function logout() {
    await api.post('/auth/logout');
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, loading, login, zaloguj2fa, odswiezUzytkownika, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth musi być używane wewnątrz <AuthProvider>');
  }
  return ctx;
}
