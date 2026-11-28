import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Camera, Compass, Home, LucideIcon, User, Users } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useResponsive } from '@/theme/responsive';
import { colors, fonts, shadows } from '@/theme/tokens';

const ICONS: Record<string, LucideIcon> = { home: Home, explore: Compass, scanner: Camera, artisans: Users, profile: User };
export const NAV_HEIGHT = 66;

/** Custom tab bar for the expo-router Tabs navigator (floating dark bar, raised scan button). */
export function BottomNav({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { compact, fs } = useResponsive();
  const keyboardVisible = useKeyboardState((s) => s.isVisible);
  if (keyboardVisible) return null; // never float above the keyboard
  if (state.routes[state.index]?.name === 'scanner') return null; // full-screen Lens camera

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={[styles.nav, { paddingHorizontal: compact ? 4 : 8 }]} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const selected = state.index === index;
          const Icon = ICONS[route.name] ?? Home;
          const label = descriptors[route.key].options.title ?? route.name;
          const onPress = () => { if (!selected) navigateToTab(route.key); };
          if (route.name === 'scanner') {
            return (
              <View key={route.key} style={styles.scanSlot}>
                <Pressable accessibilityRole="tab" accessibilityLabel="Recherche visuelle" accessibilityState={{ selected }}
                  onPress={onPress} style={({ pressed }) => [styles.scan, selected && styles.scanActive, pressed && styles.pressed]}>
                  <Icon size={compact ? 24 : 27} color={colors.greenDeep} strokeWidth={2.2} />
                </Pressable>
              </View>
            );
          }
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }}
              onPress={onPress} style={styles.tab}>
              <View style={[styles.tabIcon, selected && styles.tabIconActive]}>
                <Icon size={21} color={selected ? colors.greenDeep : colors.onDarkMuted} strokeWidth={selected ? 2.4 : 2} />
              </View>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2}
                style={[styles.tabLabel, { fontSize: fs(compact ? 10 : 11) }, selected && styles.tabLabelActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.ivory, alignItems: 'center', paddingHorizontal: 12, paddingTop: 6 },
  nav: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 520, height: NAV_HEIGHT, borderRadius: 26,
    backgroundColor: colors.greenDeep, ...shadows.lg },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 56 },
  tabIcon: { width: 44, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tabIconActive: { backgroundColor: colors.goldSoft },
  tabLabel: { fontFamily: fonts.sansSemibold, color: colors.onDarkMuted },
  tabLabelActive: { color: colors.white, fontFamily: fonts.sansExtrabold },
  scanSlot: { flex: 1, alignItems: 'center' },
  scan: { marginTop: -30, width: 62, height: 62, borderRadius: 31, backgroundColor: colors.gold, borderWidth: 4, borderColor: colors.ivory,
    alignItems: 'center', justifyContent: 'center', ...shadows.gold },
  scanActive: { backgroundColor: colors.goldSoft },
  pressed: { transform: [{ scale: 0.94 }] },
});
