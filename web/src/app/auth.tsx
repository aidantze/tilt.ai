import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/** Fake login for the prototype: no server, no password check. The flag lives in
 * sessionStorage so it survives navigation and reloads in the same tab only. */
export interface User { name: string; email: string }
interface AuthState {
  user: User | null;
  isLoggedIn: boolean;
  login: (email: string, name?: string) => void;
  logout: () => void;
}

const KEY = 'tilt-auth';
const AuthContext = createContext<AuthState | null>(null);

function readUser(): User | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(readUser);
  const login = useCallback((email: string, name?: string) => {
    const u = { email, name: name || email.split('@')[0] || 'Demo user' };
    sessionStorage.setItem(KEY, JSON.stringify(u));
    setUser(u);
  }, []);
  const logout = useCallback(() => {
    sessionStorage.removeItem(KEY);
    setUser(null);
  }, []);
  const value = useMemo(() => ({ user, isLoggedIn: user !== null, login, logout }), [user, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
