import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip, Group, Header, ListRow, Section, Segmented, Stepper, T } from '../components/ui';
import { send, useRemote } from '../remote/client';
import { allScenes, applyScene, deleteCustom, detail, saveCustom, Scene, setPrefs, usePrefs } from '../scenes';
import { LAYOUTS } from '../stereo';
import { BOTTOM, C, SCENE_COLORS } from '../theme';

/** Scenes and screen settings for the glasses, laid out like the PC app's Glasses page. */
export default function GlassesScreen() {
  const prefs = usePrefs();
  const r = useRemote();
  const [tab, setTab] = useState(0);
  const pc = r.status === 'connected' ? r.state : undefined;
  const scenes = allScenes(prefs);

  function newScene() {
    Alert.prompt('Save as a scene', 'Keeps the current screen size and depth.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save', onPress: (name?: string) => { saveCustom(name ?? ''); } },
    ], 'plain-text', '');
  }

  function removeScene(s: Scene) {
    if (s.builtIn) return;
    Alert.alert(`Delete “${s.name}”?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteCustom(s.id) },
    ]);
  }

  const glassesLine = pc?.glassesConnected
    ? `${pc.glassesName ?? 'Glasses'} on ${r.pcName ?? 'PC'}`
    : r.status === 'connected' ? `No glasses found on ${r.pcName ?? 'the PC'}` : 'Plugged into this iPhone';

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: BOTTOM }}>
      <View style={{ flexDirection: 'row', gap: 8, paddingTop: 6 }}>
        <Chip label={`🕶 ${glassesLine}`} />
      </View>
      <Header title="Glasses" />

      <Text style={st.h2}>Ready-made scenes</Text>
      <T dim style={{ fontSize: 13, marginTop: 2 }}>
        One tap sets the screen size and depth{r.status === 'connected' ? ' here and on the PC' : ''}.
      </T>
      <View style={st.tiles}>
        {scenes.map((s, i) => (
          <SceneTile key={s.id} s={s} color={SCENE_COLORS[i % SCENE_COLORS.length]} selected={prefs.sceneId === s.id}
            onPress={() => applyScene(s)} onLong={() => removeScene(s)} />
        ))}
        <Pressable onPress={newScene} style={({ pressed }) => [st.tile, st.custom, pressed && { opacity: 0.7 }]}>
          <Text style={{ color: C.dim, fontSize: 26 }}>＋</Text>
          <Text style={{ color: C.text, fontSize: 15, fontWeight: '600', marginTop: 6 }}>Custom scene</Text>
          <Text style={{ color: C.dim, fontSize: 12, marginTop: 2 }}>Save what you have now</Text>
        </Pressable>
      </View>
      {prefs.custom.length > 0 && <T dim style={{ fontSize: 12, marginTop: 8 }}>Touch and hold one of your own scenes to delete it.</T>}

      <Segmented labels={['Screen', 'Colour and sound']} value={tab} onChange={setTab} />

      {tab === 0 ? (
        <>
          <Section title="Spatial screen" />
          <Group>
            <View style={{ paddingHorizontal: 14, paddingTop: 12 }}>
              <Text style={st.label}>Mode</Text>
              <Segmented labels={['Anchor', 'Follow', 'Wide']} value={0} onChange={() => { }} disabled />
              <T dim style={{ fontSize: 12, marginTop: 6, marginBottom: 4 }}>Use the glasses' own button for now. Switching from the app comes later.</T>
            </View>
            <Stepper label="Screen size" value={prefs.screenScale} display={`${Math.round(prefs.screenScale * 100)}%`} step={0.05} min={0.5} max={1}
              onChange={v => { setPrefs({ screenScale: v }); if (pc) send({ cmd: 'screenScale', value: v }); }} />
            <Stepper label="Depth (on the PC)" value={pc?.depth ?? prefs.depth} display={fmtDepth(pc?.depth ?? prefs.depth)} step={0.25} min={-5} max={5}
              disabled={!pc} onChange={v => { setPrefs({ depth: v }); send({ cmd: 'depth', value: v }); }} />
            <ListRow glyph="⟲" label="Bring the screen back in front of you" disabled={!pc} onPress={() => send({ cmd: 'recenter' })} />
          </Group>

          <Section title="3D on this iPhone" />
          <Group>
            <View style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
              <Segmented labels={['3D view (glasses in 3D)', '2D view (one eye)']} value={prefs.eyeView === 'both' ? 0 : 1}
                onChange={i => setPrefs({ eyeView: i === 0 ? 'both' : 'left' })} />
              <T dim style={{ fontSize: 12, marginTop: 8 }}>
                3D view sends side-by-side videos as they are, so the glasses' 3D mode gives each eye its half. 2D view shows one clean picture when the glasses stay in 2D.
              </T>
            </View>
          </Group>

          {pc?.open && <>
            <Section title="3D format of the PC video" />
            <Group>
              <View style={{ padding: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {LAYOUTS.map(([k, n]) => <Chip key={k} label={n} on={(pc.layoutOverride ?? 'auto') === k} onPress={() => send({ cmd: 'layout', text: k })} />)}
              </View>
            </Group>
          </>}
        </>
      ) : (
        <>
          <Section title="Colour" />
          <Group>
            <ListRow glyph="☀︎" label="Brightness" value="On the glasses" disabled />
            <ListRow glyph="◐" label="Dimming" value="On the glasses" disabled />
            <ListRow glyph="🌡" label="Colour temperature" value="On the glasses" disabled />
          </Group>
          <T dim style={{ fontSize: 12, marginTop: 6, marginLeft: 4 }}>These need the glasses' private control protocol and come in a later update.</T>

          <Section title="Sound" />
          <Group>
            {pc ? (
              <Stepper label="PC volume" value={pc.volume} display={`${Math.round(pc.volume * 100)}%`} step={0.05} min={0} max={1}
                onChange={v => send({ cmd: 'volume', value: v })} />
            ) : (
              <ListRow glyph="🔊" label="Volume" value="Use the iPhone's buttons" />
            )}
          </Group>

          <Section title="Watching on this iPhone" />
          <Group>
            {[
              'Plug the glasses into the iPhone’s USB-C port. The phone’s screen is mirrored to the glasses.',
              'Open a video from Video. The player turns sideways and fills the screen.',
              'For 3D (side-by-side) videos, switch the glasses to 3D with their own button.',
              'If the glasses stay in 2D, pick 2D view above so you see one clean picture.',
            ].map((t, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 10, padding: 14 }}>
                <Text style={{ color: C.accent, fontWeight: '700', width: 16 }}>{i + 1}</Text>
                <T style={{ flex: 1, lineHeight: 21 }}>{t}</T>
              </View>
            ))}
          </Group>
        </>
      )}
    </ScrollView>
  );
}

const fmtDepth = (d: number) => (d > 0 ? '+' : '') + d.toFixed(2);

function SceneTile({ s, color, selected, onPress, onLong }: { s: Scene; color: string; selected: boolean; onPress: () => void; onLong: () => void }) {
  return (
    <Pressable onPress={onPress} onLongPress={onLong} style={({ pressed }) => [st.tile, { backgroundColor: color }, pressed && { opacity: 0.8 }]}>
      {/* A darker lower half stands in for the PC's gradient. */}
      <View style={st.shade} />
      <Text style={{ fontSize: 24 }}>{s.glyph}</Text>
      <Text style={st.tileName} numberOfLines={1}>{s.name}</Text>
      <Text style={st.tileDetail} numberOfLines={1}>{detail(s)}</Text>
      {selected && <View style={st.check}><Text style={{ color: color, fontWeight: '900', fontSize: 13 }}>✓</Text></View>}
    </Pressable>
  );
}

const st = StyleSheet.create({
  h2: { color: C.text, fontSize: 21, fontWeight: '700', marginTop: 14 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  tile: { width: '48.5%', height: 118, borderRadius: 16, padding: 14, justifyContent: 'flex-end', overflow: 'hidden' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%', backgroundColor: 'rgba(0,0,0,0.22)' },
  tileName: { color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 8 },
  tileDetail: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 2 },
  check: { position: 'absolute', top: 10, right: 10, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  custom: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#48484A', alignItems: 'center', justifyContent: 'center' },
  label: { color: C.dim, fontSize: 13 },
});
