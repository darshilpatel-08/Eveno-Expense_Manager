import { useCallback, useEffect, useState } from 'react';
import { makeId } from './constants.js';

const USERS_KEY = 'eveno-auth-users-v2';
const SESSION_KEY = 'eveno-auth-session-v2';

const DEFAULT_USERS = [];

function loadUsers() {
  try {
    const raw = window.localStorage.getItem(USERS_KEY);
    if (!raw) return DEFAULT_USERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_USERS;
  } catch {
    return DEFAULT_USERS;
  }
}

function loadSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function useAuth() {
  const [users, setUsers] = useState(loadUsers);
  const [user, setUser] = useState(loadSession);

  useEffect(() => {
    try {
      window.localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch {
      // Ignore storage errors
    }
  }, [users]);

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

  const login = useCallback(
    ({ email, password }) => {
      const cleanEmail = email.trim().toLowerCase();
      const found = users.find((u) => u.email.toLowerCase() === cleanEmail);
      if (!found) {
        return { ok: false, error: 'No account found with that email.' };
      }
      if (found.password !== password) {
        return { ok: false, error: 'Incorrect password. Please try again.' };
      }
      const sessionUser = {
        id: found.id,
        name: found.name,
        email: found.email,
        provider: found.provider,
      };
      setUser(sessionUser);
      return { ok: true, user: sessionUser };
    },
    [users],
  );

  const signup = useCallback(
    ({ name, email, password }) => {
      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanName) return { ok: false, error: 'Please enter your full name.' };
      if (!cleanEmail) return { ok: false, error: 'Please enter a valid email.' };
      if (password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }
      if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
        return { ok: false, error: 'An account with this email already exists.' };
      }
      const newUser = {
        id: makeId('user'),
        name: cleanName,
        email: cleanEmail,
        password,
        provider: 'email',
      };
      setUsers((prev) => [...prev, newUser]);
      const sessionUser = {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        provider: 'email',
      };
      setUser(sessionUser);
      return { ok: true, user: sessionUser };
    },
    [users],
  );

  const signInWithGoogle = useCallback(
    ({ name, email, picture = '' } = {}) => {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail) {
        return { ok: false, error: 'Google account did not return an email address.' };
      }
      const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);
      const targetUser = existing || {
        id: makeId('user'),
        name: String(name || '').trim() || cleanEmail.split('@')[0],
        email: cleanEmail,
        picture: String(picture || ''),
        password: '',
        provider: 'google',
      };
      if (!existing) {
        setUsers((prev) => [...prev, targetUser]);
      }
      const sessionUser = {
        id: targetUser.id,
        name: targetUser.name,
        email: targetUser.email,
        picture: String(picture || targetUser.picture || ''),
        provider: 'google',
      };
      setUser(sessionUser);
      return { ok: true, user: sessionUser };
    },
    [users],
  );

  const logout = useCallback(() => {
    setUser(null);
  }, []);

  return {
    user,
    users,
    login,
    signup,
    signInWithGoogle,
    logout,
  };
}
