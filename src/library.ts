import { Directory, File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { useSyncExternalStore } from 'react';
import { detectLayout, Layout, titleFromName } from './stereo';
import { loadList, save } from './storage';

// The phone's own library. Files copied into the app (Finder/iTunes file sharing, the Files app,
// AirDrop "Open in", or Add from Files/Photos) live in the app's Documents folder and show up by themselves.

export type LocalVideo = {
  id: string;          // file uri or link url
  uri: string;
  title: string;
  kind: 'file' | 'link';
  detected: Layout;
  layout: Layout;      // user override, 'auto' = use detected
  duration: number;
  resume: number;
  thumb?: string;
  addedAt: number;
  lastPlayed?: number;
  audioTrack?: string; // track id or label
  subtitleTrack?: string;
  favourite?: boolean;
};

const KEY = 'library.v1';
const EXT = /\.(mp4|m4v|mov)$/i;
let items: LocalVideo[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function emit() { items = [...items]; listeners.forEach(l => l()); }
function persist() { void save(KEY, items); }

export function useLibrary(): LocalVideo[] {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => items);
}

export const effectiveLayout = (v: LocalVideo): Layout => (v.layout !== 'auto' ? v.layout : v.detected);

export function sorted(list: LocalVideo[]) {
  return [...list].sort((a, b) => (b.lastPlayed ?? b.addedAt) - (a.lastPlayed ?? a.addedAt));
}

export async function initLibrary() {
  if (!loaded) { items = await loadList<LocalVideo>(KEY); loaded = true; }
  await rescan();
}

/** Reads Documents (and sub-folders). New files are added, deleted ones dropped, links kept. */
export async function rescan() {
  const found = new Map<string, File>();
  const walk = (dir: Directory, depth: number) => {
    try {
      for (const e of dir.list()) {
        if (e instanceof Directory) { if (depth < 3) walk(e, depth + 1); }
        else if (EXT.test(e.name)) found.set(e.uri, e);
      }
    } catch { /* unreadable folder */ }
  };
  walk(Paths.document, 0);

  let next = items.filter(i => i.kind === 'link' || found.has(i.id));
  for (const [uri, f] of found) {
    if (next.some(i => i.id === uri)) continue;
    next.push({
      id: uri, uri, title: titleFromName(f.name), kind: 'file', detected: detectLayout(f.name), layout: 'auto',
      duration: 0, resume: 0, addedAt: Date.now(),
    });
  }
  items = next;
  emit(); persist();
  for (const v of items.filter(i => i.kind === 'file' && !i.thumb)) await makeThumb(v);
}

async function makeThumb(v: LocalVideo) {
  try {
    const t = await VideoThumbnails.getThumbnailAsync(v.uri, { time: 4000, quality: 0.6 });
    // Keep covers next to the app's cache so they survive restarts but are never backed up as videos.
    const dest = new File(Paths.cache, `cover-${hash(v.id)}.jpg`);
    try { if (dest.exists) dest.delete(); } catch { }
    await new File(t.uri).copy(dest);
    update(v.id, { thumb: dest.uri });
  } catch { /* some files have no decodable frame at 4 s; leave the placeholder */ }
}

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}

export function update(id: string, patch: Partial<LocalVideo>) {
  items = items.map(i => (i.id === id ? { ...i, ...patch } : i));
  emit(); persist();
}

export function toggleFavourite(id: string) {
  update(id, { favourite: !find(id)?.favourite });
}

/** Started but not finished, most recent first. */
export const keepWatching = (list: LocalVideo[]) =>
  list.filter(v => v.resume > 0).sort((a, b) => (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0));

export function find(id: string) { return items.find(i => i.id === id); }

/** Stores the resume point; near the end counts as finished. */
export function savePosition(id: string, seconds: number, duration: number) {
  const finished = duration > 0 && (seconds >= duration - 20 || seconds >= duration * 0.98);
  update(id, { resume: finished || seconds < 5 ? 0 : seconds, duration: duration || find(id)?.duration || 0, lastPlayed: Date.now() });
}

export function addLink(url: string, title?: string): LocalVideo {
  const u = url.trim();
  if (!/^https?:\/\//i.test(u)) throw new Error('Links must start with http:// or https://');
  const existing = find(u);
  if (existing) return existing;
  const name = decodeURIComponent(u.split('?')[0].split('/').pop() || u);
  const v: LocalVideo = {
    id: u, uri: u, title: title?.trim() || titleFromName(name), kind: 'link', detected: detectLayout(name),
    layout: 'auto', duration: 0, resume: 0, addedAt: Date.now(),
  };
  items = [...items, v];
  emit(); persist();
  return v;
}

export function removeItem(id: string) {
  const v = find(id);
  if (v?.kind === 'file') { try { new File(v.uri).delete(); } catch { } }
  items = items.filter(i => i.id !== id);
  emit(); persist();
}

const importDir = () => {
  const d = new Directory(Paths.document, 'Imported');
  if (!d.exists) d.create();
  return d;
};

async function importUris(list: { uri: string; name?: string | null }[]) {
  for (const a of list) {
    const name = a.name || a.uri.split('/').pop() || `video-${Date.now()}.mov`;
    const dest = new File(importDir(), name);
    try { if (!dest.exists) await new File(a.uri).copy(dest); } catch { }
  }
  await rescan();
}

export async function addFromFiles() {
  const r = await DocumentPicker.getDocumentAsync({ type: 'video/*', multiple: true, copyToCacheDirectory: true });
  if (r.canceled) return;
  await importUris(r.assets.map(a => ({ uri: a.uri, name: a.name })));
}

export async function addFromPhotos() {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Allow access to Photos in Settings to add videos from there.');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsMultipleSelection: true, quality: 1 });
  if (r.canceled) return;
  await importUris(r.assets.map(a => ({ uri: a.uri, name: a.fileName })));
}
