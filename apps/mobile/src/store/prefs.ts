import { create } from 'zustand';

import { setApiUrl } from '@/api/client';
import { ONBOARDING_KEY, prefsStorage } from '@/api/storage';

const API_URL_KEY = 'mcv.apiUrl';

interface PrefsState {
  loaded: boolean;
  onboardingDone: boolean;
  /** Server address chosen in Profil > Serveur (null = build default). */
  apiUrl: string | null;
  load: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  setServerUrl: (url: string | null) => Promise<void>;
}

/** Device preferences, loaded once before the native splash screen hides. */
export const usePrefs = create<PrefsState>((set) => ({
  loaded: false,
  onboardingDone: false,
  apiUrl: null,
  async load() {
    const [onboarding, apiUrl] = await Promise.all([prefsStorage.get(ONBOARDING_KEY), prefsStorage.get(API_URL_KEY)]);
    setApiUrl(apiUrl); // before any request is made
    set({ onboardingDone: onboarding === '1', apiUrl, loaded: true });
  },
  async completeOnboarding() {
    set({ onboardingDone: true });
    await prefsStorage.set(ONBOARDING_KEY, '1');
  },
  async setServerUrl(url) {
    setApiUrl(url);
    set({ apiUrl: url });
    if (url) await prefsStorage.set(API_URL_KEY, url);
    else await prefsStorage.del(API_URL_KEY);
  },
}));
