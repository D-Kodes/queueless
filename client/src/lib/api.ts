import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

/** Access token lives only in memory (not localStorage) to limit XSS blast radius. */
let accessToken: string | null = null;
export const setAccessToken = (t: string | null) => (accessToken = t);
export const getAccessToken = () => accessToken;

export const api = axios.create({ baseURL: '/api', withCredentials: true });

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// One shared in-flight refresh so parallel 401s trigger a single /refresh call
let refreshing: Promise<string | null> | null = null;
let onSessionExpired: () => void = () => {};
export const setSessionExpiredHandler = (fn: () => void) => (onSessionExpired = fn);

export function refreshSession() {
  refreshing ??= api
    .post('/auth/refresh')
    .then((res) => {
      setAccessToken(res.data.accessToken);
      return res.data.accessToken as string;
    })
    .catch(() => null)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
  const isAuthCall = original?.url?.startsWith('/auth/');
  if (error.response?.status === 401 && original && !original._retry && !isAuthCall && accessToken) {
    original._retry = true;
    const token = await refreshSession();
    if (token) return api(original);
    setAccessToken(null);
    onSessionExpired();
  }
  return Promise.reject(error);
});

export function errorMessage(err: unknown, fallback = 'Something went wrong') {
  if (err instanceof AxiosError) {
    const data = err.response?.data as { error?: { message?: string; details?: Record<string, string[]> } } | undefined;
    const details = data?.error?.details;
    if (details && typeof details === 'object') {
      const first = Object.values(details).flat()[0];
      if (first) return String(first);
    }
    return data?.error?.message ?? fallback;
  }
  return fallback;
}
