import { AxiosError, create, InternalAxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { ApiErrorBody } from './types';

/**
 * API base URL. Set EXPO_PUBLIC_API_URL (see .env.example). On a physical phone
 * use your computer's LAN address, not localhost.
 */
function defaultBaseUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  if (Platform.OS === 'android' && !Constants.isDevice) return 'http://10.0.2.2:8000/api/v1';
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (Platform.OS !== 'web' && host) return `http://${host}:8000/api/v1`;
  return 'http://localhost:8000/api/v1';
}

export const API_URL = defaultBaseUrl();

/** Default timeout for normal reads/writes; uploads and evaluations pass their own longer timeout. */
export const TIMEOUTS = { default: 15_000, upload: 60_000, evaluation: 600_000 } as const;

export const api = create({ baseURL: API_URL, timeout: TIMEOUTS.default });

type TokenHooks = {
  getAccess: () => string | null;
  refresh: () => Promise<string | null>;
  onAuthFailure: () => void;
};
let hooks: TokenHooks | null = null;
export const registerTokenHooks = (h: TokenHooks) => { hooks = h; };

api.interceptors.request.use((config) => {
  const token = hooks?.getAccess();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

let refreshing: Promise<string | null> | null = null;
api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
  const isAuthCall = original?.url?.includes('/auth/');
  if (error.response?.status === 401 && original && !original._retried && !isAuthCall && hooks) {
    original._retried = true;
    refreshing = refreshing ?? hooks.refresh().finally(() => { refreshing = null; });
    let token: string | null;
    try {
      token = await refreshing;
    } catch {
      return Promise.reject(error); // offline during refresh: keep the session
    }
    if (token) {
      original.headers.set('Authorization', `Bearer ${token}`);
      return api(original);
    }
    hooks.onAuthFailure();
  }
  return Promise.reject(error);
});

/** Human readable French message from any API / network error. */
export function errorMessage(error: unknown): string {
  const err = error as AxiosError<ApiErrorBody>;
  if (err?.response?.data?.error?.message) return err.response.data.error.message;
  if (err?.code === 'ECONNABORTED') return 'Le serveur met trop de temps à répondre. Réessayez dans un instant.';
  if (err?.code === 'ERR_CANCELED') return 'Requête annulée.';
  if (err?.isAxiosError && !err.response) {
    return __DEV__
      ? `Serveur injoignable (${API_URL}). Vérifiez que l'API Django est lancée.`
      : 'Pas de connexion. Vérifiez votre réseau.';
  }
  if (err?.response?.status && err.response.status >= 500) return 'Le service est momentanément indisponible.';
  return 'Une erreur est survenue.';
}

export function errorCode(error: unknown): string | undefined {
  return (error as AxiosError<ApiErrorBody>)?.response?.data?.error?.code;
}
