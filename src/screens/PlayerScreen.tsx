import { useEvent, useEventListener } from 'expo';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DropGrid, useSideDrag } from '../components/SideDrag';
import SidePicker from '../components/SidePicker';
import { Btn, Chip, Round, Stepper, s as ui } from '../components/ui';
import { effectiveLayout, find, LocalVideo, savePosition, toggleFavourite, update, useLibrary } from '../library';
import { allScenes, applyScene, CANVAS, onRightEdge, pictureLayout, positionName, setPrefs, SIDE, usePrefs } from '../scenes';
import { is3D, Layout, LAYOUTS, layoutName } from '../stereo';
import { C, fmt, SCENE_COLORS } from '../theme';

/**
 * Full-screen player on the phone. With the glasses plugged in, iOS mirrors this screen to them.
 * Side-by-side files are shown as they are, so the glasses' own 3D mode splits them per eye;
 * "2D view" crops to the left eye for when the glasses are in 2D mode.
 * Side View moves a smaller picture to one of eight spots around the edge and shows 3D files in 2D,
 * like the Beast's Side Mode.
 * It is drawn as a full-screen layer over the app, not a Modal: a landscape Modal on iOS can keep
 * its portrait touch area, which left the buttons on the right side dead.
 */
export default function PlayerScreen({ video, onClose }: { video: LocalVideo; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [chrome, setChrome] = useState(true);
  const prefs = usePrefs();
  useLibrary(); // re-render when favourites or the 3D format change
  const eyeView = prefs.eyeView;
  const side = prefs.sideView;
  const setEyeView = (f: (v: 'both' | 'left') => 'both' | 'left') => setPrefs({ eyeView: f(eyeView) });
  const [sheet, setSheet] = useState<null | 'layout' | 'audio' | 'subs' | 'screen'>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSave = useRef(0);
  const item = find(video.id) ?? video;
  const layout = effectiveLayout(item);

  const player = useVideoPlayer({ uri: video.uri, metadata: { title: video.title } }, p => {
    p.timeUpdateEventInterval = 0.5;
    p.showNowPlayingNotification = true;
    p.allowsExternalPlayback = true;
    p.keepScreenOnWhilePlaying = true;
  });

  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const time = useEvent(player, 'timeUpdate', { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 });
  const audio = useEvent(player, 'availableAudioTracksChange', { availableAudioTracks: player.availableAudioTracks });
  const subs = useEvent(player, 'availableSubtitleTracksChange', { availableSubtitleTracks: player.availableSubtitleTracks });

  useEffect(() => {
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    return () => { void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP); };
  }, []);

  // Resume and start once the file is ready.
  const started = useRef(false);
  useEffect(() => {
    if (status === 'readyToPlay' && !started.current) {
      started.current = true;
      const d = player.duration;
      if (item.resume > 5 && (!d || item.resume < d - 20)) {
        player.currentTime = item.resume;
        flash(`Resumed at ${fmt(item.resume)}`);
      }
      if (d && !item.duration) update(item.id, { duration: d });
      if (layout === 'overUnder') flash('Over-Under shows in 2D on the phone for now.');
      player.play();
    }
    if (status === 'error') flash("This video can't be played on iPhone (MP4, M4V and MOV with H.264 or HEVC work).");
  }, [status]);

  // Side View has no room for two eye pictures, so 3D files show one eye, as on the Beast.
  useEffect(() => {
    if (side && is3D(layout) && layout !== 'spatial' && eyeView === 'both') flash('Side View shows 3D videos in 2D. Keep the glasses in 2D.');
  }, [side]);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (Date.now() - lastSave.current > 5000 && player.duration > 0) {
      lastSave.current = Date.now();
      savePosition(item.id, currentTime, player.duration);
    }
  });
  useEventListener(player, 'playToEnd', () => { savePosition(item.id, player.duration, player.duration); onClose(); });

  const close = () => { if (player.duration > 0) savePosition(item.id, player.currentTime, player.duration); onClose(); };

  // Android back button: close the open panel first, then the player.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (sheet) setSheet(null); else close(); return true; });
    return () => sub.remove();
  }, [sheet]);

  function flash(t: string) { setNotice(t); setTimeout(() => setNotice(n => (n === t ? null : n)), 4000); }
  function poke() {
    setChrome(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChrome(false), 4000);
  }
  useEffect(() => { poke(); return () => { if (hideTimer.current) clearTimeout(hideTimer.current); }; }, []);

  const skip = (sec: number) => { player.seekBy(sec); poke(); };
  const setLayout = (l: Layout) => { update(item.id, { layout: l }); setSheet(null); };
  // The Screen panel sits on the side away from the picture, with no dimming, so changes show live.
  const panelOnLeft = side && onRightEdge(prefs.sidePosition);
  const toggleSide = () => {
    setPrefs({ sideView: !side });
    flash(side ? 'Main view' : `Side View, ${positionName(prefs.sidePosition).toLowerCase()}`);
    poke();
  };

  // Crop to the left eye in "2D view" or Side View: make the video twice as wide (SBS) or tall (OU) and clip.
  const crop = (eyeView === 'left' || side) && is3D(layout) && layout !== 'spatial';
  const cropStyle = !crop ? StyleSheet.absoluteFill
    : layout === 'overUnder' ? { position: 'absolute' as const, left: 0, top: 0, width: '100%' as const, height: '200%' as const }
      : { position: 'absolute' as const, left: 0, top: 0, width: '200%' as const, height: '100%' as const };

  const duration = player.duration || item.duration;
  const pic = pictureLayout(prefs);
  // In Side View the small picture can be dragged to another spot; dropped in the middle it fills
  // the screen again. A tap on it still shows or hides the buttons.
  const wrapAt = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const boxAt = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const sideDrag = useSideDrag(() => {
    const w = wrapAt.current, b = boxAt.current;
    return b.w ? { cx: w.x + b.x + b.w / 2, cy: w.y + b.y + b.h / 2, W: w.w + 2 * w.x, H: w.h + 2 * w.y } : null;
  }, prefs.sidePosition, `${side}-${prefs.sidePosition}-${prefs.sideScale}-${prefs.screenScale}`, () => (chrome ? setChrome(false) : poke()));
  return (
    <View style={st.root}>
        <StatusBar hidden />
        {/* One box for both modes, so the video keeps playing without a reload when Side View changes. */}
        <View style={pic.wrap} pointerEvents="none">
          <Animated.View style={[pic.box, { overflow: 'hidden', transform: sideDrag.drag.getTranslateTransform() }]}>
            <VideoView player={player} style={cropStyle} contentFit={crop ? 'fill' : 'contain'} nativeControls={false} allowsPictureInPicture />
          </Animated.View>
        </View>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => (chrome ? setChrome(false) : poke())} />
        {/* A see-through copy of the small picture on top, to press and drag it by. */}
        {side && (
          <View style={pic.wrap} pointerEvents="box-none"
            onLayout={e => { const l = e.nativeEvent.layout; wrapAt.current = { x: l.x, y: l.y, w: l.width, h: l.height }; }}>
            <Animated.View {...sideDrag.handlers} accessible accessibilityLabel="Small picture. Drag it to move it"
              style={[pic.box, { transform: sideDrag.drag.getTranslateTransform() }]}
              onLayout={e => { const l = e.nativeEvent.layout; boxAt.current = { x: l.x, y: l.y, w: l.width, h: l.height }; }} />
          </View>
        )}
        <DropGrid target={sideDrag.target} />

        {notice && <View style={st.notice}><Text style={{ color: C.text, fontSize: 12 }}>{notice}</Text></View>}

        {chrome && (
          <>
            <View style={[st.top, { paddingLeft: insets.left + 14, paddingRight: insets.right + 14 }]}>
              <Round glyph="✕" size={40} onPress={close} label="Close" />
              <View style={{ flex: 1 }}>
                <Text style={st.title} numberOfLines={1}>{item.title}</Text>
                <Text style={st.sub} numberOfLines={1}>
                  {layoutName(layout)}{is3D(layout) ? (eyeView === 'both' && !side ? ' · 3D view' : ' · 2D view') : ''}{side ? ' · Side View' : ''}
                </Text>
              </View>
              <Round glyph={item.favourite ? '★' : '☆'} size={40} onPress={() => toggleFavourite(item.id)} label="Favourite" />
              <Chip label="3D format" onPress={() => setSheet('layout')} />
              {is3D(layout) && !side && <Chip label={eyeView === 'both' ? '3D view' : '2D view'} on={eyeView === 'both'} onPress={() => setEyeView(v => (v === 'both' ? 'left' : 'both'))} />}
              <Chip label="Side View" on={side} onPress={toggleSide} />
              <Chip label="Screen" onPress={() => setSheet('screen')} />
            </View>
            <View style={[st.bottom, { paddingLeft: insets.left + 18, paddingRight: insets.right + 18, paddingBottom: insets.bottom + 12 }]}>
              <Seek position={time.currentTime} duration={duration} onSeek={t => { player.currentTime = t; poke(); }} />
              <View style={st.transport}>
                <Chip label="Audio" onPress={() => { if (audio.availableAudioTracks.length > 1) setSheet('audio'); }} style={audio.availableAudioTracks.length < 2 ? { opacity: 0.35 } : undefined} />
                <View style={{ flex: 1 }} />
                <Round glyph="«" size={44} label="Back 5 minutes" onPress={() => skip(-300)} />
                <Round glyph="↺" size={48} label="Back 30 seconds" onPress={() => skip(-30)} />
                <Round glyph={isPlaying ? '❚❚' : '▶'} size={64} primary label={isPlaying ? 'Pause' : 'Play'} onPress={() => { isPlaying ? player.pause() : player.play(); poke(); }} />
                <Round glyph="↻" size={48} label="Forward 30 seconds" onPress={() => skip(30)} />
                <Round glyph="»" size={44} label="Forward 5 minutes" onPress={() => skip(300)} />
                <View style={{ flex: 1 }} />
                <Chip label="Subtitles" onPress={() => { if (subs.availableSubtitleTracks.length) setSheet('subs'); }} style={subs.availableSubtitleTracks.length === 0 ? { opacity: 0.35 } : undefined} />
              </View>
            </View>
          </>
        )}

        {sheet !== null && (
          <Pressable style={[st.sheetBg, sheet === 'screen' && { backgroundColor: 'transparent' }]} onPress={() => setSheet(null)}>
            {/* Taps inside the panel stay in the panel. */}
            <Pressable onPress={() => { }}
              style={sheet === 'screen' ? [st.panel, panelOnLeft ? { left: insets.left + 12 } : { right: insets.right + 12 }] : st.sheet}>
              <ScrollView contentContainerStyle={{ gap: 8 }}>
                {sheet === 'screen' && <>
                  <Text style={st.sheetTitle}>Scenes</Text>
                  <View style={ui.row}>
                    {allScenes(prefs).map((sc, i) => <Chip key={sc.id} label={`${sc.glyph} ${sc.name}`} on={prefs.sceneId === sc.id} color={SCENE_COLORS[i % SCENE_COLORS.length]} onPress={() => applyScene(sc)} />)}
                  </View>
                  <Stepper label="Screen size" value={prefs.screenScale} display={`${Math.round(prefs.screenScale * 100)}%`} step={0.05} min={0.5} max={1}
                    onChange={v => setPrefs({ screenScale: v, sideView: false })} />
                  <Text style={[st.sheetTitle, { marginTop: 8 }]}>Side View</Text>
                  <Text style={st.sheetNote}>Tap where you want the picture, or drag the small picture. Main puts it back in the centre. 3D videos show in 2D.</Text>
                  <SidePicker value={prefs.sidePosition} on={side}
                    onPick={k => setPrefs({ sideView: true, sidePosition: k })} onMain={() => setPrefs({ sideView: false })} />
                  <Stepper label="Side View size" value={prefs.sideScale} display={`${Math.round(prefs.sideScale * 100)}%`} step={SIDE.step} min={SIDE.min} max={SIDE.max}
                    onChange={v => setPrefs({ sideScale: v, sideView: true })} />
                  <Stepper label="Canvas size (whole app)" value={prefs.canvasScale} display={`${Math.round(prefs.canvasScale * 100)}%`} step={CANVAS.step} min={CANVAS.min} max={CANVAS.max}
                    onChange={v => setPrefs({ canvasScale: v })} />
                </>}
                {sheet === 'layout' && <Text style={st.sheetTitle}>3D format</Text>}
                {sheet === 'audio' && <Text style={st.sheetTitle}>Voice track</Text>}
                {sheet === 'subs' && <Text style={st.sheetTitle}>Subtitles</Text>}
                {sheet === 'layout' && LAYOUTS.map(([k, n]) => <Btn key={k} label={k === 'auto' ? `Auto (${layoutName(item.detected)})` : n} on={item.layout === k} onPress={() => setLayout(k)} />)}
                {sheet === 'audio' && audio.availableAudioTracks.map((t, i) => (
                  <Btn key={i} label={t.label || t.language || `Track ${i + 1}`} on={player.audioTrack?.id === t.id && player.audioTrack?.label === t.label}
                    onPress={() => { player.audioTrack = t; update(item.id, { audioTrack: t.id ?? t.label }); setSheet(null); }} />
                ))}
                {sheet === 'subs' && [
                  <Btn key="off" label="Off" on={!player.subtitleTrack} onPress={() => { player.subtitleTrack = null; update(item.id, { subtitleTrack: undefined }); setSheet(null); }} />,
                  ...subs.availableSubtitleTracks.map((t, i) => (
                    <Btn key={i} label={t.label || t.language || `Track ${i + 1}`} on={player.subtitleTrack?.label === t.label}
                      onPress={() => { player.subtitleTrack = t; update(item.id, { subtitleTrack: t.id ?? t.label }); setSheet(null); }} />
                  )),
                ]}
              </ScrollView>
            </Pressable>
          </Pressable>
        )}
    </View>
  );
}

/** Tap-to-seek bar: touch anywhere on it to jump there. */
export function Seek({ position, duration, onSeek }: { position: number; duration: number; onSeek: (t: number) => void }) {
  const [w, setW] = useState(1);
  const pct = duration > 0 ? Math.min(1, position / duration) : 0;
  return (
    <View style={{ marginBottom: 8 }}>
      <Pressable onLayout={e => setW(e.nativeEvent.layout.width)} onPress={e => duration > 0 && onSeek((e.nativeEvent.locationX / w) * duration)} style={st.bar}>
        <View style={st.rail}><View style={[st.fill, { width: `${pct * 100}%` }]} /></View>
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={st.time}>{fmt(position)}</Text>
        <Text style={st.time}>{fmt(duration)}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000', zIndex: 100, elevation: 100 },
  top: { position: 'absolute', top: 10, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: C.text, fontSize: 15, fontWeight: '700' },
  sub: { color: C.dim, fontSize: 10, marginTop: 1 },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sheetTitle: { color: C.text, fontSize: 15, fontWeight: '700', marginBottom: 4 },
  sheetNote: { color: C.dim, fontSize: 11, marginTop: -4, marginBottom: 2 },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.6)', paddingTop: 12 },
  bar: { height: 22, justifyContent: 'center' },
  rail: { height: 4, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: C.accent, borderRadius: 2 },
  time: { color: C.dim, fontSize: 10, fontVariant: ['tabular-nums'] },
  notice: { position: 'absolute', top: 70, alignSelf: 'center', backgroundColor: 'rgba(28,28,30,0.92)', padding: 10, borderRadius: 12 },
  sheetBg: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, width: '64%', maxHeight: '85%' },
  panel: { position: 'absolute', top: 10, bottom: 10, width: '40%', backgroundColor: 'rgba(28,28,30,0.96)', borderRadius: 18, padding: 14 },
});
