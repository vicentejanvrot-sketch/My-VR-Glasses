import { useEvent, useEventListener } from 'expo';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, s as ui } from '../components/ui';
import { effectiveLayout, find, LocalVideo, savePosition, update } from '../library';
import { is3D, Layout, LAYOUTS, layoutName } from '../stereo';
import { C, fmt } from '../theme';

/**
 * Full-screen player on the phone. With the glasses plugged in, iOS mirrors this screen to them.
 * Side-by-side files are shown as they are, so the glasses' own 3D mode splits them per eye;
 * "2D view" crops to the left eye for when the glasses are in 2D mode.
 */
export default function PlayerScreen({ video, onClose }: { video: LocalVideo; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [chrome, setChrome] = useState(true);
  const [eyeView, setEyeView] = useState<'both' | 'left'>('both');
  const [sheet, setSheet] = useState<null | 'layout' | 'audio' | 'subs'>(null);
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

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (Date.now() - lastSave.current > 5000 && player.duration > 0) {
      lastSave.current = Date.now();
      savePosition(item.id, currentTime, player.duration);
    }
  });
  useEventListener(player, 'playToEnd', () => { savePosition(item.id, player.duration, player.duration); onClose(); });

  const close = () => { if (player.duration > 0) savePosition(item.id, player.currentTime, player.duration); onClose(); };

  function flash(t: string) { setNotice(t); setTimeout(() => setNotice(n => (n === t ? null : n)), 4000); }
  function poke() {
    setChrome(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChrome(false), 4000);
  }
  useEffect(() => { poke(); return () => { if (hideTimer.current) clearTimeout(hideTimer.current); }; }, []);

  const skip = (sec: number) => { player.seekBy(sec); poke(); };
  const setLayout = (l: Layout) => { update(item.id, { layout: l }); setSheet(null); };

  // Crop to the left eye in "2D view": make the video twice as wide (SBS) or tall (OU) and clip.
  const crop = eyeView === 'left' && is3D(layout) && layout !== 'spatial';
  const cropStyle = !crop ? StyleSheet.absoluteFill
    : layout === 'overUnder' ? { position: 'absolute' as const, left: 0, top: 0, width: '100%' as const, height: '200%' as const }
      : { position: 'absolute' as const, left: 0, top: 0, width: '200%' as const, height: '100%' as const };

  const duration = player.duration || item.duration;
  return (
    <Modal visible animationType="fade" supportedOrientations={['landscape']} onRequestClose={close}>
      <View style={st.root}>
        <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
          <VideoView player={player} style={cropStyle} contentFit={crop ? 'fill' : 'contain'} nativeControls={false} allowsPictureInPicture />
        </View>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => (chrome ? setChrome(false) : poke())} />

        {notice && <View style={st.notice}><Text style={{ color: C.text }}>{notice}</Text></View>}

        {chrome && (
          <>
            <View style={[st.top, { paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]}>
              <Btn label="Close" onPress={close} />
              <Text style={st.title} numberOfLines={1}>{item.title}</Text>
              <Btn label={layoutName(layout)} onPress={() => setSheet('layout')} />
              {is3D(layout) && <Btn label={eyeView === 'both' ? '3D view' : '2D view'} on={eyeView === 'both'} onPress={() => setEyeView(v => (v === 'both' ? 'left' : 'both'))} />}
            </View>
            <View style={[st.bottom, { paddingLeft: insets.left + 12, paddingRight: insets.right + 12, paddingBottom: insets.bottom + 10 }]}>
              <Seek position={time.currentTime} duration={duration} onSeek={t => { player.currentTime = t; poke(); }} />
              <View style={[ui.row, { justifyContent: 'center' }]}>
                <Btn big label="−5m" onPress={() => skip(-300)} />
                <Btn big label="−30" onPress={() => skip(-30)} />
                <Btn big on label={isPlaying ? '❚❚' : '▶'} onPress={() => { isPlaying ? player.pause() : player.play(); poke(); }} />
                <Btn big label="+30" onPress={() => skip(30)} />
                <Btn big label="+5m" onPress={() => skip(300)} />
                <Btn label="Audio" disabled={audio.availableAudioTracks.length < 2} onPress={() => setSheet('audio')} />
                <Btn label="Subtitles" disabled={subs.availableSubtitleTracks.length === 0} onPress={() => setSheet('subs')} />
              </View>
            </View>
          </>
        )}

        <Modal visible={sheet !== null} transparent animationType="slide" supportedOrientations={['landscape']} onRequestClose={() => setSheet(null)}>
          <Pressable style={st.sheetBg} onPress={() => setSheet(null)}>
            <View style={st.sheet}>
              <ScrollView contentContainerStyle={{ gap: 8 }}>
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
            </View>
          </Pressable>
        </Modal>
      </View>
    </Modal>
  );
}

/** Tap-to-seek bar: touch anywhere on it to jump there. */
export function Seek({ position, duration, onSeek }: { position: number; duration: number; onSeek: (t: number) => void }) {
  const [w, setW] = useState(1);
  const pct = duration > 0 ? Math.min(1, position / duration) : 0;
  return (
    <View style={{ marginBottom: 8 }}>
      <Pressable onLayout={e => setW(e.nativeEvent.layout.width)} onPress={e => duration > 0 && onSeek((e.nativeEvent.locationX / w) * duration)} style={st.bar}>
        <View style={[st.fill, { width: `${pct * 100}%` }]} />
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={st.time}>{fmt(position)}</Text>
        <Text style={st.time}>{fmt(duration)}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', top: 10, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: C.text, fontSize: 16, fontWeight: '600' },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(11,13,18,0.75)', paddingTop: 10 },
  bar: { height: 22, justifyContent: 'center', backgroundColor: 'transparent' },
  fill: { height: 4, backgroundColor: C.accent, borderRadius: 2 },
  time: { color: C.dim, fontSize: 12, fontVariant: ['tabular-nums'] },
  notice: { position: 'absolute', top: 70, alignSelf: 'center', backgroundColor: 'rgba(21,25,36,0.9)', padding: 10, borderRadius: 10 },
  sheetBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, width: '60%', maxHeight: '80%' },
});
