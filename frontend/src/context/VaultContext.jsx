import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from '../api/client';

const VaultContext = createContext(null);

export function VaultProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('vault_theme') || 'dark');
  const [toasts, setToasts] = useState([]);
  const [secondsUntilLock, setSecondsUntilLock] = useState(null);

  const lastInteractionRef = useRef(Date.now());
  const timeoutMinutesRef = useRef(30);

  const pushToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync dark/light mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('vault_theme', theme);
  }, [theme]);

  const lockLocally = useCallback(
    (reasonMessage) => {
      setToken(null);
      setIsAuthenticated(false);
      setUser(null);
      setSecondsUntilLock(null);
      if (reasonMessage) {
        pushToast(reasonMessage, 'warning');
      }
    },
    [pushToast]
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      lockLocally('Vault locked due to expired or invalid session.');
    });
  }, [lockLocally]);

  const applyAuthenticatedSession = useCallback((token, userProfile) => {
    setToken(token);
    setUser(userProfile);
    setIsAuthenticated(true);
    lastInteractionRef.current = Date.now();
    timeoutMinutesRef.current = userProfile?.session_timeout_minutes || 30;
    if (userProfile?.theme) {
      setTheme(userProfile.theme);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getToken()) {
        await api.logout();
      }
    } catch {
      // ignore errors during logout
    } finally {
      lockLocally('Vault locked securely.');
    }
  }, [lockLocally]);

  // Restore active session on page refresh if token exists in sessionStorage
  useEffect(() => {
    const verifyExistingSession = async () => {
      const existing = getToken();
      if (!existing) {
        setAuthChecked(true);
        return;
      }
      try {
        const res = await api.ping();
        setUser(res.user);
        setIsAuthenticated(true);
        timeoutMinutesRef.current = res.timeout_minutes || res.user?.session_timeout_minutes || 30;
        if (res.user?.theme) setTheme(res.user.theme);
        lastInteractionRef.current = Date.now();
      } catch {
        setToken(null);
        setIsAuthenticated(false);
        setUser(null);
      } finally {
        setAuthChecked(true);
      }
    };
    verifyExistingSession();
  }, []);

  // Track user interactions & auto-lock on inactivity
  useEffect(() => {
    if (!isAuthenticated) return;
    timeoutMinutesRef.current = user?.session_timeout_minutes || 30;

    const bumpActivity = () => {
      lastInteractionRef.current = Date.now();
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, bumpActivity, { passive: true }));

    const handleVisibility = () => {
      if (document.hidden && user?.lock_on_tab_hide) {
        logout();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const countdownInterval = setInterval(() => {
      const limitMs = timeoutMinutesRef.current * 60 * 1000;
      const elapsed = Date.now() - lastInteractionRef.current;
      const remainingSec = Math.max(0, Math.ceil((limitMs - elapsed) / 1000));
      setSecondsUntilLock(remainingSec);
      if (remainingSec <= 0) {
        logout();
        pushToast('Vault automatically locked due to inactivity.', 'warning');
      }
    }, 1000);

    // Periodically sync activity with backend while user is active
    const keepAliveInterval = setInterval(() => {
      const elapsed = Date.now() - lastInteractionRef.current;
      if (elapsed < 60 * 1000) {
        api.ping().catch(() => {});
      }
    }, 45 * 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bumpActivity));
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(countdownInterval);
      clearInterval(keepAliveInterval);
    };
  }, [isAuthenticated, user, logout, pushToast]);

  const toggleTheme = useCallback(async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (isAuthenticated) {
      try {
        const res = await api.updateSettings({ theme: next });
        setUser(res.user);
      } catch {
        // local toggle already applied
      }
    }
  }, [theme, isAuthenticated]);

  const refreshUser = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await api.ping();
      setUser(res.user);
    } catch {
      // handled by 401 handler
    }
  }, [isAuthenticated]);

  return (
    <VaultContext.Provider
      value={{
        user,
        setUser,
        authChecked,
        isAuthenticated,
        theme,
        setTheme,
        toggleTheme,
        toasts,
        pushToast,
        dismissToast,
        secondsUntilLock,
        applyAuthenticatedSession,
        logout,
        refreshUser,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
