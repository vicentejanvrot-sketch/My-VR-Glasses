import React, { useEffect, useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Badge, Btn, Chip, Header, Round, SectionHeader, T, s as ui } from '../components/ui';
import {
  addFromFiles, addFromPhotos, addLink, effectiveLayout, keepWatching, LocalVideo, removeItem, rescan, sorted, toggleFavourite, update, useLibrary,
} from '../library';
import { play } from '../playback';
import { allScenes, applyScene, usePrefs } from '../scenes';
import { is3D, Layout, LAYOUTS, layoutName } from '../stereo';
import { BOTTOM, C, date, fmt, short } from '../theme';

/** The phone's own videos, in rows like the PC app: keep watching, 3D, favourites, everything. */
export default function LibraryScreen() {
  const all = useLibrary();
  const prefs = usePrefs();
  const [query, setQuery] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState<null | 'all' | '3d' | 'fav'>(null);

  const list = useMemo(() => sorted(all), [all]);
  const q = query.trim().toLowerCase();
  const found = q ? list.filter(v => v.title.toLowerCase().includes(q)) : null;
  const watching = keepWatching(list);
  const threeD = list.filter(v => is3D(effectiveLayout(v)));
  const favs = list.filter(v => v.favourite);
  const scene = allScenes(prefs).find(s => s.id === prefs.sceneId);

  async function run(f: () => Promise<void>) {
    setBusy(true);
    try { await f(); } catch (e) { Alert.alert('Could not add', String((e as Error).message ?? e)); }
    finally { setBusy(false); }
  }

  function add() {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['From Files', 'From Photos', 'Add a link', 'Look for new files', 'Cancel'], cancelButtonIndex: 4, title: 'Add videos' },
      i => {
        if (i === 0) void run(addFromFiles);
        if (i === 1) void run(addFromPhotos);
        if (i === 2) setLinkOpen(true);
        if (i === 3) void run(rescan);
      });
  }

  function pickScene() {
    const scenes = allScenes(prefs);
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...scenes.map(s => (s.id === prefs.sceneId ? `✓ ${s.name}` : s.name)), 'Cancel'], cancelButtonIndex: scenes.length, title: 'Scenes' },
      i => { if (i < scenes.length) applyScene(scenes[i]); });
  }

  function more(v: LocalVideo) {
    const options = ['Play', 'Play from start', v.favourite ? 'Remove from Favourites' : 'Add to Favourites', '3D format…', v.kind === 'file' ? 'Delete from phone' : 'Remove link', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      { options, cancelButtonIndex: 5, destructiveButtonIndex: 4, title: v.title },
      i => {
        if (i === 0) play(v);
        if (i === 1) { update(v.id, { resume: 0 }); play({ ...v, resume: 0 }); }
        if (i === 2) toggleFavourite(v.id);
        if (i === 3) pickLayout(v);
        if (i === 4) Alert.alert(options[4] + '?', v.title, [
          { text: 'Cancel', style: 'cancel' },
          { text: v.kind === 'file' ? 'Delete' : 'Remove', style: 'destructive', onPress: () => removeItem(v.id) },
        ]);
      });
  }

  function pickLayout(v: LocalVideo) {
    const opts = LAYOUTS.map(([k, n]) => (k === 'auto' ? `Auto (${layoutName(v.detected)})` : n));
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...opts, 'Cancel'], cancelButtonIndex: opts.length, title: '3D format' },
      i => { if (i < opts.length) update(v.id, { layout: LAYOUTS[i][0] as Layout }); });
  }

  const grid = (items: LocalVideo[]) => (
    <View style={st.grid}>{items.map(v => <Poster key={v.id} v={v} wide={false} grid onPress={() => play(v)} onLong={() => more(v)} />)}</View>
  );
  const rowOf = (items: LocalVideo[]) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }} style={{ marginRight: -16 }}>
      {items.map(v => <Poster key={v.id} v={v} wide={false} onPress={() => play(v)} onLong={() => more(v)} />)}
    </ScrollView>
  );

  const full = showAll && { all: ['All videos', list], '3d': ['3D', threeD], fav: ['Favourites', favs] }[showAll] as [string, LocalVideo[]];

  return (
    <View style={{ flex: 1 }}>
      <View style={st.top}>
        <Chip label={`◎ ${scene?.name ?? 'Scenes'} ▾`} onPress={pickScene} />
        <TextInput
          value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={C.dim}
          style={st.search} clearButtonMode="while-editing" autoCorrect={false}
        />
        <Round glyph={busy ? '…' : '+'} size={36} onPress={add} disabled={busy} label="Add videos" />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: BOTTOM, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void rescan()} tintColor={C.dim} />}
      >
        {full ? (
          <>
            <Header title={full[0]} right={<Btn label="Done" onPress={() => setShowAll(null)} />} />
            {grid(full[1])}
          </>
        ) : found ? (
          <>
            <SectionHeader title="Results" count={found.length} />
            {found.length ? grid(found) : <T dim>No videos match “{query.trim()}”.</T>}
          </>
        ) : list.length === 0 ? (
          <>
            <Header title="Video" />
            <Empty onAdd={add} />
          </>
        ) : (
          <>
            <Header title="Video" />
            {watching.length > 0 && <>
              <SectionHeader title="Keep watching" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }} style={{ marginRight: -16 }}>
                {watching.map(v => <Poster key={v.id} v={v} wide onPress={() => play(v)} onLong={() => more(v)} />)}
              </ScrollView>
            </>}
            {threeD.length > 0 && <>
              <SectionHeader title="3D" count={threeD.length} action={threeD.length > 4 ? 'See all' : undefined} onAction={() => setShowAll('3d')} />
              {rowOf(threeD)}
            </>}
            {favs.length > 0 && <>
              <SectionHeader title="Favourites" count={favs.length} action={favs.length > 4 ? 'See all' : undefined} onAction={() => setShowAll('fav')} />
              {rowOf(favs)}
            </>}
            <SectionHeader title="All videos" count={list.length} />
            {grid(list)}
            <T dim style={{ fontSize: 12, marginTop: 14, textAlign: 'center' }}>Touch and hold a video for more options.</T>
          </>
        )}
      </ScrollView>

      <LinkDialog open={linkOpen} onClose={() => setLinkOpen(false)} onAdd={(url, title) => {
        try { const v = addLink(url, title); setLinkOpen(false); play(v); }
        catch (e) { Alert.alert('Link not added', String((e as Error).message)); }
      }} />
    </View>
  );
}

/** Portrait poster (rows and grid) or wide card (Keep watching). */
function Poster({ v, wide, grid, onPress, onLong }: { v: LocalVideo; wide: boolean; grid?: boolean; onPress: () => void; onLong: () => void }) {
  const l = effectiveLayout(v);
  const progress = v.duration > 0 && v.resume > 0 ? v.resume / v.duration : 0;
  const size = wide ? st.wide : grid ? st.gridItem : st.portrait;
  return (
    <Pressable onPress={onPress} onLongPress={onLong} style={({ pressed }) => [size, pressed && { opacity: 0.75 }]}>
      <View style={[st.cover, wide ? { aspectRatio: 16 / 9 } : { aspectRatio: 150 / 210 }]}>
        {v.thumb ? <Image source={{ uri: v.thumb }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          : <Text style={{ color: C.dim, fontSize: 28 }}>{v.kind === 'link' ? '🔗' : '▶'}</Text>}
        <View style={st.badges}>
          {is3D(l) && <Badge label="3D" />}
          {v.favourite && <Badge label="★" color="#FFFFFF" text="#000" />}
          {v.kind === 'link' && <Badge label="LINK" color={C.raised} text={C.text} />}
        </View>
        {wide && (
          <View style={st.wideFoot}>
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '600' }}>{v.duration ? `${short(v.duration - v.resume)} left` : `${fmt(v.resume)} watched`}</Text>
          </View>
        )}
        {progress > 0 && <View style={st.track}><View style={[st.fill, { width: `${Math.min(100, progress * 100)}%` }]} /></View>}
      </View>
      <Text numberOfLines={2} style={st.title}>{v.title}</Text>
      {!wide && <Text style={st.meta}>{date(v.addedAt)}{v.duration ? `  ·  ${short(v.duration)}` : ''}</Text>}
    </Pressable>
  );
}

function Empty({ onAdd }: { onAdd: () => void }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', padding: 30, marginTop: 40 }}>
      <Text style={{ fontSize: 44 }}>🕶️</Text>
      <T style={{ fontSize: 18, marginTop: 12, textAlign: 'center', fontWeight: '600' }}>No videos on this phone yet</T>
      <T dim style={{ textAlign: 'center', marginTop: 8, lineHeight: 21 }}>
        Add videos from Files or Photos, save a link, or copy files into "My VR Glasses" from your PC with the Files app or Finder.
      </T>
      <Btn label="Add videos" onPress={onAdd} on style={{ marginTop: 18, paddingHorizontal: 24 }} />
    </View>
  );
}

function LinkDialog({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (url: string, title?: string) => void }) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  useEffect(() => { if (open) { setUrl(''); setTitle(''); } }, [open]);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.dim}>
        <View style={[ui.card, { width: '88%' }]}>
          <T style={{ fontSize: 18, fontWeight: '600' }}>Add a video link</T>
          <T dim style={{ marginTop: 4, fontSize: 13 }}>A direct link to an MP4/MOV file or an HLS (.m3u8) stream.</T>
          <TextInput value={url} onChangeText={setUrl} placeholder="https://…" placeholderTextColor={C.dim}
            autoCapitalize="none" autoCorrect={false} keyboardType="url" style={st.input} autoFocus />
          <TextInput value={title} onChangeText={setTitle} placeholder="Title (optional)" placeholderTextColor={C.dim} style={st.input} />
          <View style={[ui.row, { justifyContent: 'flex-end', marginTop: 14 }]}>
            <Btn label="Cancel" onPress={onClose} />
            <Btn label="Add and play" on onPress={() => onAdd(url, title)} disabled={!url.trim()} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 6, alignItems: 'center' },
  search: { flex: 1, backgroundColor: C.card, borderRadius: 18, color: C.text, paddingHorizontal: 14, height: 36, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  portrait: { width: 120 },
  gridItem: { width: '30.5%' },
  wide: { width: 260 },
  cover: { borderRadius: 12, backgroundColor: C.card, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  badges: { position: 'absolute', top: 6, left: 6, flexDirection: 'row', gap: 4 },
  wideFoot: { position: 'absolute', left: 8, bottom: 9, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.25)' },
  fill: { height: 3, backgroundColor: C.accent },
  title: { color: C.text, fontSize: 13, fontWeight: '500', marginTop: 6 },
  meta: { color: C.dim, fontSize: 11, marginTop: 2 },
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  input: { backgroundColor: C.bg, borderRadius: 10, color: C.text, paddingHorizontal: 12, height: 44, marginTop: 10, fontSize: 15 },
});
