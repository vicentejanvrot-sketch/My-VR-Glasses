import { useSyncExternalStore } from 'react';
import { send, snapshot } from './remote/client';
import { load, save } from './storage';

// Scenes: one tap instead of many settings. The six ready-made ones use the same ids as the PC app,
// so picking one here also switches the PC when the remote is connected.

export type ScreenMode = 'anchor' | 'follow' | 'wide';
export type Scene = {
  id: string; name: string; builtIn: boolean; glyph: string;
  screenScale: number; depth: number; mode: ScreenMode;
  brightness?: number; dimming?: number; sizeInches?: number; distanceMetres?: number; stabilizer?: boolean;
};

export const PRESETS: Scene[] = [
  { id: 'cinema', name: 'Cinema', builtIn: true, glyph: '🎬', screenScale: 1.0, depth: 0, mode: 'anchor', dimming: 2, brightness: 6, sizeInches: 200, distanceMetres: 6 },
  { id: 'couch', name: 'Couch', builtIn: true, glyph: '🛋', screenScale: 0.85, depth: 0, mode: 'anchor', dimming: 1, brightness: 5, sizeInches: 130, distanceMetres: 4 },
  { id: 'bed', name: 'Lying down', builtIn: true, glyph: '🛏', screenScale: 0.8, depth: 0, mode: 'follow', dimming: 2, brightness: 4, sizeInches: 120, distanceMetres: 4, stabilizer: true },
  { id: 'travel', name: 'Travel', builtIn: true, glyph: '✈️', screenScale: 0.75, depth: 0, mode: 'follow', dimming: 2, brightness: 5, sizeInches: 100, distanceMetres: 3, stabilizer: true },
  { id: 'game', name: 'Gaming', builtIn: true, glyph: '🎮', screenScale: 0.9, depth: 0, mode: 'anchor', dimming: 1, brightness: 7, sizeInches: 110, distanceMetres: 3 },
  { id: 'wide', name: 'Wide 3D', builtIn: true, glyph: '🌐', screenScale: 1.0, depth: 1, mode: 'wide', dimming: 2, brightness: 6 },
];

export function detail(s: Scene) {
  const parts: string[] = [];
  if (s.sizeInches) parts.push(`${s.sizeInches}″`);
  if (s.distanceMetres) parts.push(`${s.distanceMetres} m`);
  if (s.dimming !== undefined) parts.push(s.dimming >= 2 ? 'dark' : 'dim');
  if (!parts.length) parts.push(`${Math.round(s.screenScale * 100)}% screen`);
  return parts.join(' · ');
}

/** What the phone's own player uses. */
export type Prefs = {
  sceneId?: string;
  screenScale: number;   // picture size on the phone, 0.5 to 1
  depth: number;         // sent to the PC; the phone shows side-by-side as is
  eyeView: 'both' | 'left';
  custom: Scene[];
};

const KEY = 'prefs.v1';
let prefs: Prefs = { sceneId: 'cinema', screenScale: 1, depth: 0, eyeView: 'both', custom: [] };
const listeners = new Set<() => void>();
const emit = () => { prefs = { ...prefs }; listeners.forEach(l => l()); void save(KEY, prefs); };

export async function initPrefs() { prefs = await load<Prefs>(KEY, prefs); listeners.forEach(l => l()); }
export const usePrefs = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => prefs);
export const getPrefs = () => prefs;
export const allScenes = (p: Prefs) => [...PRESETS, ...p.custom];

export function setPrefs(patch: Partial<Prefs>) {
  // Changing a value by hand means the picture no longer matches a scene.
  const manual = patch.screenScale !== undefined || patch.depth !== undefined;
  prefs = { ...prefs, ...patch, ...(manual && patch.sceneId === undefined ? { sceneId: undefined } : {}) };
  emit();
}

export function applyScene(s: Scene) {
  prefs = { ...prefs, sceneId: s.id, screenScale: s.screenScale, depth: s.depth };
  emit();
  if (snapshot().status === 'connected') {
    if (s.builtIn) send({ cmd: 'scene', text: s.id });
    else { send({ cmd: 'screenScale', value: s.screenScale }); send({ cmd: 'depth', value: s.depth }); }
  }
}

export function saveCustom(name: string) {
  const s: Scene = {
    id: `my-${Date.now()}`, name: name.trim() || `My scene ${prefs.custom.length + 1}`, builtIn: false, glyph: '★',
    screenScale: prefs.screenScale, depth: prefs.depth, mode: 'anchor',
  };
  prefs = { ...prefs, custom: [...prefs.custom, s], sceneId: s.id };
  emit();
  return s;
}

export function deleteCustom(id: string) {
  prefs = { ...prefs, custom: prefs.custom.filter(c => c.id !== id), sceneId: prefs.sceneId === id ? undefined : prefs.sceneId };
  emit();
}
