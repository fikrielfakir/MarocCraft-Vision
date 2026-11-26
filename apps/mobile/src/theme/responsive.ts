import { useWindowDimensions } from 'react-native';

export const CONTENT_MAX_WIDTH = 720;

/**
 * Breakpoints for phones (320–480 dp) up to tablets / web.
 *  - compact: ≤ 359 (iPhone SE 1st gen, small Android)
 *  - regular: 360–599 (most phones)
 *  - wide:    ≥ 600 (tablets, landscape, desktop web)
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const compact = width < 360;
  const wide = width >= 600;
  const gutter = compact ? 14 : wide ? 28 : 20;
  const contentWidth = Math.min(width, CONTENT_MAX_WIDTH) - gutter * 2;
  const columns = width >= 900 ? 4 : wide ? 3 : 2;
  const gap = compact ? 10 : 14;
  // Fonts shrink slightly on narrow phones, grow a bit on tablets.
  const fontScale = compact ? 0.92 : wide ? 1.06 : width >= 410 ? 1.02 : 1;
  const fs = (size: number) => Math.round(size * fontScale * 10) / 10;
  const columnWidth = (cols = columns) => Math.floor((contentWidth - gap * (cols - 1)) / cols);
  return { width, height, compact, wide, gutter, contentWidth, columns, gap, fs, columnWidth };
}
