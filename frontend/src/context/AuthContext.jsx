import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';

const AuthContext = createContext(null);
const STORAGE_KEY = 'krikbuzz.auth';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; }
  });
  const [checking, setChecking] = useState(Boolean(session?.token));

  useEffect(() => {
    let active = true;
    if (!session?.token) {
      setChecking(false);
      return () => { active = false; };
    }
    api('/auth/me', { token: session.token })
      .then((user) => {
        if (active) {
          const currentUser = user?.user || user;
          const next = { ...session, user: { ...currentUser, name: currentUser.name || currentUser.displayName } };
          setSession(next);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
      })
      .catch(() => {
        if (active) {
          setSession(null);
          localStorage.removeItem(STORAGE_KEY);
        }
      })
      .finally(() => active && setChecking(false));
    return () => { active = false; };
  }, []);

  const authenticate = useCallback(async (endpoint, credentials) => {
    const result = await api(endpoint, { method: 'POST', body: credentials });
    const currentUser = result.user || result;
    const next = {
      token: result.token || result.accessToken,
      user: { ...currentUser, name: currentUser.name || currentUser.displayName },
    };
    if (!next.token) throw new Error('The server response did not include an access token.');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSession(next);
    return next;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
  }, []);

  const value = useMemo(() => ({
    user: session?.user || null,
    token: session?.token || null,
    checking,
    authenticate,
    logout,
  }), [session, checking, authenticate, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within AuthProvider');
  return value;
}
