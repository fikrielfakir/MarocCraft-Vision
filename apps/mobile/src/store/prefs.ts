import { create } from 'zustand';

import { ONBOARDING_KEY, prefsStorage } from '@/api/storage';

interface PrefsState {
  loaded: boolean;
  onboardingDone: boolean;
  load: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
}

/** Device preferences, loaded once before the native splash screen hides. */
export const usePrefs = create<PrefsState>((set) => ({
  loaded: false,
  onboardingDone: false,
  async load() {
    set({ onboardingDone: (await prefsStorage.get(ONBOARDING_KEY)) === '1', loaded: true });
  },
  async completeOnboarding() {
    set({ onboardingDone: true });
    await prefsStorage.set(ONBOARDING_KEY, '1');
  },
}));
