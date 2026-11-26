import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ArrowLeft, ArrowRight, Heart, LucideIcon } from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator, Pressable, PressableProps, ScrollView, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle,
} from 'react-native';

import type { VectorName } from '@/assets/vectors.generated';
import { useResponsive } from '@/theme/responsive';
import { colors, fonts, formatMAD, radius, shadows, type } from '@/theme/tokens';

import { Vector } from './Art';

/* ------------------------------------------------------------------ text */

export function Title({ children, style, size = type.display, color = colors.text }: {
  children: React.ReactNode; style?: StyleProp<TextStyle>; size?: number; color?: string;
}) {
  const { fs } = useResponsive();
  return (
    <Text style={[{ fontFamily: fonts.serif, fontSize: fs(size), lineHeight: fs(size) * 1.18, color,
      letterSpacing: -0.3 }, style]}>{children}</Text>
  );
}

export function Body({ children, style, muted, size = type.body }: {
  children: React.ReactNode; style?: StyleProp<TextStyle>; muted?: boolean; size?: number;
}) {
  const { fs } = useResponsive();
  return (
    <Text style={[{ fontFamily: fonts.sans, fontSize: fs(size), lineHeight: fs(size) * 1.5, color: muted ? colors.muted : colors.textSoft },
      style]}>{children}</Text>
  );
}

export function Kicker({ children, color = colors.goldDeep, style }: { children: React.ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.kicker, { color }, style]}>{children}</Text>;
}

/* --------------------------------------------------------------- buttons */

type ButtonVariant = 'primary' | 'secondary' | 'gold' | 'ghost' | 'danger';
const BUTTON_PALETTE: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.green, fg: colors.white, border: colors.green },
  secondary: { bg: colors.white, fg: colors.green, border: colors.borderStrong },
  gold: { bg: colors.gold, fg: colors.greenDeep, border: colors.gold },
  ghost: { bg: 'transparent', fg: colors.green, border: 'transparent' },
  danger: { bg: colors.white, fg: colors.danger, border: colors.dangerBorder },
};

export function Button({ label, onPress, icon: Icon, trailingIcon: Trailing, variant = 'primary', size = 'lg', loading,
  disabled, style, fullWidth = true }: {
  label: string; onPress?: () => void; icon?: LucideIcon; trailingIcon?: LucideIcon; variant?: ButtonVariant;
  size?: 'md' | 'lg'; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; fullWidth?: boolean;
}) {
  const { fs } = useResponsive();
  const p = BUTTON_PALETTE[variant];
  const off = disabled || loading;
  const height = size === 'lg' ? 54 : 44;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        s.button, { minHeight: height, backgroundColor: p.bg, borderColor: p.border, paddingHorizontal: size === 'lg' ? 22 : 16 },
        !fullWidth && { alignSelf: 'flex-start' },
        variant === 'primary' && shadows.md, variant === 'gold' && shadows.gold,
        pressed && !off && { transform: [{ scale: 0.98 }], opacity: 0.94 },
        off && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={p.fg} /> : Icon ? <Icon size={size === 'lg' ? 20 : 18} color={p.fg} strokeWidth={2.2} /> : null}
      <Text numberOfLines={1} style={[s.buttonLabel, { color: p.fg, fontSize: fs(size === 'lg' ? 16 : 14) }]}>{label}</Text>
      {Trailing && !loading ? <Trailing size={18} color={p.fg} strokeWidth={2.2} /> : null}
    </Pressable>
  );
}

type IconVariant = 'surface' | 'ghost' | 'onDark' | 'solid';
export function IconButton({ icon: Icon, onPress, label, active, style, color, variant = 'surface', size = 44 }: {
  icon: LucideIcon; onPress?: () => void; label: string; active?: boolean; style?: StyleProp<ViewStyle>; color?: string;
  variant?: IconVariant; size?: number;
}) {
  const v = {
    surface: { bg: colors.white, border: colors.border, fg: colors.greenDark, shadow: shadows.sm },
    ghost: { bg: 'transparent', border: 'transparent', fg: colors.greenDark, shadow: undefined },
    onDark: { bg: colors.onDarkSurface, border: colors.onDarkBorder, fg: colors.white, shadow: undefined },
    solid: { bg: colors.green, border: colors.green, fg: colors.white, shadow: shadows.sm },
  }[variant];
  const fg = active ? colors.terracotta : color ?? v.fg;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, backgroundColor: v.bg, borderColor: v.border,
        borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, v.shadow, pressed && { transform: [{ scale: 0.94 }] }, style]}>
      <Icon size={Math.round(size * 0.45)} color={fg} fill={active ? colors.terracotta : 'transparent'} strokeWidth={2} />
    </Pressable>
  );
}

export function BackButton({ variant = 'surface' }: { variant?: IconVariant }) {
  const router = useRouter();
  return <IconButton icon={ArrowLeft} label="Retour" variant={variant}
    onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />;
}

/* ----------------------------------------------------------------- chips */

export function Chip({ label, active, onPress, icon: Icon, count, leading }: {
  label: string; active?: boolean; onPress?: () => void; icon?: LucideIcon; count?: number;
  /** Custom leading visual, e.g. a craft pictogram. */
  leading?: React.ReactNode;
}) {
  const { fs } = useResponsive();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress}
      style={({ pressed }) => [s.chip, active && s.chipActive, pressed && { opacity: 0.85 }]}>
      {leading ?? (Icon ? <Icon size={15} color={active ? colors.white : colors.green} /> : null)}
      <Text style={[s.chipLabel, { fontSize: fs(13.5) }, active && { color: colors.white }]}>{label}</Text>
      {count !== undefined ? <Text style={[s.chipCount, active && { color: colors.goldSoft }]}>{count}</Text> : null}
    </Pressable>
  );
}

/** Horizontally scrolling chip row that bleeds to the screen edges. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  const { gutter } = useResponsive();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: 8 }}>
      {children}
    </ScrollView>
  );
}

/** Horizontal carousel with edge bleed. */
export function Carousel({ children, gap = 14 }: { children: React.ReactNode; gap?: number }) {
  const { gutter } = useResponsive();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap, paddingVertical: 4 }}>
      {children}
    </ScrollView>
  );
}

/* --------------------------------------------------------------- layout */

export function SectionTitle({ title, subtitle, action, onAction }: {
  title: string; subtitle?: string; action?: string; onAction?: () => void;
}) {
  const { fs } = useResponsive();
  return (
    <View style={s.sectionRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text accessibilityRole="header" style={[s.sectionTitle, { fontSize: fs(type.h2) }]}>{title}</Text>
        {subtitle ? <Text style={s.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action && onAction ? (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={10} style={s.sectionAction}>
          <Text style={s.link}>{action}</Text>
          <ArrowRight size={15} color={colors.green} strokeWidth={2.4} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Card({ children, style, ...rest }: { children: React.ReactNode; style?: StyleProp<ViewStyle> } & PressableProps) {
  return <Pressable {...rest} style={[s.card, style as ViewStyle]}>{children}</Pressable>;
}

/** Responsive grid: 2 columns on phones, 3 on tablets, 4 on desktop web. */
export function Grid<T>({ data, renderItem, keyExtractor, columns }: {
  data: T[]; renderItem: (item: T, width: number) => React.ReactNode; keyExtractor: (item: T) => string | number; columns?: number;
}) {
  const r = useResponsive();
  const cols = columns ?? r.columns;
  const w = r.columnWidth(cols);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
      {data.map((item) => <View key={keyExtractor(item)} style={{ width: w }}>{renderItem(item, w)}</View>)}
    </View>
  );
}

/* --------------------------------------------------------------- display */

export function Avatar({ name, initials, url, size = 56, tint = colors.sand, ring }: {
  name: string; initials: string; url?: string | null; size?: number; tint?: string; ring?: boolean;
}) {
   
  const ringStyle: any = ring ? { borderWidth: 3, borderColor: colors.white, ...shadows.md } : undefined;
  if (url) {
    return <Image source={{ uri: url }} accessibilityLabel={name} contentFit="cover" contentPosition="top"
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.sand }, ringStyle]} />;
  }
  return (
    <View accessibilityLabel={name} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint,
      alignItems: 'center', justifyContent: 'center' }, ringStyle]}>
      <Text style={{ fontFamily: fonts.serif, fontSize: size * 0.34, color: colors.terracotta }}>{initials}</Text>
    </View>
  );
}

export function SimilarityBadge({ score, compact }: { score: number; compact?: boolean }) {
  const pct = Math.max(0, Math.min(100, Math.round(score * 100)));
  return (
    <View style={s.simRow} accessibilityLabel={`Similarité ${pct} %`}>
      <View style={s.simTrack}><View style={[s.simFill, { width: `${pct}%` }]} /></View>
      <Text style={s.simText}>{pct} %{compact ? '' : ' similaire'}</Text>
    </View>
  );
}

export function ProductCard({ name, price, imageUrl, onPress, favorite, onToggleFavorite, similarity, width, subtitle, rank }: {
  name: string; price: string; imageUrl: string | null; onPress: () => void; favorite?: boolean;
  onToggleFavorite?: () => void; similarity?: number; width?: number; subtitle?: string; rank?: number;
}) {
  const { fs } = useResponsive();
  return (
    // The heart is a sibling of the card button (not nested): web never renders <button> inside <button>.
    <View style={[s.productCard, width !== undefined && { width }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${formatMAD(price)}`} onPress={onPress}
        style={({ pressed }) => [pressed && { opacity: 0.92 }]}>
        <View style={s.productImageWrap}>
          {imageUrl ? <Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /> : null}
          {rank !== undefined ? <View style={s.rank}><Text style={s.rankText}>#{rank}</Text></View> : null}
        </View>
        <View style={s.productBody}>
          {subtitle ? <Text numberOfLines={1} style={s.productSubtitle}>{subtitle}</Text> : null}
          <Text numberOfLines={2} style={[s.productName, { fontSize: fs(14.5) }]}>{name}</Text>
          <Text style={[s.price, { fontSize: fs(16) }]}>{formatMAD(price)}</Text>
          {similarity !== undefined ? <SimilarityBadge score={similarity} compact /> : null}
        </View>
      </Pressable>
      {onToggleFavorite ? (
        <Pressable accessibilityRole="button" accessibilityLabel={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          onPress={onToggleFavorite} hitSlop={8} style={({ pressed }) => [s.heart, pressed && { transform: [{ scale: 0.9 }] }]}>
          <Heart size={17} color={favorite ? colors.terracotta : colors.textSoft} fill={favorite ? colors.terracotta : 'transparent'} strokeWidth={2.2} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Image tile with a dark gradient and a caption (categories, inspirations). */
export function ImageTile({ uri, label, sublabel, onPress, width, height }: {
  uri: string | null; label: string; sublabel?: string; onPress: () => void; width: number; height: number;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [s.tile, { width, height }, pressed && { transform: [{ scale: 0.98 }] }]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /> : null}
      <LinearGradient colors={['transparent', colors.scrim]} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0.35 }} end={{ x: 0, y: 1 }} />
      <View style={{ padding: 14, gap: 2 }}>
        {sublabel ? <Text style={s.tileSub}>{sublabel}</Text> : null}
        <Text numberOfLines={2} style={s.tileLabel}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function Loading({ label = 'Chargement…' }: { label?: string }) {
  return (
    <View style={s.center}>
      <View style={s.loaderRing}><ActivityIndicator size="large" color={colors.green} /></View>
      <Body muted size={type.small}>{label}</Body>
    </View>
  );
}

export function EmptyState({ icon: Icon, title, text, action, onAction, image, vector }: {
  icon?: LucideIcon; title: string; text?: string; action?: string; onAction?: () => void; image?: number;
  /** Illustration from the vector kit (preferred over a plain icon). */
  vector?: VectorName;
}) {
  return (
    <View style={[s.center, { paddingHorizontal: 8 }]}>
      {vector ? <Vector name={vector} size={176} /> : image ? <Image source={image} style={{ width: '80%', maxWidth: 280, aspectRatio: 1 }} contentFit="contain" /> : Icon ? (
        <View style={s.emptyIcon}><Icon size={30} color={colors.terracotta} /></View>
      ) : null}
      <Title size={type.h1} style={{ textAlign: 'center' }}>{title}</Title>
      {text ? <Body muted style={{ textAlign: 'center', maxWidth: 360 }}>{text}</Body> : null}
      {action && onAction ? <Button label={action} onPress={onAction} style={{ alignSelf: 'stretch', marginTop: 6 }} /> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={[s.center, { paddingHorizontal: 8 }]}>
      {/connexion|injoignable|réseau|délai|trop de temps/i.test(message) ? <Vector name="no_connection" size={150} /> : (
        <View style={[s.emptyIcon, { backgroundColor: colors.dangerSoft }]}><Text style={{ fontSize: 26, color: colors.danger }}>!</Text></View>
      )}
      <Title size={type.h2} style={{ textAlign: 'center' }}>Oups…</Title>
      <Body muted style={{ textAlign: 'center', maxWidth: 360 }}>{message}</Body>
      {onRetry ? <Button label="Réessayer" variant="secondary" onPress={onRetry} style={{ alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

export function StatCard({ icon: Icon, value, label, style, tone = 'green' }: {
  icon: LucideIcon; value: string; label: string; style?: StyleProp<ViewStyle>; tone?: 'green' | 'gold' | 'terracotta';
}) {
  const { fs } = useResponsive();
  const t = { green: [colors.greenSoft, colors.green], gold: [colors.goldTint, colors.goldDeep], terracotta: [colors.terracottaSoft, colors.terracotta] }[tone];
  return (
    <View style={[s.statCard, style]}>
      <View style={[s.statIcon, { backgroundColor: t[0] }]}><Icon size={20} color={t[1]} strokeWidth={2.2} /></View>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[s.statValue, { fontSize: fs(24) }]}>{value}</Text>
      <Text numberOfLines={2} style={s.statLabel}>{label}</Text>
    </View>
  );
}

/* ----------------------------------------------------------------- styles */

const s = StyleSheet.create({
  kicker: { fontFamily: fonts.sansExtrabold, fontSize: 11.5, letterSpacing: 1.6, textTransform: 'uppercase' },
  button: { borderRadius: radius.md, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  buttonLabel: { fontFamily: fonts.sansBold, letterSpacing: 0.1, flexShrink: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 16, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipActive: { backgroundColor: colors.green, borderColor: colors.green },
  chipLabel: { fontFamily: fonts.sansSemibold, color: colors.textSoft },
  chipCount: { fontFamily: fonts.sansBold, fontSize: 12, color: colors.muted },
  sectionRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  sectionTitle: { fontFamily: fonts.serif, color: colors.text, letterSpacing: -0.2 },
  sectionSubtitle: { fontFamily: fonts.sans, fontSize: 13, color: colors.muted },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  link: { fontFamily: fonts.sansBold, fontSize: 13.5, color: colors.green },
  card: { backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 16, ...shadows.sm },
  simRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  simTrack: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.greenSoft, overflow: 'hidden' },
  simFill: { height: 5, borderRadius: 3, backgroundColor: colors.green },
  simText: { fontFamily: fonts.sansExtrabold, fontSize: 11.5, color: colors.green },
  productCard: { backgroundColor: colors.white, borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, ...shadows.sm },
  productImageWrap: { aspectRatio: 1, backgroundColor: colors.sand },
  productBody: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 4 },
  productSubtitle: { fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 0.8, color: colors.goldDeep, textTransform: 'uppercase' },
  productName: { fontFamily: fonts.sansBold, color: colors.text, lineHeight: 19, minHeight: 38 },
  price: { fontFamily: fonts.sansExtrabold, color: colors.green },
  heart: { position: 'absolute', top: 10, right: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.glass,
    alignItems: 'center', justifyContent: 'center', ...shadows.sm },
  rank: { position: 'absolute', top: 10, left: 10, backgroundColor: colors.greenDark, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  rankText: { fontFamily: fonts.sansExtrabold, fontSize: 11.5, color: colors.goldSoft },
  tile: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.sand, justifyContent: 'flex-end', ...shadows.sm },
  tileSub: { fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 1.2, color: colors.goldSoft, textTransform: 'uppercase' },
  tileLabel: { fontFamily: fonts.serif, fontSize: 17, color: colors.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 40 },
  loaderRing: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', ...shadows.md },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.terracottaSoft, alignItems: 'center', justifyContent: 'center' },
  statCard: { flex: 1, minHeight: 116, backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border,
    padding: 14, gap: 6, ...shadows.sm },
  statIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontFamily: fonts.sansExtrabold, color: colors.text, letterSpacing: -0.5 },
  statLabel: { fontFamily: fonts.sans, fontSize: 12.5, color: colors.muted },
});
