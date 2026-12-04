import React from 'react';
import { Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { C } from '../theme';

/** Big page title, like "Video" or "Glasses". */
export const Header = ({ title, right }: { title: string; right?: React.ReactNode }) => (
  <View style={s.header}>
    <Text style={s.headerText}>{title}</Text>
    {right}
  </View>
);

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Section({ title }: { title: string }) {
  return <Text style={s.section}>{title}</Text>;
}

/** Row title with an optional count and a "See all"-style action on the right. */
export function SectionHeader({ title, count, action, onAction }: { title: string; count?: number; action?: string; onAction?: () => void }) {
  return (
    <View style={s.sectionHeader}>
      <Text style={s.sectionTitle}>{title}{count !== undefined ? <Text style={{ color: C.dim, fontWeight: '400' }}>  {count}</Text> : null}</Text>
      {action && <Pressable onPress={onAction} hitSlop={10}><Text style={{ color: C.accent, fontSize: 15 }}>{action}</Text></Pressable>}
    </View>
  );
}

export function Btn({ label, onPress, on, big, disabled, style }: {
  label: string; onPress: () => void; on?: boolean; big?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.btn, on && s.btnOn, big && s.btnBig, disabled && { opacity: 0.35 }, pressed && { transform: [{ scale: 0.96 }] }, style]}
    >
      <Text style={[s.btnText, on && { color: C.onAccent, fontWeight: '600' }, big && { fontSize: 18 }]}>{label}</Text>
    </Pressable>
  );
}

/** Small rounded chip, e.g. the "Scenes" picker on the Video page. */
export function Chip({ label, onPress, on, color, style }: { label: string; onPress?: () => void; on?: boolean; color?: string; style?: ViewStyle }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.chip, on && { backgroundColor: C.accent }, color && { borderColor: color, borderWidth: 1.5 }, pressed && { opacity: 0.7 }, style]}>
      <Text style={[s.chipText, on && { color: C.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

/** Round icon button. `primary` is the white play button. */
export function Round({ glyph, onPress, size = 44, primary, disabled, label }: { glyph: string; onPress: () => void; size?: number; primary?: boolean; disabled?: boolean; label?: string }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityLabel={label}
      style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? '#FFFFFF' : C.raised },
        disabled && { opacity: 0.35 }, pressed && { transform: [{ scale: 0.94 }] }]}>
      <Text style={{ color: primary ? '#000' : C.text, fontSize: size * 0.38, fontWeight: '600' }}>{glyph}</Text>
    </Pressable>
  );
}

/** iOS settings-style group: rows separated by thin lines inside one card. */
export function Group({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[s.group, style]}>
      {rows.map((r, i) => <View key={i}>{i > 0 && <View style={s.sep} />}{r}</View>)}
    </View>
  );
}

export function ListRow({ glyph, label, value, onPress, chevron, disabled, right }: {
  glyph?: string; label: string; value?: string; onPress?: () => void; chevron?: boolean; disabled?: boolean; right?: React.ReactNode;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled || !onPress} style={({ pressed }) => [s.listRow, pressed && { backgroundColor: C.raised }, disabled && { opacity: 0.4 }]}>
      {glyph ? <Text style={s.listGlyph}>{glyph}</Text> : null}
      <Text style={s.listLabel} numberOfLines={1}>{label}</Text>
      {value ? <Text style={s.listValue} numberOfLines={1}>{value}</Text> : null}
      {right}
      {chevron ? <Text style={s.chevron}>›</Text> : null}
    </Pressable>
  );
}

/** Segmented control: grey track, amber selected segment. */
export function Segmented({ labels, value, onChange, disabled }: { labels: string[]; value: number; onChange: (i: number) => void; disabled?: boolean }) {
  return (
    <View style={[s.seg, disabled && { opacity: 0.4 }]}>
      {labels.map((l, i) => (
        <Pressable key={l} disabled={disabled} onPress={() => onChange(i)} style={[s.segItem, value === i && { backgroundColor: C.accent }]}>
          <Text numberOfLines={1} style={[s.segText, value === i && { color: C.onAccent, fontWeight: '600' }]}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A − / + stepper (React Native has no built-in slider). */
export function Stepper({ label, value, display, step, min, max, onChange, disabled }: {
  label: string; value: number; display: string; step: number; min: number; max: number; onChange: (v: number) => void; disabled?: boolean;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const pct = max > min ? (value - min) / (max - min) : 0;
  return (
    <View style={[s.stepper, disabled && { opacity: 0.4 }]}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={s.listLabel}>{label}</Text>
          <Text style={s.stepValue}>{display}</Text>
        </View>
        <View style={s.track}><View style={[s.trackFill, { width: `${Math.max(0, Math.min(1, pct)) * 100}%` }]} /></View>
      </View>
      <Round glyph="−" size={34} disabled={disabled} onPress={() => onChange(clamp(value - step))} />
      <Round glyph="+" size={34} disabled={disabled} onPress={() => onChange(clamp(value + step))} />
    </View>
  );
}

export function Badge({ label, color = C.accent, text = C.onAccent }: { label: string; color?: string; text?: string }) {
  return <Text style={[s.badge, { backgroundColor: color, color: text }]}>{label}</Text>;
}

export const T = ({ children, style, dim, numberOfLines }: { children: React.ReactNode; style?: TextStyle | TextStyle[]; dim?: boolean; numberOfLines?: number }) =>
  <Text numberOfLines={numberOfLines} style={[{ color: dim ? C.dim : C.text, fontSize: 15 }, style]}>{children}</Text>;

export const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, paddingBottom: 4 },
  headerText: { color: C.text, fontSize: 34, fontWeight: '800', letterSpacing: 0.2 },
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginTop: 10 },
  section: { color: C.dim, fontSize: 13, marginTop: 24, marginBottom: 2, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 10 },
  sectionTitle: { color: C.text, fontSize: 21, fontWeight: '700' },
  btn: { backgroundColor: C.raised, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  btnOn: { backgroundColor: C.accent },
  btnBig: { minWidth: 62 },
  btnText: { color: C.text, fontSize: 15 },
  chip: { backgroundColor: C.card, borderRadius: 20, paddingHorizontal: 14, height: 36, justifyContent: 'center', alignItems: 'center' },
  chipText: { color: C.text, fontSize: 14, fontWeight: '500' },
  group: { backgroundColor: C.card, borderRadius: 14, overflow: 'hidden', marginTop: 10 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: '#3A3A3C', marginLeft: 50 },
  listRow: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: 14, gap: 10 },
  listGlyph: { width: 26, textAlign: 'center', fontSize: 18, color: C.accent },
  listLabel: { color: C.text, fontSize: 16, flexShrink: 1 },
  listValue: { color: C.dim, fontSize: 15, marginLeft: 'auto', maxWidth: '50%' },
  chevron: { color: '#5A5A5E', fontSize: 24, marginLeft: 4, marginTop: -2 },
  seg: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 10, padding: 3, marginTop: 10 },
  segItem: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', paddingHorizontal: 4 },
  segText: { color: C.text, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  track: { height: 4, borderRadius: 2, backgroundColor: C.raised, marginTop: 10, overflow: 'hidden' },
  trackFill: { height: 4, backgroundColor: C.accent },
  label: { color: C.dim, fontSize: 13, marginBottom: 6 },
  stepValue: { color: C.dim, fontSize: 15, fontVariant: ['tabular-nums'] },
  badge: { fontSize: 10, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, overflow: 'hidden' },
});
