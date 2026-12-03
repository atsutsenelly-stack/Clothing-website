import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { api, clearTokens, hasStoredSession, restoreSession, saveTokens, setSessionExpiredHandler, storedRefreshToken, type Tokens } from "@/lib/api";
import type { User } from "@/lib/types";

type AuthState = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: { email: string; password: string; first_name: string; last_name: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);
type AuthOut = Tokens & { user: User };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
    (async () => {
      try {
        if ((await hasStoredSession()) && (await restoreSession())) setUser(await api<User>("/me"));
      } catch {
        /* stay signed out */
      } finally {
        setLoading(false);
      }
    })();
    return () => setSessionExpiredHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const out = await api<AuthOut>("/auth/login", { method: "POST", body: { email, password }, auth: false });
    await saveTokens(out);
    setUser(out.user);
  }, []);

  const register = useCallback(async (data: { email: string; password: string; first_name: string; last_name: string }) => {
    const out = await api<AuthOut>("/auth/register", { method: "POST", body: data, auth: false });
    await saveTokens(out);
    setUser(out.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      const refresh_token = await storedRefreshToken();
      if (refresh_token) await api("/auth/logout", { method: "POST", body: { refresh_token } });
    } catch {
      /* sign out locally even if offline */
    }
    await clearTokens();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => setUser(await api<User>("/me")), []);

  const value = useMemo(() => ({ user, loading, login, register, logout, refreshUser }), [user, loading, login, register, logout, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
