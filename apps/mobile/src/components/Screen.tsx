import React, { useState } from 'react';
import { Platform, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CONTENT_MAX_WIDTH, useResponsive } from '@/theme/responsive';
import { colors, fonts, type } from '@/theme/tokens';

import { BackButton } from './ui';

/**
 * The one page shell: safe area, fixed top bar (back / title / action), optional large title,
 * keyboard-aware scrolling (focused inputs stay visible), and an optional sticky footer that
 * rides above the keyboard. Tab screens pass `tab` (the tab bar then owns the bottom inset).
 *
 * variant "large": big left-aligned title under the bar (main sections).
 * variant "center": compact centred title in the bar (detail pages).
 */
export function Screen({ title, subtitle, right, back = true, tab, children, scroll = true, onRefresh, refreshing,
  overlay, footer, contentStyle, variant = 'center' }: {
  title?: string; subtitle?: string; right?: React.ReactNode; back?: boolean; tab?: boolean; children: React.ReactNode;
  scroll?: boolean; onRefresh?: () => void; refreshing?: boolean;
  /** Absolutely positioned layers such as bottom sheets / modals. */
  overlay?: React.ReactNode;
  /** Primary action pinned to the bottom, kept above the keyboard. */
  footer?: React.ReactNode;
  contentStyle?: object; variant?: 'center' | 'large';
}) {
  const insets = useSafeAreaInsets();
  const { gutter, fs, wide } = useResponsive();
  const [scrolled, setScrolled] = useState(false);
  const bottomInset = tab ? 0 : insets.bottom;

  const showBar = back || right || (title && variant === 'center');
  const bar = showBar ? (
    <View style={[styles.bar, { paddingHorizontal: gutter }, scrolled && styles.barScrolled]}>
      <View style={styles.barInner}>
        <View style={styles.side}>{back ? <BackButton /> : null}</View>
        {title && (variant === 'center' || scrolled) ? (
          <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.3}
            style={[styles.barTitle, { fontSize: fs(variant === 'center' ? 19 : 17) }]}>{title}</Text>
        ) : <View style={{ flex: 1 }} />}
        <View style={[styles.side, { alignItems: 'flex-end' }]}>{right}</View>
      </View>
    </View>
  ) : null;

  const intro = (variant === 'large' && title) || subtitle ? (
    <View style={{ gap: 6, marginTop: variant === 'large' ? 4 : 0 }}>
      {variant === 'large' && title ? (
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.3}
          style={[styles.largeTitle, { fontSize: fs(wide ? 34 : type.display) }]}>{title}</Text>
      ) : null}
      {subtitle ? (
        <Text style={[styles.subtitle, { fontSize: fs(14.5) }, variant === 'center' && { textAlign: 'center' }]}>{subtitle}</Text>
      ) : null}
    </View>
  ) : null;

  const content = [styles.content, { paddingHorizontal: gutter, paddingBottom: (footer ? 16 : 28) + (footer ? 0 : bottomInset) },
    contentStyle];

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      {bar}
      {scroll ? (
        <KeyboardAwareScrollView bottomOffset={footer ? 96 : 24} keyboardShouldPersistTaps="handled"
          contentContainerStyle={content} scrollEventThrottle={32}
          onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 24)}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.green} /> : undefined}>
          {intro}
          {children}
        </KeyboardAwareScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          {intro ? <View style={[styles.content, { paddingHorizontal: gutter, paddingBottom: 0 }]}>{intro}</View> : null}
          {children}
        </View>
      )}
      {footer ? (
        <KeyboardStickyView offset={{ opened: bottomInset }}>
          <View style={[styles.footer, { paddingHorizontal: gutter, paddingBottom: 12 + bottomInset }]}>
            <View style={styles.footerInner}>{footer}</View>
          </View>
        </KeyboardStickyView>
      ) : null}
      {overlay}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory },
  bar: { paddingVertical: 8, backgroundColor: colors.ivory, zIndex: 2, borderBottomWidth: 1, borderColor: 'transparent' },
  barScrolled: { borderColor: colors.border, ...Platform.select({ web: { boxShadow: '0 4px 14px rgba(23,35,31,0.05)' } as object, default: {} }) },
  barInner: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  side: { minWidth: 44 },
  barTitle: { flex: 1, textAlign: 'center', fontFamily: fonts.serif, color: colors.greenDark, letterSpacing: -0.2 },
  largeTitle: { fontFamily: fonts.serif, color: colors.greenDark, letterSpacing: -0.5, lineHeight: 40 },
  subtitle: { fontFamily: fonts.sans, color: colors.muted, lineHeight: 21 },
  content: { paddingTop: 8, gap: 20, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  footer: { paddingTop: 12, backgroundColor: colors.ivory, borderTopWidth: 1, borderColor: colors.border },
  footerInner: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
});
