import React, { useRef, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { keepWatching, sorted, useLibrary } from '../library';
import { play } from '../playback';
import { Btn, Chip, Group, Header, ListRow, Section, Segmented, Stepper, T } from '../components/ui';
import { Placement, SCREEN, send, useRemote } from '../remote/client';
import { allScenes, applyScene, Corner, cornerName, CORNERS, deleteCustom, detail, pictureBox, saveCustom, Scene, setPrefs, SIDE, usePrefs } from '../scenes';
import { LAYOUTS } from '../stereo';
import { BOTTOM, C, SCENE_COLORS } from '../theme';

/**
 * Screen settings for the glasses. On its own, the iPhone copies its screen to the glasses, so
 * this page sets how the iPhone player draws the picture. When the phone is connected to the PC
 * app, it also controls the PC's screen and the glasses plugged into the PC.
 */
export default function GlassesScreen() {
  const prefs = usePrefs();
  const r = useRemote();
  const [tab, setTab] = useState(0);
  const pc = r.status === 'connected' ? r.state : undefined;
  const scenes = allScenes(prefs);
  const ctl = !!pc?.glassesControl;
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Say where every change went, so a tap never looks like it did nothing.
  function done(what: string, local = false) {
    const where = pc && !local
      ? pc.open ? `${what} on ${r.pcName ?? 'the PC'} now.` : `${what} on ${r.pcName ?? 'the PC'}. You'll see it when a video plays there.`
      : `${what} for videos played on this iPhone. You'll see it in the player.`;
    setToast(where);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }
  const local = (what: string) => done(what, true);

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
    ? `${pc.glassesModel ?? pc.glassesName ?? 'Glasses'} on ${r.pcName ?? 'PC'}`
    : pc ? `No glasses found on ${r.pcName ?? 'the PC'}` : 'Plugged into this iPhone';

  const sceneTiles = (
    <>
      <Text style={st.h2}>Ready-made scenes</Text>
      <T dim style={{ fontSize: 13, marginTop: 2 }}>
        One tap sets the screen size{pc ? ' here and on the PC' : ''}.
      </T>
      <View style={st.tiles}>
        {scenes.map((s, i) => (
          <SceneTile key={s.id} s={s} phone={!pc} color={SCENE_COLORS[i % SCENE_COLORS.length]} selected={prefs.sceneId === s.id}
            onPress={() => { applyScene(s); done(s.name); }} onLong={() => removeScene(s)} />
        ))}
        <Pressable onPress={newScene} style={({ pressed }) => [st.tile, st.custom, pressed && { opacity: 0.7 }]}>
          <Text style={{ color: C.dim, fontSize: 26 }}>＋</Text>
          <Text style={{ color: C.text, fontSize: 15, fontWeight: '600', marginTop: 6 }}>Custom scene</Text>
          <Text style={{ color: C.dim, fontSize: 12, marginTop: 2 }}>Save what you have now</Text>
        </Pressable>
      </View>
      {prefs.custom.length > 0 && <T dim style={{ fontSize: 12, marginTop: 8 }}>Touch and hold one of your own scenes to delete it.</T>}
    </>
  );

  const threeD = (
    <>
      <Section title="3D videos on this iPhone" />
      <Group>
        <View style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
          <Segmented labels={['3D view (glasses in 3D)', '2D view (one eye)']} value={prefs.eyeView === 'both' ? 0 : 1}
            onChange={i => { setPrefs({ eyeView: i === 0 ? 'both' : 'left' }); local(i === 0 ? '3D view' : '2D view'); }} />
          <T dim style={{ fontSize: 12, marginTop: 8 }}>
            3D view sends side-by-side videos as they are, so the glasses' 3D mode gives each eye its half. 2D view shows one clean picture when the glasses stay in 2D.
          </T>
        </View>
      </Group>
    </>
  );

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: BOTTOM }}>
      <View style={{ flexDirection: 'row', gap: 8, paddingTop: 6 }}>
        <Chip label={`🕶 ${glassesLine}`} />
      </View>
      <Header title="Glasses" />

      {pc ? (
        <View style={[st.banner, { borderColor: '#2F5B3A' }]}>
          <Text style={{ fontSize: 18 }}>🟢</Text>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '600' }}>Connected to {r.pcName ?? 'your PC'}</T>
            <T dim style={{ fontSize: 12, marginTop: 2, lineHeight: 17 }}>Changes here go straight to the video playing on the PC and its glasses.</T>
          </View>
        </View>
      ) : <Preview />}

      {sceneTiles}

      {!pc ? (
        <>
          <Section title="Screen" />
          <Group>
            <Stepper label="Screen size" value={prefs.screenScale} display={`${Math.round(prefs.screenScale * 100)}%`} step={0.05} min={0.5} max={1}
              onChange={v => { setPrefs({ screenScale: v, sideView: false }); local(`Screen size ${Math.round(v * 100)}%`); }} />
            <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
              <T dim style={{ fontSize: 12, lineHeight: 17 }}>
                {prefs.sideView ? 'Side View is on. Changing the screen size goes back to the main view.'
                  : 'Make the picture smaller if the edges are hard to see. To watch it change on the glasses, use Screen in the player while a video plays.'}
              </T>
            </View>
          </Group>

          <Section title="Side View" />
          <SideView done={local} />

          {threeD}

          <Section title="On the glasses' own buttons" />
          <Group>
            <ListRow glyph="⧉" label="2D / 3D" value="Hold R1" />
            <ListRow glyph="◐" label="Lens tint" value="Press R1" />
            <ListRow glyph="🎨" label="Colour mode" value="L1 twice, then L+ / L−" />
            <ListRow glyph="☀︎" label="Brightness" value="L+ / L−" />
            <ListRow glyph="🔊" label="Volume" value="iPhone buttons" />
          </Group>
          <T dim style={{ fontSize: 12, marginTop: 6, marginLeft: 4, lineHeight: 17 }}>
            An iPhone app can't change these: VITURE's SDK has no iPhone version. Use the glasses' buttons for them.
          </T>

          <Section title="Watching on this iPhone" />
          <Group>
            {[
              'Plug the glasses into the iPhone’s USB-C port. The phone’s screen is copied to the glasses.',
              'Open a video from Video. The player turns sideways and fills the screen.',
              'For 3D (side-by-side) videos, hold R1 on the glasses to switch them to 3D.',
              'If the glasses stay in 2D, pick 2D view above so you see one clean picture.',
              'For Side View, tap Side View at the top of the player, or turn it on above.',
            ].map((t, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 10, padding: 14 }}>
                <Text style={{ color: C.accent, fontWeight: '700', width: 16 }}>{i + 1}</Text>
                <T style={{ flex: 1, lineHeight: 21 }}>{t}</T>
              </View>
            ))}
          </Group>
        </>
      ) : (
        <>
          <Segmented labels={['Screen', 'Colour and sound']} value={tab} onChange={setTab} />

          {tab === 0 ? (
            <>
              <Section title="Spatial screen on the PC" />
              <Group>
                {pc.screenSizeInches != null ? <>
                  <View style={{ paddingHorizontal: 14, paddingTop: 12 }}>
                    <Text style={st.label}>Placement</Text>
                    <Segmented labels={['Fixed', 'Anchor', 'Follow']} value={PLACEMENTS.indexOf(pc.placement ?? 'fixed')} disabled={!pc.appDrawnScreen}
                      onChange={i => { send({ cmd: 'placement', text: PLACEMENTS[i] }); done(['Fixed', 'Anchor', 'Follow'][i]); }} />
                    <T dim style={{ fontSize: 12, marginTop: 6, marginBottom: 4 }}>
                      {!pc.appDrawnScreen ? 'These glasses place the screen themselves: use their own button.'
                        : pc.headTracking === 'none' ? 'Anchor and Follow need head tracking from the Luma Ultra.'
                        : 'Anchor keeps the screen in one place in the room. Follow trails your head. Fixed rides with your head.'}
                    </T>
                  </View>
                  <Stepper label="Screen size" value={pc.screenSizeInches} display={`${Math.round(pc.screenSizeInches)}″`} step={SCREEN.size.step} min={SCREEN.size.min} max={SCREEN.size.max}
                    onChange={v => { send({ cmd: 'screenSize', value: v }); done(`Screen ${Math.round(v)}″`); }} />
                  <Stepper label="Distance" value={pc.screenDistanceMetres ?? 4} display={`${(pc.screenDistanceMetres ?? 4).toFixed(2)} m`} step={SCREEN.distance.step}
                    min={SCREEN.distance.min} max={SCREEN.distance.max} onChange={v => { send({ cmd: 'distance', value: v }); done(`Distance ${v.toFixed(2)} m`); }} />
                  <Stepper label="IPD" value={pc.ipdMm ?? 63} display={`${(pc.ipdMm ?? 63).toFixed(1)} mm`} step={SCREEN.ipd.step} min={SCREEN.ipd.min} max={SCREEN.ipd.max}
                    onChange={v => { send({ cmd: 'ipd', value: v }); done(`IPD ${v.toFixed(1)} mm`); }} />
                  <View style={{ paddingHorizontal: 14, paddingBottom: 6 }}>
                    <T dim style={{ fontSize: 12 }}>IPD is the distance between your pupils. The glasses' optics cover {SCREEN.ipd.opticsMin}–{SCREEN.ipd.opticsMax} mm.</T>
                  </View>
                </> : <>
                  <View style={{ paddingHorizontal: 14, paddingTop: 12 }}>
                    <Text style={st.label}>Mode</Text>
                    <Segmented labels={['Anchor', 'Follow', 'Wide']} value={0} onChange={() => { }} disabled />
                    <T dim style={{ fontSize: 12, marginTop: 6, marginBottom: 4 }}>Use the glasses' own button, or update the PC app for Anchor and Follow.</T>
                  </View>
                  <Stepper label="Screen size" value={pc.screenScale} display={`${Math.round(pc.screenScale * 100)}%`} step={0.05} min={0.3} max={1}
                    onChange={v => { send({ cmd: 'screenScale', value: v }); done(`Screen size ${Math.round(v * 100)}%`); }} />
                </>}
                <Stepper label="Depth" value={pc.depth} display={fmtDepth(pc.depth)} step={0.25} min={-5} max={5}
                  onChange={v => { setPrefs({ depth: v }); send({ cmd: 'depth', value: v }); done(`Depth ${fmtDepth(v)}`); }} />
                {pc.screenSizeInches != null && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingVertical: 10 }}>
                    <Chip label="Stabiliser" on={!!pc.stabiliser} onPress={() => { send({ cmd: 'stabiliser', flag: !pc.stabiliser }); done(pc.stabiliser ? 'Stabiliser off' : 'Stabiliser on'); }} />
                    <Chip label="Test pattern" on={!!pc.testPattern} onPress={() => { send({ cmd: 'testPattern', flag: !pc.testPattern }); done(pc.testPattern ? 'Test pattern off' : 'Test pattern'); }} />
                  </View>
                )}
                <ListRow glyph="⟲" label="Bring the screen back in front of you" onPress={() => send({ cmd: 'recenter' })} />
              </Group>

              {ctl && <>
                <Section title="Glasses display" />
                <Group>
                  <View style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
                    <Segmented labels={['2D', '3D (side by side)']} value={pc.glassesStereo == null ? -1 : pc.glassesStereo ? 1 : 0}
                      onChange={i => { send({ cmd: 'stereo', flag: i === 1 }); done(i === 1 ? 'Glasses in 3D' : 'Glasses in 2D'); }} />
                    <T dim style={{ fontSize: 12, marginTop: 8 }}>Switches the glasses plugged into the PC. The picture blinks for a second while they change.</T>
                  </View>
                  {(pc.glassesRefreshRates?.length ?? 0) > 0 && (
                    <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
                      <Text style={st.label}>Refresh rate</Text>
                      <Segmented labels={pc.glassesRefreshRates!.map(hz => `${hz} Hz`)} value={pc.glassesRefreshRates!.indexOf(pc.glassesRefreshHz ?? -1)}
                        onChange={i => { const hz = pc.glassesRefreshRates![i]; send({ cmd: 'refreshRate', value: hz }); done(`${hz} Hz`); }} />
                      <T dim style={{ fontSize: 12, marginTop: 6 }}>3D runs at 60 or 90 Hz.</T>
                    </View>
                  )}
                  {pc.headTracking != null && pc.headTracking !== 'none' && (
                    <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
                      <Text style={st.label}>Head tracking</Text>
                      <Segmented labels={['6DoF', '3DoF']} value={pc.headTracking === '3dof' ? 1 : 0}
                        onChange={i => { send({ cmd: 'sixDof', flag: i === 0 }); done(i === 0 ? '6DoF tracking' : '3DoF tracking'); }} />
                    </View>
                  )}
                  {pc.autoSideBySide != null && (
                    <ListRow glyph="⧉" label="Side by side while playing" value={pc.autoSideBySide ? 'On' : 'Off'}
                      onPress={() => { send({ cmd: 'autoSideBySide', flag: !pc.autoSideBySide }); done(pc.autoSideBySide ? 'Side by side while playing off' : 'Side by side while playing on'); }} />
                  )}
                </Group>
              </>}

              {pc.open && <>
                <Section title="3D format of the PC video" />
                <Group>
                  <View style={{ padding: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {LAYOUTS.map(([k, n]) => <Chip key={k} label={n} on={(pc.layoutOverride ?? 'auto') === k} onPress={() => { send({ cmd: 'layout', text: k }); done(`3D format ${n}`); }} />)}
                  </View>
                </Group>
              </>}

              <Section title="Side View on this iPhone" />
              <SideView done={local} />

              {threeD}
            </>
          ) : (
            <>
              <Section title="Colour" />
              <Group>
                {ctl ? (
                  <Stepper label="Brightness" value={pc.glassesBrightness ?? 4} display={String(pc.glassesBrightness ?? '—')} step={1} min={0} max={pc.glassesBrightnessMax ?? 9}
                    onChange={v => { send({ cmd: 'brightness', index: v }); done(`Brightness ${v}`); }} />
                ) : <ListRow glyph="☀︎" label="Brightness" value="On the glasses" disabled />}
                {ctl ? (
                  <View style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
                    <Text style={st.label}>{pc.glassesDimmingMax === 1 ? 'Lens tint' : 'Dimming'}</Text>
                    {pc.glassesDimmingMax === 1 ? (
                      <Segmented labels={['Clear', 'Tinted']} value={pc.glassesDimming ?? -1}
                        onChange={i => { send({ cmd: 'dimming', index: i }); done(i === 1 ? 'Lens tint on' : 'Lens tint off'); }} />
                    ) : (
                      <Segmented labels={['Clear', 'Medium', 'Dark']} value={pc.glassesDimming ?? -1}
                        onChange={i => { send({ cmd: 'dimming', index: i }); done(`Dimming ${['clear', 'medium', 'dark'][i]}`); }} />
                    )}
                  </View>
                ) : <ListRow glyph="◐" label="Dimming" value="On the glasses" disabled />}
                <ListRow glyph="🎨" label="Colour mode" value="On the glasses (L1 twice)" disabled />
              </Group>
              <T dim style={{ fontSize: 12, marginTop: 6, marginLeft: 4 }}>
                {ctl ? `Changes go straight to the ${pc.glassesModel ?? 'glasses'} plugged into your PC.`
                  : pc.glassesNote ?? 'Brightness and tint work when the glasses are plugged into the PC.'}
              </T>

              <Section title="Sound" />
              <Group>
                {ctl && (pc.glassesVolumeMax ?? 0) > 0 && (
                  <Stepper label="Glasses speaker" value={pc.glassesVolume ?? 4} display={String(pc.glassesVolume ?? '—')} step={1} min={0} max={pc.glassesVolumeMax!}
                    onChange={v => { send({ cmd: 'glassesVolume', index: v }); done(`Glasses speaker ${v}`); }} />
                )}
                <Stepper label="PC volume" value={pc.volume} display={`${Math.round(pc.volume * 100)}%`} step={0.05} min={0} max={1}
                  onChange={v => { send({ cmd: 'volume', value: v }); done(`Volume ${Math.round(v * 100)}%`); }} />
              </Group>
            </>
          )}
        </>
      )}
    </ScrollView>
    {toast && <View pointerEvents="none" style={st.toast}><T style={{ fontSize: 14, textAlign: 'center' }}>{toast}</T></View>}
    </View>
  );
}

/** Side View for the iPhone player: on or off, which corner, and how big. */
function SideView({ done }: { done: (what: string) => void }) {
  const prefs = usePrefs();
  const side = prefs.sideView;
  return (
    <Group>
      <View style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
        <Segmented labels={['Off', 'On']} value={side ? 1 : 0}
          onChange={i => { setPrefs({ sideView: i === 1 }); done(i === 1 ? `Side View, ${cornerName(prefs.sideCorner).toLowerCase()}` : 'Side View off'); }} />
        <CornerPicker value={prefs.sideCorner} on={side}
          onPick={k => { setPrefs({ sideView: true, sideCorner: k }); done(`Side View, ${cornerName(k).toLowerCase()}`); }} />
        <T dim style={{ fontSize: 12, marginTop: 8, lineHeight: 17 }}>
          A smaller picture in one corner, so you can see the room around it. Tap a corner to use it. 3D videos show in 2D, so keep the glasses in 2D.
        </T>
      </View>
      <Stepper label="Side View size" value={prefs.sideScale} display={`${Math.round(prefs.sideScale * 100)}%`} step={SIDE.step} min={SIDE.min} max={SIDE.max}
        onChange={v => { setPrefs({ sideScale: v, sideView: true }); done(`Side View size ${Math.round(v * 100)}%`); }} />
    </Group>
  );
}

/** A small picture of the view with one tappable box per corner. */
function CornerPicker({ value, on, onPick }: { value: Corner; on: boolean; onPick: (c: Corner) => void }) {
  return (
    <View style={st.picker}>
      {CORNERS.map(([k, n]) => {
        const sel = on && value === k;
        return (
          <Pressable key={k} accessibilityRole="button" accessibilityLabel={n} accessibilityState={{ selected: sel }} onPress={() => onPick(k)}
            style={({ pressed }) => [pictureBox({ screenScale: 1, sideView: true, sideCorner: k, sideScale: 0.34 }), st.corner,
              sel ? st.cornerOn : st.cornerOff, pressed && { opacity: 0.7 }]}>
            <Text style={{ color: sel ? C.onAccent : C.dim, fontSize: 12, fontWeight: '600' }}>{n}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Live preview of what the iPhone player will put on the glasses. The phone's screen is copied
 * to the glasses, so every change here is visible on them straight away.
 */
function Preview() {
  const prefs = usePrefs();
  const lib = useLibrary();
  const v = keepWatching(lib)[0] ?? sorted(lib)[0];
  const side = prefs.sideView;
  const sbs = prefs.eyeView === 'both' && !side;
  const pct = `${prefs.screenScale * 100}%` as const;
  const pic = (key: string) => v?.thumb
    ? <Image key={key} source={{ uri: v.thumb }} style={{ flex: 1 }} resizeMode="cover" />
    : <View key={key} style={{ flex: 1, backgroundColor: '#3A3A3C', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.dim }}>▶</Text></View>;
  return (
    <View style={{ marginTop: 12 }}>
      <View style={st.stage}>
        {side ? (
          <View style={[pictureBox(prefs), { flexDirection: 'row', borderRadius: 4, overflow: 'hidden' }]}>{pic('one')}</View>
        ) : (
          <View style={{ width: pct, height: pct, flexDirection: 'row', gap: sbs ? 2 : 0 }}>
            {sbs ? [pic('l'), pic('r')] : pic('one')}
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
        <T dim style={{ fontSize: 12, flex: 1 }}>
          {side
            ? `Preview: Side View, ${cornerName(prefs.sideCorner).toLowerCase()}, ${Math.round(prefs.sideScale * 100)}%`
            : `Preview: ${Math.round(prefs.screenScale * 100)}% screen · ${sbs ? '3D view, one picture per eye' : '2D view'}`}
        </T>
        {v && <Chip label="▶ Play on the glasses" on onPress={() => play(v)} />}
      </View>
    </View>
  );
}

const fmtDepth = (d: number) => (d > 0 ? '+' : '') + d.toFixed(2);
const PLACEMENTS: Placement[] = ['fixed', 'anchor', 'follow'];

function SceneTile({ s, phone, color, selected, onPress, onLong }: {
  s: Scene; phone: boolean; color: string; selected: boolean; onPress: () => void; onLong: () => void;
}) {
  return (
    <Pressable onPress={onPress} onLongPress={onLong} style={({ pressed }) => [st.tile, { backgroundColor: color }, pressed && { opacity: 0.8 }]}>
      {/* A darker lower half stands in for the PC's gradient. */}
      <View style={st.shade} />
      <Text style={{ fontSize: 24 }}>{s.glyph}</Text>
      <Text style={st.tileName} numberOfLines={1}>{s.name}</Text>
      <Text style={st.tileDetail} numberOfLines={1}>{phone ? `${Math.round(s.screenScale * 100)}% screen` : detail(s)}</Text>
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
  stage: { aspectRatio: 16 / 9, backgroundColor: '#000', borderRadius: 14, borderWidth: 1, borderColor: '#3A3A3C', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  picker: { aspectRatio: 16 / 9, backgroundColor: '#000', borderRadius: 12, borderWidth: 1, borderColor: '#3A3A3C', marginTop: 12, overflow: 'hidden' },
  corner: { alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  cornerOn: { backgroundColor: C.accent },
  cornerOff: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#48484A' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 10, borderWidth: 1 },
  toast: { position: 'absolute', left: 24, right: 24, bottom: 200, backgroundColor: 'rgba(44,44,46,0.97)', borderRadius: 14, padding: 12 },
});
