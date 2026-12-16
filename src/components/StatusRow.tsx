import { BatteryState, useBatteryLevel, useBatteryState } from 'expo-battery';
import { NetworkStateType, useNetworkState } from 'expo-network';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';

/** Height of the row, so the app below it can leave room. */
export const STATUS_ROW = 26;

/**
 * Time, connection and battery, drawn by the app inside the canvas. iOS draws its own status bar
 * at the very edge of the screen, where the glasses are blurry, and no app can move it; so while
 * the canvas is smaller than the screen, the app hides that bar and shows this one instead.
 * (iOS doesn't let apps read signal strength, so the connection shows as Wi-Fi, Cellular or Offline.)
 */
export default function StatusRow({ padTop = 0, padLeft = 14, padRight = 14 }: { padTop?: number; padLeft?: number; padRight?: number }) {
  const now = useClock();
  const level = useBatteryLevel(); // 0 to 1, or -1 when unknown
  const state = useBatteryState();
  const net = useNetworkState();
  const charging = state === BatteryState.CHARGING || state === BatteryState.FULL;
  const pct = level >= 0 ? Math.round(level * 100) : null;
  const low = pct !== null && pct <= 20 && !charging;
  const network = !net.isConnected ? 'Offline'
    : net.type === NetworkStateType.WIFI ? 'Wi-Fi'
      : net.type === NetworkStateType.CELLULAR ? 'Cellular'
        : net.type === NetworkStateType.ETHERNET ? 'Wired' : 'Online';

  return (
    <View style={[st.row, { height: STATUS_ROW + padTop, paddingTop: padTop, paddingLeft: padLeft, paddingRight: padRight }]} accessibilityRole="header" accessibilityLabel={`${time(now)}, ${network}, battery ${pct ?? 'unknown'} percent${charging ? ', charging' : ''}`}>
      <Text style={st.time}>{time(now)}</Text>
      <View style={st.right}>
        <Text style={[st.small, !net.isConnected && { color: '#FF6B6B' }]}>{network}</Text>
        <Text style={[st.small, low && { color: '#FF6B6B' }]}>{pct !== null ? `${pct}%` : '—'}</Text>
        <View style={st.battery}>
          <View style={[st.fill, { width: `${pct ?? 0}%`, backgroundColor: charging ? C.ok : low ? '#FF6B6B' : C.text }]} />
          {charging && <Text style={st.bolt}>⚡︎</Text>}
        </View>
        <View style={st.cap} />
      </View>
    </View>
  );
}

/** The current time, refreshed on the minute. */
function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timer = setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return now;
}

const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#000' },
  time: { color: C.text, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  small: { color: C.text, fontSize: 10, fontWeight: '600' },
  battery: { width: 24, height: 12, borderRadius: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', padding: 1, justifyContent: 'center', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 1.5 },
  bolt: { position: 'absolute', alignSelf: 'center', fontSize: 9, color: '#000', fontWeight: '900' },
  cap: { width: 2, height: 5, borderTopRightRadius: 1, borderBottomRightRadius: 1, backgroundColor: 'rgba(255,255,255,0.6)', marginLeft: -5 },
});
