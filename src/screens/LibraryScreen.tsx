import React, { useEffect, useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, FlatList, Image, Modal, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { Btn, T, s as ui } from '../components/ui';
import { addFromFiles, addFromPhotos, addLink, effectiveLayout, LocalVideo, removeItem, rescan, sorted, update, useLibrary } from '../library';
import { is3D, Layout, LAYOUTS, layoutName } from '../stereo';
import { C, fmt } from '../theme';
import PlayerScreen from './PlayerScreen';

/** The phone's own videos: everything in the app's Documents folder plus saved links. */
export default function LibraryScreen() {
  const all = useLibrary();
  const [query, setQuery] = useState('');
  const [playing, setPlaying] = useState<LocalVideo | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted(all).filter(v => !q || v.title.toLowerCase().includes(q));
  }, [all, query]);

  async function run(f: () => Promise<void>) {
    setBusy(true);
    try { await f(); } catch (e) { Alert.alert('Could not add', String((e as Error).message ?? e)); }
    finally { setBusy(false); }
  }

  function add() {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['From Files', 'From Photos', 'Add a link', 'Cancel'], cancelButtonIndex: 3, title: 'Add videos' },
      i => {
        if (i === 0) void run(addFromFiles);
        if (i === 1) void run(addFromPhotos);
        if (i === 2) setLinkOpen(true);
      });
  }

  function more(v: LocalVideo) {
    const options = ['Play from start', '3D format…', v.kind === 'file' ? 'Delete from phone' : 'Remove link', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      { options, cancelButtonIndex: 3, destructiveButtonIndex: 2, title: v.title },
      i => {
        if (i === 0) { update(v.id, { resume: 0 }); setPlaying({ ...v, resume: 0 }); }
        if (i === 1) pickLayout(v);
        if (i === 2) Alert.alert(options[2] + '?', v.title, [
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

  return (
    <View style={{ flex: 1 }}>
      <View style={st.top}>
        <TextInput
          value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={C.dim}
          style={st.search} clearButtonMode="while-editing" autoCorrect={false}
        />
        <Btn label={busy ? '…' : '+ Add'} onPress={add} on disabled={busy} />
      </View>
      <FlatList
        data={list}
        keyExtractor={v => v.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void rescan()} tintColor={C.dim} />}
        ListEmptyComponent={<Empty onAdd={add} />}
        renderItem={({ item }) => <Tile v={item} onPress={() => setPlaying(item)} onLong={() => more(item)} />}
      />
      <LinkDialog open={linkOpen} onClose={() => setLinkOpen(false)} onAdd={(url, title) => {
        try { const v = addLink(url, title); setLinkOpen(false); setPlaying(v); }
        catch (e) { Alert.alert('Link not added', String((e as Error).message)); }
      }} />
      {playing && (
        <Modal visible animationType="fade" supportedOrientations={['landscape', 'portrait']} onRequestClose={() => setPlaying(null)}>
          <PlayerScreen video={playing} onClose={() => setPlaying(null)} />
        </Modal>
      )}
    </View>
  );
}

function Tile({ v, onPress, onLong }: { v: LocalVideo; onPress: () => void; onLong: () => void }) {
  const l = effectiveLayout(v);
  const progress = v.duration > 0 && v.resume > 0 ? v.resume / v.duration : 0;
  return (
    <Pressable onPress={onPress} onLongPress={onLong} style={({ pressed }) => [st.tile, pressed && { opacity: 0.8 }]}>
      <View style={st.cover}>
        {v.thumb ? <Image source={{ uri: v.thumb }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          : <Text style={{ color: C.dim, fontSize: 28 }}>{v.kind === 'link' ? '🔗' : '▶'}</Text>}
        {is3D(l) && <Text style={st.badge}>{layoutName(l)}</Text>}
        {progress > 0 && <View style={[st.progress, { width: `${Math.min(100, progress * 100)}%` }]} />}
      </View>
      <T numberOfLines={2} style={{ marginTop: 6, fontSize: 14 }}>{v.title}</T>
      <T dim style={{ fontSize: 12, marginTop: 2 }}>
        {v.duration ? fmt(v.duration) : v.kind === 'link' ? 'Link' : ' '}
        {v.resume > 0 ? `  ·  ${fmt(v.resume)} watched` : ''}
      </T>
    </Pressable>
  );
}

function Empty({ onAdd }: { onAdd: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }}>
      <Text style={{ fontSize: 44 }}>🕶️</Text>
      <T style={{ fontSize: 18, marginTop: 12, textAlign: 'center' }}>No videos on this phone yet</T>
      <T dim style={{ textAlign: 'center', marginTop: 8, lineHeight: 21 }}>
        Add videos from Files or Photos, save a link, or copy files into "My VR Glasses" from your PC with the Files app or Finder.
      </T>
      <Btn label="+ Add videos" onPress={onAdd} on style={{ marginTop: 18 }} />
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
          <T style={{ fontSize: 18 }}>Add a video link</T>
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
  top: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8, alignItems: 'center' },
  search: { flex: 1, backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 12, color: C.text, paddingHorizontal: 12, height: 44, fontSize: 15 },
  tile: { flex: 1, maxWidth: '50%' },
  cover: { aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: C.card, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  badge: { position: 'absolute', top: 6, left: 6, backgroundColor: C.accent, color: C.onAccent, fontSize: 11, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  progress: { position: 'absolute', left: 0, bottom: 0, height: 3, backgroundColor: C.accent },
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  input: { backgroundColor: C.bg, borderColor: C.line, borderWidth: 1, borderRadius: 10, color: C.text, paddingHorizontal: 12, height: 44, marginTop: 10, fontSize: 15 },
});
