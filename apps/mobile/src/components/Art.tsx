import { memo, useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Polygon, SvgXml } from 'react-native-svg';

import { VECTORS, VectorName } from '@/assets/vectors.generated';
import { colors } from '@/theme/tokens';

/** Renders one of the bundled SVG vectors (kit illustrations, category icons, motifs, custom art). */
export const Vector = memo(function Vector({ name, size = 120, width, height, style, label }: {
  name: VectorName; size?: number; width?: number; height?: number; style?: StyleProp<ViewStyle>; label?: string;
}) {
  return (
    <View style={style} accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}>
      <SvgXml xml={VECTORS[name]} width={width ?? size} height={height ?? size} />
    </View>
  );
});

/** Category slug / icon key -> craft pictogram from the vector kit. */
const CATEGORY_VECTOR: Record<string, VectorName> = {
  pottery: 'cat_pottery', poterie: 'cat_pottery',
  rug: 'cat_rug', tapis: 'cat_rug',
  leather: 'cat_leather', maroquinerie: 'cat_leather',
  lantern: 'cat_lantern', luminaires: 'cat_lantern',
  jewelry: 'cat_jewelry', bijoux: 'cat_jewelry',
  basket: 'cat_basket', vannerie: 'cat_basket',
};

export function CategoryIcon({ icon, size = 22 }: { icon?: string; size?: number }) {
  const name = icon ? CATEGORY_VECTOR[icon] : undefined;
  return name ? <Vector name={name} size={size} /> : null;
}

/** 16 points of an 8-point star (two rotated squares merged), centred on (cx, cy). */
function starPoints(cx: number, cy: number, r: number): string {
  const inner = r * 0.62;
  return Array.from({ length: 16 }, (_, k) => {
    const a = (Math.PI / 8) * k - Math.PI / 2;
    const rad = k % 2 === 0 ? r : inner;
    return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}

/**
 * Procedural zellige lattice (8-point stars joined by diagonal strapwork), drawn as vectors so it is
 * crisp at any size. Place it absolutely behind content: <ZelligePattern style={StyleSheet.absoluteFill} />.
 */
export const ZelligePattern = memo(function ZelligePattern({ color = colors.gold, opacity = 0.14, tile = 56, style }: {
  color?: string; opacity?: number; tile?: number; style?: StyleProp<ViewStyle>;
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - box.w) > 1 || Math.abs(height - box.h) > 1) setBox({ w: width, h: height });
  };
  const shapes = useMemo(() => {
    if (!box.w || !box.h) return null;
    const cols = Math.ceil(box.w / tile) + 1;
    const rows = Math.ceil(box.h / tile) + 1;
    const r = tile * 0.3;
    const items = [];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const cx = x * tile;
        const cy = y * tile;
        items.push(<Polygon key={`s${x}-${y}`} points={starPoints(cx, cy, r)} fill="none" stroke={color} strokeWidth={1.4} />);
        items.push(<Circle key={`d${x}-${y}`} cx={cx + tile / 2} cy={cy + tile / 2} r={2.2} fill={color} />);
        items.push(<Line key={`a${x}-${y}`} x1={cx + r * 0.62} y1={cy + r * 0.62} x2={cx + tile - r * 0.62} y2={cy + tile - r * 0.62} stroke={color} strokeWidth={1} />);
        items.push(<Line key={`b${x}-${y}`} x1={cx + tile - r * 0.62} y1={cy + r * 0.62} x2={cx + r * 0.62} y2={cy + tile - r * 0.62} stroke={color} strokeWidth={1} />);
      }
    }
    return items;
  }, [box, tile, color]);

  return (
    <View pointerEvents="none" onLayout={onLayout} style={[StyleSheet.absoluteFill, style]}
      importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {shapes ? <Svg width={box.w} height={box.h} opacity={opacity}><G>{shapes}</G></Svg> : null}
    </View>
  );
});

/** Small gold ornament used as a section divider (kit "divider_diamonds"). */
export function Ornament({ width = 160 }: { width?: number }) {
  return <Vector name="divider_diamonds" width={width} height={width / 8} style={{ alignSelf: 'center' }} />;
}
