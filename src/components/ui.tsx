import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle, TextStyle } from 'react-native';
import { C } from '../theme';

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Section({ title }: { title: string }) {
  return <Text style={s.section}>{title.toUpperCase()}</Text>;
}

export function Btn({ label, onPress, on, big, disabled, style }: {
  label: string; onPress: () => void; on?: boolean; big?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.btn, on && s.btnOn, big && s.btnBig, disabled && { opacity: 0.4 }, pressed && { transform: [{ scale: 0.97 }] }, style]}
    >
      <Text style={[s.btnText, on && { color: C.onAccent }, big && { fontSize: 20 }]}>{label}</Text>
    </Pressable>
  );
}

/** A plain stepper slider replacement: tap − / + (React Native has no built-in slider). */
export function Stepper({ label, value, display, step, min, max, onChange }: {
  label: string; value: number; display: string; step: number; min: number; max: number; onChange: (v: number) => void;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  return (
    <View style={s.stepper}>
      <Text style={s.label}>{label}</Text>
      <View style={s.row}>
        <Btn label="−" onPress={() => onChange(clamp(value - step))} />
        <Text style={s.stepValue}>{display}</Text>
        <Btn label="+" onPress={() => onChange(clamp(value + step))} />
      </View>
    </View>
  );
}

export const T = ({ children, style, dim, numberOfLines }: { children: React.ReactNode; style?: TextStyle; dim?: boolean; numberOfLines?: number }) =>
  <Text numberOfLines={numberOfLines} style={[{ color: dim ? C.dim : C.text, fontSize: 15 }, style]}>{children}</Text>;

export const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 10 },
  section: { color: C.dim, fontSize: 12, letterSpacing: 1, marginTop: 22, marginBottom: 2 },
  btn: { backgroundColor: '#1e2433', borderColor: C.line, borderWidth: 1, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  btnOn: { backgroundColor: C.accent, borderColor: C.accent },
  btnBig: { minWidth: 62 },
  btnText: { color: C.text, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  stepper: { marginTop: 12 },
  label: { color: C.dim, fontSize: 13, marginBottom: 6 },
  stepValue: { color: C.text, fontSize: 16, minWidth: 70, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
