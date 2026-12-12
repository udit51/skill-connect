import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

const normalizeAuthResponse = (data) => {
  const payload = data?.data || data || {};
  const token = payload.token || data?.token;
  const user = payload.user || (payload._id ? payload : data?.user);
  return { token, user };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem('token');
    if (!storedToken) {
      clearSession();
      return null;
    }
    try {
      const res = await api.get('/auth/me');
      const fetchedUser = res.data?.user || res.data?.data?.user || res.data?.data || res.data;
      if (fetchedUser && (fetchedUser._id || fetchedUser.id || fetchedUser.email)) {
        setUser(fetchedUser);
        localStorage.setItem('user', JSON.stringify(fetchedUser));
        return fetchedUser;
      }
      return null;
    } catch {
      clearSession();
      return null;
    }
  }, [clearSession]);

  useEffect(() => {
    let mounted = true;
    const initAuth = async () => {
      if (localStorage.getItem('token')) {
        await refreshUser();
      }
      if (mounted) setLoading(false);
    };
    initAuth();

    const handleUnauthorized = () => {
      clearSession();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      mounted = false;
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, [refreshUser, clearSession]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token: newToken, user: loggedUser } = normalizeAuthResponse(res.data);
    if (newToken) {
      localStorage.setItem('token', newToken);
      setToken(newToken);
    }
    if (loggedUser) {
      localStorage.setItem('user', JSON.stringify(loggedUser));
      setUser(loggedUser);
    }
    return { token: newToken, user: loggedUser };
  };

  const register = async ({ name, email, password, bio }) => {
    const res = await api.post('/auth/register', { name, email, password, bio });
    const { token: newToken, user: createdUser } = normalizeAuthResponse(res.data);
    if (newToken) {
      localStorage.setItem('token', newToken);
      setToken(newToken);
    }
    if (createdUser) {
      localStorage.setItem('user', JSON.stringify(createdUser));
      setUser(createdUser);
    }
    return { token: newToken, user: createdUser };
  };

  const logout = async () => {
    try {
      if (localStorage.getItem('token')) {
        await api.post('/auth/logout');
      }
    } catch {
      // Ignore errors on logout (e.g. token already expired) and still clear local session
    } finally {
      clearSession();
    }
  };

  const updateProfile = async (profileData) => {
    const res = await api.put('/auth/profile', profileData);
    const updatedUser = res.data?.user || res.data?.data?.user || res.data?.data || res.data;
    if (updatedUser && (updatedUser._id || updatedUser.id || updatedUser.email)) {
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
    }
    return updatedUser;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        logout,
        refreshUser,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};
