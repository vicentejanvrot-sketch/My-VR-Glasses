import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { positionName, setPrefs, SidePosition } from '../scenes';
import { C } from '../theme';

/** One of the 8 Side View spots, or the main view in the middle. */
export type Spot = SidePosition | 'main';
const GRID: Spot[][] = [
  ['topLeft', 'top', 'topRight'],
  ['left', 'main', 'right'],
  ['bottomLeft', 'bottom', 'bottomRight'],
];

/** The spot a point falls in, with the view split in thirds each way; the middle is the main view. */
export function spotAt(x: number, y: number, W: number, H: number): Spot {
  const col = x < W / 3 ? 0 : x > (2 * W) / 3 ? 2 : 1;
  const row = y < H / 3 ? 0 : y > (2 * H) / 3 ? 2 : 1;
  return GRID[row][col];
}

/** Where the small window's centre is, and the size of the view it moves in, when a drag starts. */
export type DragStart = { cx: number; cy: number; W: number; H: number };

// A touch that moves less than this is a tap, not a drag.
const SLOP = 8;

/**
 * Drag the Side View window with a finger. On release it snaps to the nearest of the 8 spots, or
 * goes back to the main view when dropped in the middle; dropped where it was, it slides back.
 * `layoutKey` changes once the window sits in its new spot, which clears the drag offset before
 * the next frame is drawn. With `onTap`, a touch that doesn't move counts as a tap.
 */
export function useSideDrag(getStart: () => DragStart | null, current: SidePosition, layoutKey: string, onTap?: () => void) {
  const drag = useRef(new Animated.ValueXY()).current;
  const [target, setTarget] = useState<Spot | null>(null);
  const live = useRef({ getStart, current, onTap });
  live.current = { getStart, current, onTap };
  const start = useRef<DragStart | null>(null);

  useLayoutEffect(() => { drag.setValue({ x: 0, y: 0 }); }, [layoutKey]);

  const pan = useMemo(() => {
    const back = () => Animated.spring(drag, { toValue: { x: 0, y: 0 }, useNativeDriver: false, bounciness: 4 }).start();
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => { start.current = live.current.getStart(); drag.setValue({ x: 0, y: 0 }); },
      onPanResponderMove: (_, g) => {
        drag.setValue({ x: g.dx, y: g.dy });
        const s = start.current;
        if (s && Math.abs(g.dx) + Math.abs(g.dy) > SLOP) {
          const t = spotAt(s.cx + g.dx, s.cy + g.dy, s.W, s.H);
          setTarget(p => (p === t ? p : t));
        }
      },
      onPanResponderRelease: (_, g) => {
        setTarget(null);
        if (Math.abs(g.dx) + Math.abs(g.dy) <= SLOP) {
          drag.setValue({ x: 0, y: 0 });
          live.current.onTap?.();
          return;
        }
        const s = start.current;
        if (!s) { back(); return; }
        const t = spotAt(s.cx + g.dx, s.cy + g.dy, s.W, s.H);
        if (t === 'main') setPrefs({ sideView: false });
        else if (t === live.current.current) back();
        else setPrefs({ sideView: true, sidePosition: t });
      },
      onPanResponderTerminate: () => { setTarget(null); back(); },
    });
  }, []);

  return { drag, handlers: pan.panHandlers, target };
}

/** While dragging: the 9 spots, with the one the window will land in lit up. */
export function DropGrid({ target, style }: { target: Spot | null; style?: ViewStyle }) {
  if (!target) return null;
  return (
    <View pointerEvents="none" style={[st.grid, style]}>
      {GRID.map((row, r) => (
        <View key={r} style={st.row}>
          {row.map(spot => {
            const on = spot === target;
            return (
              <View key={spot} style={[st.cell, on && st.cellOn]}>
                {on && <Text style={st.label}>{spot === 'main' ? 'Main view' : positionName(spot)}</Text>}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export const GRIP_W = 56;
export const GRIP_H = 22;

/** The tab on the small web window's top edge to drag it by; the page itself keeps its own touches. */
export function Grip({ handlers, style }: { handlers: ReturnType<typeof useSideDrag>['handlers']; style: ViewStyle }) {
  return (
    <View {...handlers} hitSlop={12} accessible accessibilityLabel="Drag to move the small window" style={[st.grip, style]}>
      {[0, 1].map(r => (
        <View key={r} style={st.dots}>{[0, 1, 2].map(i => <View key={i} style={st.dot} />)}</View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  grid: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, padding: 6, gap: 6 },
  row: { flex: 1, flexDirection: 'row', gap: 6 },
  cell: { flex: 1, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  cellOn: { borderStyle: 'solid', borderColor: C.accent, backgroundColor: 'rgba(245,168,59,0.14)' },
  label: { color: C.text, fontSize: 12, fontWeight: '700' },
  grip: { position: 'absolute', width: GRIP_W, height: GRIP_H, borderRadius: GRIP_H / 2, backgroundColor: 'rgba(44,44,46,0.95)', borderWidth: StyleSheet.hairlineWidth, borderColor: '#5A5A5E', alignItems: 'center', justifyContent: 'center', gap: 3 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 3.5, height: 3.5, borderRadius: 2, backgroundColor: C.text },
});
