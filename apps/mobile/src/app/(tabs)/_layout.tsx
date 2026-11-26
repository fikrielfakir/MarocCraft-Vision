import { Tabs } from 'expo-router/js-tabs';

import { BottomNav } from '@/components/BottomNav';

/** Home is the group's default screen (used by deep links and by Stack.Protected redirects). */
export const unstable_settings = { anchor: 'home' };

/** Real tab navigator: each tab keeps its own state and scroll position; Android back leaves the app from a tab. */
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarHideOnKeyboard: true }} backBehavior="initialRoute"
      tabBar={(props) => <BottomNav {...props} />}>
      <Tabs.Screen name="home" options={{ title: 'Accueil' }} />
      <Tabs.Screen name="explore" options={{ title: 'Explorer' }} />
      <Tabs.Screen name="scanner" options={{ title: 'Scanner' }} />
      <Tabs.Screen name="artisans" options={{ title: 'Artisans' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil' }} />
    </Tabs>
  );
}
