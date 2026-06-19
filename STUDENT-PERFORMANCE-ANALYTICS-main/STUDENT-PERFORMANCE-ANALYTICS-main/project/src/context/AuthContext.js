import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { login as apiLogin, register as apiRegister, getMe } from '../services/api';

const AuthContext = createContext(null);

const parseJwt = (token) => {
  try {
    return JSON.parse(atob(token.split('.')[1]));
  } catch (e) {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const logoutTimerRef = useRef(null);

  const logout = () => {
    localStorage.removeItem('school_tracker_token');
    setUser(null);
    if (logoutTimerRef.current) {
      clearTimeout(logoutTimerRef.current);
      logoutTimerRef.current = null;
    }
    window.location.href = '/login?expired=true';
  };

  const setupAutoLogout = (token) => {
    if (logoutTimerRef.current) {
      clearTimeout(logoutTimerRef.current);
    }

    const payload = parseJwt(token);
    if (!payload || !payload.exp) return;

    const expiryTime = payload.exp * 1000; // convert to ms
    const currentTime = Date.now();
    const timeUntilExpiry = expiryTime - currentTime;

    if (timeUntilExpiry <= 0) {
      logout();
    } else {
      logoutTimerRef.current = setTimeout(() => {
        console.warn('Session expired. Logging out.');
        logout();
      }, timeUntilExpiry);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('school_tracker_token');
    if (token) {
      setupAutoLogout(token);
      getMe()
        .then(({ data }) => {
          setUser(data.user);
        })
        .catch(() => {
          localStorage.removeItem('school_tracker_token');
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }

    return () => {
      if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    };
  }, []);

  const loginUser = async (email, password) => {
    const { data } = await apiLogin({ email, password });
    localStorage.setItem('school_tracker_token', data.token);
    setUser(data.user);
    setupAutoLogout(data.token);
    return data;
  };

  const registerUser = async (registrationData) => {
    const { data } = await apiRegister(registrationData);
    localStorage.setItem('school_tracker_token', data.token);
    setUser(data.user);
    setupAutoLogout(data.token);
    return data;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login: loginUser, register: registerUser, logout, refreshUser: async () => {
      const { data } = await getMe();
      setUser(data.user);
    } }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
