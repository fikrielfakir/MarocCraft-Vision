import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Secrets (auth tokens) only. Native: Keychain / Keystore via expo-secure-store.
 * Web (development preview only): localStorage, which is NOT secure storage.
 */
export const secureStorage = Platform.OS === 'web'
  ? {
      get: async (k: string) => { try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; } },
      set: async (k: string, v: string) => { try { globalThis.localStorage?.setItem(k, v); } catch { /* ignore */ } },
      del: async (k: string) => { try { globalThis.localStorage?.removeItem(k); } catch { /* ignore */ } },
    }
  : {
      get: (k: string) => SecureStore.getItemAsync(k),
      set: (k: string, v: string) => SecureStore.setItemAsync(k, v),
      del: (k: string) => SecureStore.deleteItemAsync(k),
    };

/** Non-sensitive preferences (onboarding flag, guest favourites): AsyncStorage, cleared on uninstall. */
export const prefsStorage = {
  get: async (k: string) => { try { return await AsyncStorage.getItem(k); } catch { return null; } },
  set: async (k: string, v: string) => { try { await AsyncStorage.setItem(k, v); } catch { /* ignore */ } },
  del: async (k: string) => { try { await AsyncStorage.removeItem(k); } catch { /* ignore */ } },
};

export const ONBOARDING_KEY = 'mcv.onboardingDone';
