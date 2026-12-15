import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Btn, Card, Chip, Header, Round, Section, Stepper, s as ui, T } from '../components/ui';
import { connect, disconnect, parsePairing, SCREEN, send, thumbUrl, useRemote } from '../remote/client';
import { LAYOUTS, layoutName } from '../stereo';
import { BOTTOM, C, fmt, SCENE_COLORS } from '../theme';
import { Seek } from './PlayerScreen';

/** Control the Windows app: pair by scanning its QR code, then play, skip, change 3D, scenes, tracks. */
export default function RemoteScreen() {
  const r = useRemote();
  if (r.status === 'off' || !r.pairing) return <Pair />;
  return <Controls />;
}

function Pair() {
  const [perm, requestPerm] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [address, setAddress] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const use = (text: string, p?: string) => {
    const pairing = parsePairing(text, p);
    if (!pairing) { setError('That doesn’t look like the code from the PC app. Use the QR code on its Phone remote page.'); return; }
    setScanning(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    connect(pairing);
  };

  return (
    <ScrollView contentContainerStyle={st.page}>
      <Header title="PC remote" />
      <T style={st.h1}>Control your PC</T>
      <T dim>Open My VR Glasses on the PC, go to Phone remote, and scan the code. The phone and the PC must be on the same Wi-Fi.</T>
      {scanning ? (
        <View style={st.camera}>
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={e => use(e.data)} />
        </View>
      ) : (
        <Btn on label="Scan the QR code" style={{ marginTop: 16 }} onPress={async () => {
          if (!perm?.granted) { const p = await requestPerm(); if (!p.granted) { setError('Allow the camera in Settings to scan, or type the address below.'); return; } }
          setError(null); setScanning(true);
        }} />
      )}
      <Section title="Or type it" />
      <Card>
        <Text style={ui.label}>PC address (shown under the QR code)</Text>
        <TextInput style={st.input} value={address} onChangeText={setAddress} placeholder="192.168.1.20:48650" placeholderTextColor={C.dim}
          autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Text style={[ui.label, { marginTop: 12 }]}>PIN</Text>
        <TextInput style={st.input} value={pin} onChangeText={setPin} placeholder="6 digits" placeholderTextColor={C.dim} keyboardType="number-pad" maxLength={6} />
        <Btn label="Connect" style={{ marginTop: 12 }} onPress={() => use(address, pin)} />
      </Card>
      {error && <T style={{ color: C.warn, marginTop: 12 }}>{error}</T>}
    </ScrollView>
  );
}

function Controls() {
  const r = useRemote();
  const s = r.state;
  return (
    <ScrollView contentContainerStyle={st.page}>
      <Header title="PC remote" right={<Btn label="Disconnect" onPress={() => disconnect(true)} />} />
      <T style={st.h1}>{r.pcName ?? r.pairing?.host}</T>
      <T dim>{r.status === 'connected' ? (s?.glassesConnected ? `Glasses: ${s.glassesName} · ${s.outputStereo ? '3D mode' : '2D mode'}` : 'Glasses not found on the PC') : r.error ?? 'Connecting…'}</T>

      <Card>
        <T style={{ fontWeight: '600', fontSize: 17 }} numberOfLines={1}>{s?.open ? s.title : 'Nothing playing'}</T>
        <Seek position={s?.position ?? 0} duration={s?.duration ?? 0} onSeek={t => send({ cmd: 'seekTo', value: t })} />
        <View style={[ui.row, { justifyContent: 'center', gap: 12, marginTop: 4 }]}>
          <Round glyph="«" size={42} label="Back 5 minutes" onPress={() => send({ cmd: 'seekBy', value: -300 })} />
          <Round glyph="↺" size={46} label="Back 30 seconds" onPress={() => send({ cmd: 'seekBy', value: -30 })} />
          <Round glyph={s?.playing ? '❚❚' : '▶'} size={64} primary label={s?.playing ? 'Pause' : 'Play'} onPress={() => { void Haptics.selectionAsync(); send({ cmd: 'toggle' }); }} />
          <Round glyph="↻" size={46} label="Forward 30 seconds" onPress={() => send({ cmd: 'seekBy', value: 30 })} />
          <Round glyph="»" size={42} label="Forward 5 minutes" onPress={() => send({ cmd: 'seekBy', value: 300 })} />
        </View>
        <View style={[ui.row, { marginTop: 14, justifyContent: 'center' }]}>
          <Chip label="⟲ Bring the screen back" onPress={() => send({ cmd: 'recenter' })} style={{ backgroundColor: C.raised }} />
          <Chip label="■ Stop" onPress={() => send({ cmd: 'stop' })} style={{ backgroundColor: C.raised }} />
        </View>
        {s?.notice ? <T style={{ color: C.warn, marginTop: 8, fontSize: 13 }}>{s.notice}</T> : null}
      </Card>

      {s && <ScreenCard />}

      {s?.open && <>
        <Section title="3D" />
        <Card>
          <View style={ui.row}>
            {LAYOUTS.map(([k, n]) => <Chip key={k} label={n} on={(s.layoutOverride ?? 'auto') === k} onPress={() => send({ cmd: 'layout', text: k })} style={{ backgroundColor: (s.layoutOverride ?? 'auto') === k ? C.accent : C.raised }} />)}
          </View>
          <Stepper label="Depth (closer − / + further)" value={s.depth} display={(s.depth > 0 ? '+' : '') + s.depth.toFixed(2)} step={0.25} min={-5} max={5}
            onChange={v => send({ cmd: 'depth', value: v })} />
        </Card>

        <Section title="Sound and subtitles" />
        <Card>
          {s.audioTracks.length > 1 && <>
            <Text style={ui.label}>Audio</Text>
            <View style={ui.row}>{s.audioTracks.map((t, i) => <Btn key={i} label={t} on={s.audioTrack === i} onPress={() => send({ cmd: 'audio', index: i })} />)}</View>
          </>}
          <Text style={[ui.label, { marginTop: 10 }]}>Subtitles</Text>
          <View style={ui.row}>
            <Btn label="Off" on={s.subtitleTrack < 0} onPress={() => send({ cmd: 'subtitle', index: -1 })} />
            {s.subtitleTracks.map((t, i) => <Btn key={i} label={t} on={s.subtitleTrack === i} onPress={() => send({ cmd: 'subtitle', index: i })} />)}
          </View>
          <Stepper label="Subtitle size" value={s.subtitleScale} display={`${Math.round(s.subtitleScale * 100)}%`} step={0.1} min={0.5} max={2.5}
            onChange={v => send({ cmd: 'subtitleScale', value: v })} />
          <Stepper label="Volume" value={s.volume} display={`${Math.round(s.volume * 100)}%`} step={0.05} min={0} max={1}
            onChange={v => send({ cmd: 'volume', value: v })} />
        </Card>
      </>}

      <Section title="Scenes" />
      <View style={[ui.row, { marginTop: 8 }]}>
        {r.scenes.map((sc, i) => <Chip key={sc.id} label={sc.name} on={s?.sceneId === sc.id} color={SCENE_COLORS[i % SCENE_COLORS.length]} onPress={() => send({ cmd: 'scene', text: sc.id })} />)}
      </View>

      <Section title="On the PC" />
      <View style={st.grid}>
        {r.library.length === 0 && <T dim>No videos on the PC yet.</T>}
        {r.library.map(v => (
          <Pressable key={v.id} style={st.item} onPress={() => send({ cmd: 'open', id: v.id })}>
            {v.hasThumb ? <Image source={{ uri: thumbUrl(v.id) }} style={st.thumb} /> : <View style={[st.thumb, { backgroundColor: C.line }]} />}
            {v.duration > 0 && v.resume > 0 && <View style={[st.progress, { width: `${(v.resume / v.duration) * 100}%` }]} />}
            <Text style={st.itemTitle} numberOfLines={1}>{v.title}</Text>
            <Text style={st.itemMeta}>{layoutName(v.layout)}{v.duration ? ` · ${fmt(v.duration)}` : ''}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

/** Size, distance and IPD of the floating screen. Older PC apps only know the size as a share of the view. */
function ScreenCard() {
  const s = useRemote().state!;
  const size = s.screenSizeInches;
  return (
    <>
      <Section title="Screen" />
      <Card>
        {size == null ? (
          <Stepper label="Screen size" value={s.screenScale} display={`${Math.round(s.screenScale * 100)}%`} step={0.05} min={0.3} max={1}
            onChange={v => send({ cmd: 'screenScale', value: v })} />
        ) : <>
          <Stepper label="Screen size" value={size} display={`${Math.round(size)}″`} step={SCREEN.size.step} min={SCREEN.size.min} max={SCREEN.size.max}
            onChange={v => send({ cmd: 'screenSize', value: v })} />
          <Stepper label="Distance" value={s.screenDistanceMetres ?? 4} display={`${(s.screenDistanceMetres ?? 4).toFixed(2)} m`} step={SCREEN.distance.step}
            min={SCREEN.distance.min} max={SCREEN.distance.max} onChange={v => send({ cmd: 'distance', value: v })} />
          <Stepper label="IPD" value={s.ipdMm ?? 63} display={`${(s.ipdMm ?? 63).toFixed(1)} mm`} step={SCREEN.ipd.step}
            min={SCREEN.ipd.min} max={SCREEN.ipd.max} onChange={v => send({ cmd: 'ipd', value: v })} />
          <View style={[ui.row, { marginTop: 10 }]}>
            {(['fixed', 'anchor', 'follow'] as const).map(p => (
              <Chip key={p} label={p[0].toUpperCase() + p.slice(1)} on={s.placement === p} onPress={() => send({ cmd: 'placement', text: p })}
                style={{ backgroundColor: s.placement === p ? C.accent : C.raised }} />
            ))}
            <Chip label="Test pattern" on={!!s.testPattern} onPress={() => send({ cmd: 'testPattern', flag: !s.testPattern })}
              style={{ backgroundColor: s.testPattern ? C.accent : C.raised }} />
          </View>
        </>}
      </Card>
    </>
  );
}

const st = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingBottom: BOTTOM },
  h1: { fontSize: 20, fontWeight: '700', marginTop: 6, marginBottom: 4 },
  camera: { height: 320, borderRadius: 16, overflow: 'hidden', marginTop: 16 },
  input: { backgroundColor: C.raised, color: C.text, borderRadius: 10, padding: 12, fontSize: 17 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  item: { width: '48%', backgroundColor: C.card, borderRadius: 14, overflow: 'hidden' },
  thumb: { width: '100%', aspectRatio: 16 / 9 },
  progress: { height: 3, backgroundColor: C.accent },
  itemTitle: { color: C.text, fontSize: 14, paddingHorizontal: 10, paddingTop: 8 },
  itemMeta: { color: C.dim, fontSize: 12, paddingHorizontal: 10, paddingBottom: 8 },
});
