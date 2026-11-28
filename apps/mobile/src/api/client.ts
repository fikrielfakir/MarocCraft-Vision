import { AxiosError, create, InternalAxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { ApiErrorBody } from './types';

/**
 * Default API base URL, chosen at build time:
 *  - EXPO_PUBLIC_API_URL (set per EAS profile in eas.json, e.g. https://api.example.ma/api/v1)
 *  - otherwise the dev machine (Android emulator alias, Expo host IP, or localhost on web).
 * Users can override it at runtime in Profil > Serveur (stored on the device, EF-M22).
 */
function defaultBaseUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  if (Platform.OS === 'android' && !Constants.isDevice) return 'http://10.0.2.2:8000/api/v1';
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (Platform.OS !== 'web' && host) return `http://${host}:8000/api/v1`;
  return 'http://localhost:8000/api/v1';
}

export const DEFAULT_API_URL = defaultBaseUrl();

/** Accepts "192.168.1.20:8000", "https://api.x.ma" or a full ".../api/v1" and returns a clean API root. */
export function normalizeApiUrl(input: string): string {
  let url = input.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  if (!/\/api\/v\d+$/i.test(url)) url = `${url}/api/v1`;
  return url;
}

let currentUrl = DEFAULT_API_URL;
export const getApiUrl = () => currentUrl;

/** Timeouts: 15 s for reads, 20 s for a visual search (cahier EF-M12), longer for admin uploads / evaluations. */
export const TIMEOUTS = { default: 15_000, search: 20_000, upload: 60_000, evaluation: 600_000 } as const;

export const api = create({ baseURL: DEFAULT_API_URL, timeout: TIMEOUTS.default });

export function setApiUrl(url: string | null) {
  currentUrl = url ? normalizeApiUrl(url) : DEFAULT_API_URL;
  api.defaults.baseURL = currentUrl;
}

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
      ? `Serveur injoignable (${currentUrl}). Vérifiez que l'API Django est lancée ou changez l'adresse dans Profil > Serveur.`
      : 'Pas de connexion au serveur. Vérifiez votre réseau ou l’adresse dans Profil > Serveur.';
  }
  if (err?.response?.status && err.response.status >= 500) return 'Le service est momentanément indisponible.';
  return 'Une erreur est survenue.';
}

export function errorCode(error: unknown): string | undefined {
  return (error as AxiosError<ApiErrorBody>)?.response?.data?.error?.code;
}
