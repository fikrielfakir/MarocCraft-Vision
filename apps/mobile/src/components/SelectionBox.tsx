import { useEffect, useRef, useState } from 'react';
import { PanResponder, PanResponderInstance, StyleSheet, View } from 'react-native';

import type { Rect } from './imageTools';

const MIN = 64;
const HANDLE = 44; // >= 44 pt touch target for each corner

type Corner = 'tl' | 'tr' | 'bl' | 'br' | 'move';

/**
 * Google-Lens-like adjustable selection over an image displayed with contentFit="contain".
 * `bounds` is the displayed image rectangle inside the container; `onChange` fires on release
 * with the selection in container coordinates.
 */
/** Default selection: the central 70 % of the photo (where people aim), also used by the first search. */
export const DEFAULT_MARGIN = 0.15;

export function SelectionBox({ bounds, onChange }: { bounds: Rect; onChange: (r: Rect) => void }) {
  const initial = (): Rect => ({
    x: bounds.x + bounds.width * DEFAULT_MARGIN, y: bounds.y + bounds.height * DEFAULT_MARGIN,
    width: bounds.width * (1 - 2 * DEFAULT_MARGIN), height: bounds.height * (1 - 2 * DEFAULT_MARGIN),
  });
  const [box, setBox] = useState<Rect>(initial);
  const boxRef = useRef(box);
  const start = useRef(box);

  // New image / new layout: reset the selection.
  const key = `${Math.round(bounds.x)}-${Math.round(bounds.y)}-${Math.round(bounds.width)}-${Math.round(bounds.height)}`;
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    const next = initial();
    setBox(next);
  }
  useEffect(() => { boxRef.current = box; }, [box]);

  const clamp = (r: Rect): Rect => {
    const width = Math.max(MIN, Math.min(r.width, bounds.width));
    const height = Math.max(MIN, Math.min(r.height, bounds.height));
    const x = Math.min(Math.max(r.x, bounds.x), bounds.x + bounds.width - width);
    const y = Math.min(Math.max(r.y, bounds.y), bounds.y + bounds.height - height);
    return { x, y, width, height };
  };

  const boundsRef = useRef(bounds);
  useEffect(() => { boundsRef.current = bounds; }, [bounds]);
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  // PanResponder handlers read refs only inside gesture callbacks, never during render (rule false positive).
  // eslint-disable-next-line react-hooks/refs
  const [r] = useState<Record<Corner, PanResponderInstance>>(() => {
    const make = (corner: Corner) => PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { start.current = boxRef.current; },
      onPanResponderMove: (_e, g) => {
        const s = start.current;
        let next: Rect;
        if (corner === 'move') next = { ...s, x: s.x + g.dx, y: s.y + g.dy };
        else {
          const left = corner === 'tl' || corner === 'bl';
          const top = corner === 'tl' || corner === 'tr';
          next = {
            x: left ? s.x + g.dx : s.x,
            y: top ? s.y + g.dy : s.y,
            width: left ? s.width - g.dx : s.width + g.dx,
            height: top ? s.height - g.dy : s.height + g.dy,
          };
          if (next.width < MIN) { if (left) next.x = s.x + s.width - MIN; next.width = MIN; }
          if (next.height < MIN) { if (top) next.y = s.y + s.height - MIN; next.height = MIN; }
        }
        const b = boundsRef.current;
        const width = Math.max(MIN, Math.min(next.width, b.width));
        const height = Math.max(MIN, Math.min(next.height, b.height));
        setBox({
          width, height,
          x: Math.min(Math.max(next.x, b.x), b.x + b.width - width),
          y: Math.min(Math.max(next.y, b.y), b.y + b.height - height),
        });
      },
      onPanResponderRelease: () => onChangeRef.current(boxRef.current),
      onPanResponderTerminate: () => onChangeRef.current(boxRef.current),
    });
    return { tl: make('tl'), tr: make('tr'), bl: make('bl'), br: make('br'), move: make('move') };
  });
  const b = clamp(box);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Dim everything outside the selection */}
      <View pointerEvents="none" style={[styles.dim, { top: 0, left: 0, right: 0, height: b.y }]} />
      <View pointerEvents="none" style={[styles.dim, { top: b.y + b.height, left: 0, right: 0, bottom: 0 }]} />
      <View pointerEvents="none" style={[styles.dim, { top: b.y, left: 0, width: b.x, height: b.height }]} />
      <View pointerEvents="none" style={[styles.dim, { top: b.y, left: b.x + b.width, right: 0, height: b.height }]} />

      <View accessibilityLabel="Zone sélectionnée, faites glisser pour la déplacer" {...r.move.panHandlers}
        style={[styles.box, { left: b.x, top: b.y, width: b.width, height: b.height }]} />
      <Handle corner="tl" x={b.x} y={b.y} responder={r.tl} />
      <Handle corner="tr" x={b.x + b.width} y={b.y} responder={r.tr} />
      <Handle corner="bl" x={b.x} y={b.y + b.height} responder={r.bl} />
      <Handle corner="br" x={b.x + b.width} y={b.y + b.height} responder={r.br} />
    </View>
  );
}

function Handle({ corner, x, y, responder }: { corner: Exclude<Corner, 'move'>; x: number; y: number; responder: PanResponderInstance }) {
  const left = corner === 'tl' || corner === 'bl';
  const top = corner === 'tl' || corner === 'tr';
  return (
    <View {...responder.panHandlers} accessibilityLabel="Redimensionner la sélection" hitSlop={10}
      style={[styles.handleArea, { left: x - (left ? 6 : HANDLE - 6), top: y - (top ? 6 : HANDLE - 6) }]}>
      <View style={[styles.corner, {
        [left ? 'left' : 'right']: 0, [top ? 'top' : 'bottom']: 0,
        [left ? 'borderLeftWidth' : 'borderRightWidth']: 4, [top ? 'borderTopWidth' : 'borderBottomWidth']: 4,
        [`border${top ? 'Top' : 'Bottom'}${left ? 'Left' : 'Right'}Radius`]: 18,
      }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.45)' },
  box: { position: 'absolute' },
  handleArea: { position: 'absolute', width: HANDLE, height: HANDLE },
  corner: { position: 'absolute', width: 30, height: 30, borderColor: '#FFFFFF' },
});
