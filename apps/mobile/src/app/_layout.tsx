import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold } from '@expo-google-fonts/inter';
import { PlayfairDisplay_700Bold, PlayfairDisplay_700Bold_Italic } from '@expo-google-fonts/playfair-display';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { Toaster, toast } from '@/components/Toast';
import { canManageCatalog, canUseLab, isAdmin, useAuth } from '@/store/auth';
import { useGuestFavorites } from '@/store/favorites';
import { usePrefs } from '@/store/prefs';
import { colors } from '@/theme/tokens';

// Keep the native splash until fonts, session and preferences are restored (no white flash, no "Invité" flicker).
SplashScreen.preventAutoHideAsync().catch(() => undefined);


export default function RootLayout() {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000, retry: 1 } },
    // One global handler: background refetch failures surface as a toast instead of silently failing.
    queryCache: new QueryCache({
      onError: (error, query) => { if (query.state.data !== undefined) toast(errorMessage(error), 'error'); },
    }),
  }));
  const [fontsLoaded, fontError] = useFonts({
    PlayfairDisplay_700Bold, PlayfairDisplay_700Bold_Italic,
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold,
  });
  const authReady = useAuth((s) => s.ready);
  const prefsLoaded = usePrefs((s) => s.loaded);
  const hydrate = useAuth((s) => s.hydrate);
  const loadPrefs = usePrefs((s) => s.load);
  const loadGuestFavorites = useGuestFavorites((s) => s.load);

  useEffect(() => { hydrate(); loadPrefs(); loadGuestFavorites(); }, [hydrate, loadPrefs, loadGuestFavorites]);

  const ready = (fontsLoaded || !!fontError) && authReady && prefsLoaded;
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => undefined); }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <QueryClientProvider client={client}>
          <StatusBar style="dark" />
          <RootStack />
          <Toaster />
        </QueryClientProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}

function RootStack() {
  const user = useAuth((s) => s.user);
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ivory } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="login" options={{ presentation: 'modal' }} />
      {/* Role checks live here once; the server still enforces every permission. */}
      <Stack.Protected guard={isAdmin(user)}>
        <Stack.Screen name="admin/index" />
        <Stack.Screen name="admin/products" />
      </Stack.Protected>
      <Stack.Protected guard={canUseLab(user)}>
        <Stack.Screen name="admin/lab" />
      </Stack.Protected>
      <Stack.Protected guard={canManageCatalog(user)}>
        <Stack.Screen name="admin/new-product" />
      </Stack.Protected>
    </Stack>
  );
}
