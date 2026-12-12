import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const getSocketBaseUrl = () => {
  return API_URL.replace(/\/api\/?$/, '') || 'http://localhost:5000';
};

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach JWT token from localStorage
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: handle 401 (expired or blacklisted tokens)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const requestUrl = error.config?.url || '';
      const isAuthEndpoint =
        requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

      if (!isAuthEndpoint) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.dispatchEvent(
          new CustomEvent('auth:unauthorized', {
            detail: {
              message: error.response?.data?.message || 'Session expired. Please log in again.',
            },
          })
        );
      }
    }
    return Promise.reject(error);
  }
);

export const extractErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  const data = error?.response?.data;
  if (data) {
    if (Array.isArray(data.errors) && data.errors.length > 0) {
      const firstErr = data.errors[0];
      if (typeof firstErr === 'string') return firstErr;
      if (firstErr?.msg) return firstErr.msg;
      if (firstErr?.message) return firstErr.message;
    }
    if (data.message) return data.message;
  }
  if (error?.message) return error.message;
  return fallback;
};

export default api;
