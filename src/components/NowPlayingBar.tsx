import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { keepWatching, useLibrary } from '../library';
import { play } from '../playback';
import { send, thumbUrl, useRemote } from '../remote/client';
import { C, fmt } from '../theme';
import { Round } from './ui';

/**
 * Mini player above the tab bar. Shows what the PC is playing when the remote is connected,
 * otherwise the phone video you were last watching, ready to resume.
 */
export default function NowPlayingBar({ onOpenRemote, hidden }: { onOpenRemote: () => void; hidden?: boolean }) {
  const r = useRemote();
  const lib = useLibrary();
  if (hidden) return null;

  const pc = r.status === 'connected' && r.state?.open ? r.state : null;
  if (pc) {
    const pct = pc.duration > 0 ? pc.position / pc.duration : 0;
    const cover = pc.itemId ? thumbUrl(pc.itemId) : undefined;
    return (
      <Pressable onPress={onOpenRemote} style={st.card}>
        <View style={st.row}>
          {cover ? <Image source={{ uri: cover }} style={st.cover} /> : <View style={[st.cover, st.blank]}><Text style={{ color: C.dim }}>▶</Text></View>}
          <View style={{ flex: 1 }}>
            <Text style={st.title} numberOfLines={1}>{pc.title}</Text>
            <Text style={st.sub} numberOfLines={1}>{pc.notice || `On ${r.pcName ?? 'PC'} · ${fmt(pc.position)} / ${fmt(pc.duration)}`}</Text>
          </View>
          <Round glyph="↺" size={36} label="Back 30 seconds" onPress={() => send({ cmd: 'seekBy', value: -30 })} />
          <Round glyph={pc.playing ? '❚❚' : '▶'} size={40} primary label={pc.playing ? 'Pause' : 'Play'} onPress={() => send({ cmd: 'toggle' })} />
          <Round glyph="↻" size={36} label="Forward 30 seconds" onPress={() => send({ cmd: 'seekBy', value: 30 })} />
        </View>
        <View style={st.track}><View style={[st.fill, { width: `${pct * 100}%` }]} /></View>
      </Pressable>
    );
  }

  const v = keepWatching(lib)[0];
  if (!v) return null;
  const pct = v.duration > 0 ? v.resume / v.duration : 0;
  return (
    <Pressable onPress={() => play(v)} style={st.card}>
      <View style={st.row}>
        {v.thumb ? <Image source={{ uri: v.thumb }} style={st.cover} /> : <View style={[st.cover, st.blank]}><Text style={{ color: C.dim }}>▶</Text></View>}
        <View style={{ flex: 1 }}>
          <Text style={st.title} numberOfLines={1}>{v.title}</Text>
          <Text style={st.sub}>Keep watching{v.duration ? ` · ${fmt(Math.max(0, v.duration - v.resume))} left` : ''}</Text>
        </View>
        <Round glyph="▶" size={40} primary label="Resume" onPress={() => play(v)} />
      </View>
      <View style={st.track}><View style={[st.fill, { width: `${pct * 100}%` }]} /></View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: 'rgba(28,28,30,0.97)', borderRadius: 18, padding: 8, paddingBottom: 0, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: '#3A3A3C' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 8 },
  cover: { width: 64, height: 40, borderRadius: 8, backgroundColor: C.raised },
  blank: { alignItems: 'center', justifyContent: 'center' },
  title: { color: C.text, fontSize: 15, fontWeight: '600' },
  sub: { color: C.dim, fontSize: 12, marginTop: 2 },
  track: { height: 3, backgroundColor: C.raised, marginHorizontal: -8 },
  fill: { height: 3, backgroundColor: C.accent },
});
