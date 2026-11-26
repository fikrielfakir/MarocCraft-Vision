import { useEffect, useState } from 'react';
import { Animated, DimensionValue, StyleProp, View, ViewStyle } from 'react-native';

import { useResponsive } from '@/theme/responsive';
import { colors, radius } from '@/theme/tokens';

/** Pulsing placeholder block. Loading states show the shape of the content instead of a spinner. */
export function Skeleton({ width = '100%', height = 16, rounded = radius.sm, style }: {
  width?: DimensionValue; height?: DimensionValue; rounded?: number; style?: StyleProp<ViewStyle>;
}) {
  const [pulse] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[{ width, height, borderRadius: rounded, backgroundColor: colors.sand, opacity: pulse }, style]} />;
}

export function ProductCardSkeleton({ width }: { width?: number }) {
  return (
    <View style={{ width, backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
      <Skeleton height={undefined} rounded={0} style={{ aspectRatio: 1, height: undefined }} />
      <View style={{ padding: 12, gap: 8 }}>
        <Skeleton width="40%" height={10} />
        <Skeleton width="85%" height={14} />
        <Skeleton width="50%" height={16} />
      </View>
    </View>
  );
}

/** Grid of card skeletons matching the responsive product grid. */
export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  const r = useResponsive();
  const w = r.columnWidth();
  return (
    <View accessibilityLabel="Chargement" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
      {Array.from({ length: count }, (_, i) => <ProductCardSkeleton key={i} width={w} />)}
    </View>
  );
}

export function ListRowSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Chargement" style={{ gap: 12 }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.white,
          borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 14 }}>
          <Skeleton width={60} height={60} rounded={30} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="60%" height={14} />
            <Skeleton width="80%" height={11} />
            <Skeleton width="40%" height={11} />
          </View>
        </View>
      ))}
    </View>
  );
}
