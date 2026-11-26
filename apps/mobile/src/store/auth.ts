import type { AxiosError } from 'axios';
import { create } from 'zustand';

import { registerTokenHooks } from '@/api/client';
import { Api } from '@/api/endpoints';
import { secureStorage } from '@/api/storage';
import type { AuthResponse, User } from '@/api/types';

const ACCESS = 'mcv.access';
const REFRESH = 'mcv.refresh';
const USER = 'mcv.user';

interface AuthState {
  user: User | null;
  access: string | null;
  refresh: string | null;
  ready: boolean;
  hydrate: () => Promise<void>;
  setSession: (r: AuthResponse) => Promise<void>;
  logout: () => Promise<void>;
  reloadUser: () => Promise<void>;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  access: null,
  refresh: null,
  ready: false,

  async hydrate() {
    const [access, refresh, cached] = await Promise.all([
      secureStorage.get(ACCESS), secureStorage.get(REFRESH), secureStorage.get(USER),
    ]);
    let user: User | null = null;
    try { user = cached ? (JSON.parse(cached) as User) : null; } catch { user = null; }
    // Restore the cached profile immediately so the UI is correct even offline.
    set({ access, refresh, user: access || refresh ? user : null });
    if (access || refresh) {
      // Validate in the background; only a real 401 ends the session (handled by the refresh interceptor).
      get().reloadUser().catch((e: AxiosError) => {
        if (e?.response?.status === 401) get().logout();
      });
    }
    set({ ready: true });
  },

  async setSession({ access, refresh, user }) {
    await Promise.all([secureStorage.set(ACCESS, access), secureStorage.set(REFRESH, refresh),
      secureStorage.set(USER, JSON.stringify(user))]);
    set({ access, refresh, user });
  },

  async logout() {
    const { refresh } = get();
    if (refresh) Api.logout(refresh).catch(() => undefined);
    await Promise.all([secureStorage.del(ACCESS), secureStorage.del(REFRESH), secureStorage.del(USER)]);
    set({ access: null, refresh: null, user: null });
  },

  async reloadUser() {
    if (!get().access && !get().refresh) return;
    const user = await Api.me();
    set({ user });
    await secureStorage.set(USER, JSON.stringify(user));
  },
}));

registerTokenHooks({
  getAccess: () => useAuth.getState().access,
  refresh: async () => {
    const { refresh } = useAuth.getState();
    if (!refresh) return null;
    try {
      const data = await Api.refresh(refresh);
      const next = data.refresh ?? refresh;
      await Promise.all([secureStorage.set(ACCESS, data.access), secureStorage.set(REFRESH, next)]);
      useAuth.setState({ access: data.access, refresh: next });
      return data.access;
    } catch (e) {
      // Offline / server down: keep the session and let the original request fail normally.
      if (!(e as AxiosError)?.response) throw e;
      return null; // refresh token rejected -> session really ended
    }
  },
  onAuthFailure: () => { useAuth.getState().logout(); },
});

export const isAdmin = (u: User | null) => u?.role === 'admin';
export const canUseLab = (u: User | null) => u?.role === 'admin' || u?.role === 'researcher';
export const canManageCatalog = (u: User | null) => u?.role === 'admin' || u?.role === 'artisan';
