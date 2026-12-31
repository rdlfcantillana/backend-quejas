import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { toast } from 'sonner';
import { useAuthStore } from '@/stores/auth.store';
import {
  getErrorCode,
  getErrorMessage,
  PASSWORD_CHANGE_REQUIRED_CODE,
} from '@/lib/apiError';
import type { ApiResponse, AuthUser } from '@/types';

declare module 'axios' {
  export interface AxiosRequestConfig {
    /**
     * Omite el toast global de error. Lo usan los formularios que pintan el
     * mensaje del API junto al control (validación por campo).
     */
    silentError?: boolean;
    /** Evita intentar refresh en 401 (lecturas públicas/branding sin sesión). */
    skipAuthRefresh?: boolean;
  }
}

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

let refreshPromise: Promise<string> | null = null;

export async function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      // El refresh token viaja en la cookie HttpOnly ql_rt, nunca en JS/localStorage.
      const res = await axios.post<ApiResponse<{ accessToken: string; user?: AuthUser }>>(
        `${apiClient.defaults.baseURL}/auth/refresh`,
        {},
        { withCredentials: true },
      );
      const { accessToken, user } = res.data.data as {
        accessToken: string;
        user?: AuthUser;
      };
      if (user) {
        useAuthStore.getState().setAuth(user, accessToken);
      } else {
        useAuthStore.getState().setTokens(accessToken);
      }
      return accessToken;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const AUTH_NO_REFRESH =
  /(login|refresh|forgot-password|verify-reset-code|reset-password|change-password)$/;
const AUTH_NO_TOAST = /\/auth\/(login|refresh)$/;

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse>) => {
    // Petición cancelada: React Query aborta al desmontar o cambiar de filtro.
    if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
      return Promise.reject(error);
    }

    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;
    const url = originalRequest?.url || '';

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.skipAuthRefresh &&
      !AUTH_NO_REFRESH.test(url)
    ) {
      originalRequest._retry = true;
      try {
        await refreshAccessToken();
        return apiClient(originalRequest);
      } catch {
        useAuthStore.getState().clearSession();
        toast.error('Sesión expirada, inicia sesión nuevamente');
        if (window.location.pathname !== '/login') {
          window.location.replace('/login');
        }
        return Promise.reject(error);
      }
    }

    // Login y refresh muestran sus errores en su propia pantalla.
    if (AUTH_NO_TOAST.test(url)) {
      return Promise.reject(error);
    }

    if (error.config?.silentError) {
      return Promise.reject(error);
    }

    if (getErrorCode(error) === PASSWORD_CHANGE_REQUIRED_CODE) {
      return Promise.reject(error);
    }

    toast.error(getErrorMessage(error));
    return Promise.reject(error);
  },
);

export default apiClient;
