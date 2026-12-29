import { useCallback, useEffect, useState } from 'react';
import { evenoApi, getAuthToken, setAuthToken } from '../services/api.js';

const SESSION_KEY = 'eveno-auth-session-v3';
const LEGACY_KEYS = [
  'eveno-app-state-v1',
  'eveno-app-state-v2',
  'eveno-app-state-v3',
  'eveno-auth-users-v1',
  'eveno-auth-users-v2',
  'eveno-auth-session-v1',
  'eveno-auth-session-v2',
  'eveno-settings-v1',
];

function clearLegacyAndSessionStorage() {
  try {
    setAuthToken('');
    window.localStorage.removeItem(SESSION_KEY);
    for (const key of LEGACY_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

function loadSession() {
  try {
    const token = getAuthToken();
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!token || !raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function useAuth() {
  const [user, setUser] = useState(loadSession);
  const [checking, setChecking] = useState(() => Boolean(getAuthToken()));

  useEffect(() => {
    try {
      if (user) {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [user]);

  // Verify existing token with backend on mount
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setChecking(false);
      return;
    }

    let cancelled = false;
    evenoApi
      .getMe()
      .then((res) => {
        if (!cancelled && res?.data?.user) {
          setUser(res.data.user);
        }
      })
      .catch((err) => {
        if (!cancelled && (err.status === 401 || err.status === 403)) {
          clearLegacyAndSessionStorage();
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async ({ email, password }) => {
    try {
      const res = await evenoApi.login({ email, password });
      setAuthToken(res.data.token);
      setUser(res.data.user);
      return { ok: true, user: res.data.user };
    } catch (err) {
      return { ok: false, error: err.message || 'Sign in failed.' };
    }
  }, []);

  const signup = useCallback(async ({ name, email, password }) => {
    try {
      const res = await evenoApi.signup({ name, email, password });
      setAuthToken(res.data.token);
      setUser(res.data.user);
      return { ok: true, user: res.data.user };
    } catch (err) {
      return { ok: false, error: err.message || 'Sign up failed.' };
    }
  }, []);

  const signInWithGoogle = useCallback(async (credential) => {
    try {
      const res = await evenoApi.googleAuth(credential);
      setAuthToken(res.data.token);
      setUser(res.data.user);
      return { ok: true, user: res.data.user };
    } catch (err) {
      return { ok: false, error: err.message || 'Google Sign-In failed.' };
    }
  }, []);

  const logout = useCallback(() => {
    clearLegacyAndSessionStorage();
    setUser(null);
  }, []);

  return {
    user,
    checking,
    login,
    signup,
    signInWithGoogle,
    logout,
  };
}
