import { CheckCircle2, Info, TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { colors, fonts, radius, shadows } from '@/theme/tokens';

type Tone = 'success' | 'error' | 'info';
interface ToastState { message: string | null; tone: Tone; id: number; show: (m: string, t?: Tone) => void; hide: () => void }

const useToastStore = create<ToastState>((set) => ({
  message: null, tone: 'info', id: 0,
  show: (message, tone = 'info') => set((s) => ({ message, tone, id: s.id + 1 })),
  hide: () => set({ message: null }),
}));

/** Show a short confirmation / error after an action. Callable from anywhere (hooks, stores, query cache). */
export const toast = (message: string, tone: Tone = 'info') => useToastStore.getState().show(message, tone);

const TONES = {
  success: { icon: CheckCircle2, color: colors.green },
  error: { icon: TriangleAlert, color: colors.danger },
  info: { icon: Info, color: colors.goldDeep },
};

export function Toaster() {
  const { message, tone, id, hide } = useToastStore();
  const insets = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!message) return;
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
    const timer = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => hide());
    }, 2800);
    return () => clearTimeout(timer);
  }, [id, message, anim, hide]);

  if (!message) return null;
  const { icon: Icon, color } = TONES[tone];
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + 8 }]}>
      <Animated.View accessibilityLiveRegion="polite" accessibilityRole="alert"
        style={[styles.toast, { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] }]}>
        <Icon size={20} color={color} />
        <Text style={styles.text} numberOfLines={3}>{message}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 100 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 480, backgroundColor: colors.white, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, paddingVertical: 12, ...shadows.lg },
  text: { flexShrink: 1, fontFamily: fonts.sansSemibold, fontSize: 14, color: colors.text },
});
