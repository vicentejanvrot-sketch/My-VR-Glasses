import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { positionName, SidePosition } from '../scenes';
import { C } from '../theme';

type Cell = SidePosition | 'main';
const ROWS: Cell[][] = [
  ['topLeft', 'top', 'topRight'],
  ['left', 'main', 'right'],
  ['bottomLeft', 'bottom', 'bottomRight'],
];

/**
 * Where the picture goes: the eight Side View spots around the edge, and the main view in the
 * middle. Laid out like the view itself, so you tap the spot where you want the picture.
 */
export default function SidePicker({ value, on, onPick, onMain }: {
  value: SidePosition; on: boolean; onPick: (p: SidePosition) => void; onMain: () => void;
}) {
  return (
    <View style={st.frame}>
      {ROWS.map((row, r) => (
        <View key={r} style={[st.row, r === 1 && st.wide]}>
          {row.map((k, c) => {
            const main = k === 'main';
            const sel = main ? !on : on && value === k;
            const label = main ? 'Main' : positionName(k);
            return (
              <Pressable key={k} onPress={() => (main ? onMain() : onPick(k))}
                accessibilityRole="button" accessibilityLabel={main ? 'Main view in the centre' : label} accessibilityState={{ selected: sel }}
                style={({ pressed }) => [st.cell, c === 1 && st.wide, sel ? st.on : st.off, pressed && { opacity: 0.7 }]}>
                <Text numberOfLines={2} style={[st.text, sel && { color: C.onAccent }, main && { fontSize: 12 }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  frame: { aspectRatio: 16 / 9, backgroundColor: '#000', borderRadius: 12, borderWidth: 1, borderColor: '#3A3A3C', padding: 6, gap: 6, marginTop: 10 },
  row: { flex: 1, flexDirection: 'row', gap: 6 },
  // The middle row and column are bigger, like the main screen between the edge spots.
  wide: { flex: 1.6 },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 8, paddingHorizontal: 2 },
  on: { backgroundColor: C.accent },
  off: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#48484A' },
  text: { color: C.dim, fontSize: 10, fontWeight: '600', textAlign: 'center' },
});
