import { useSyncExternalStore } from 'react';
import type { DimensionValue, ViewStyle } from 'react-native';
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

// Side View: the picture shrinks to one of eight spots around the edge so you can see the room.
// The middle is the main view. The Luma Ultra has no Side Mode of its own (only the Beast does),
// so the player draws it.
export type SidePosition = 'topLeft' | 'top' | 'topRight' | 'left' | 'right' | 'bottomLeft' | 'bottom' | 'bottomRight';
export const SIDE_POSITIONS: [SidePosition, string][] = [
  ['topLeft', 'Top left'], ['top', 'Top middle'], ['topRight', 'Top right'],
  ['left', 'Middle left'], ['right', 'Middle right'],
  ['bottomLeft', 'Bottom left'], ['bottom', 'Bottom middle'], ['bottomRight', 'Bottom right'],
];
export const positionName = (p: SidePosition) => SIDE_POSITIONS.find(x => x[0] === p)?.[1] ?? p;
const isPosition = (v: unknown): v is SidePosition => SIDE_POSITIONS.some(x => x[0] === v);
/** Positions on the right edge, where the player's Screen panel would cover the picture. */
export const onRightEdge = (p: SidePosition) => p === 'topRight' || p === 'right' || p === 'bottomRight';
/** Side View picture height as a share of the view. */
export const SIDE = { min: 0.25, max: 0.6, step: 0.05, default: 0.4 };
/**
 * Canvas size: the whole app sits in a centred area this share of the screen, so nothing is at
 * the glasses' blurry outer edge. The app lays itself out in that area, so text keeps its size.
 */
export const CANVAS = { min: 0.7, max: 1, step: 0.05, default: 1 };

/** What the phone's own player uses. */
export type Prefs = {
  sceneId?: string;
  screenScale: number;   // picture size on the phone, 0.5 to 1
  depth: number;         // sent to the PC; the phone shows side-by-side as is
  eyeView: 'both' | 'left';
  sideView: boolean;     // Side View on, or the main view in the middle
  sidePosition: SidePosition; // where Side View puts the picture, kept while it is off
  sideScale: number;     // Side View size, SIDE.min to SIDE.max
  canvasScale: number;   // Canvas size for the whole app, CANVAS.min to CANVAS.max
  custom: Scene[];
};

const KEY = 'prefs.v1';
let prefs: Prefs = {
  sceneId: 'cinema', screenScale: 1, depth: 0, eyeView: 'both',
  sideView: false, sidePosition: 'bottomRight', sideScale: SIDE.default, canvasScale: CANVAS.default, custom: [],
};
const listeners = new Set<() => void>();
const emit = () => { prefs = { ...prefs }; listeners.forEach(l => l()); void save(KEY, prefs); };

export async function initPrefs() {
  const saved = await load<Prefs & { sideCorner?: string }>(KEY, prefs);
  // The first Side View build saved a corner as sideCorner; keep the user's pick.
  if (saved.sideCorner !== undefined) {
    if (isPosition(saved.sideCorner)) saved.sidePosition = saved.sideCorner;
    delete saved.sideCorner;
  }
  if (!isPosition(saved.sidePosition)) saved.sidePosition = 'bottomRight';
  prefs = saved;
  listeners.forEach(l => l());
}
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
  // Scenes are about the big screen, so picking one leaves Side View.
  prefs = { ...prefs, sceneId: s.id, screenScale: s.screenScale, depth: s.depth, sideView: false };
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

const pct = (n: number) => `${Math.round(n * 1000) / 10}%` as DimensionValue;

// Side View keeps clear of the outer edge, where the glasses' picture is least sharp.
const EDGE_X = 0.05;
const EDGE_Y = 0.07;

/**
 * Where the picture sits inside the player (or a preview of it). `wrap` fills the view and lines
 * the picture up; `box` is the picture. Main view: centred at the screen size. Side View: a 16:9
 * box at the chosen spot. Always the same two views, so the video never reloads when this changes.
 */
export function pictureLayout(p: Pick<Prefs, 'screenScale' | 'sideView' | 'sidePosition' | 'sideScale'>): { wrap: ViewStyle; box: ViewStyle } {
  if (!p.sideView) {
    return {
      wrap: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
      box: { width: pct(p.screenScale), height: pct(p.screenScale) },
    };
  }
  const pos = p.sidePosition;
  const vertical = pos.startsWith('top') ? 'flex-start' : pos.startsWith('bottom') ? 'flex-end' : 'center';
  const horizontal = pos === 'topLeft' || pos === 'left' || pos === 'bottomLeft' ? 'flex-start' : onRightEdge(pos) ? 'flex-end' : 'center';
  return {
    wrap: {
      position: 'absolute', left: pct(EDGE_X), right: pct(EDGE_X), top: pct(EDGE_Y), bottom: pct(EDGE_Y),
      justifyContent: vertical, alignItems: horizontal,
    },
    // The wrap is shorter than the view, so scale the height back to a share of the whole view.
    box: { height: pct(p.sideScale / (1 - 2 * EDGE_Y)), aspectRatio: 16 / 9 },
  };
}

/**
 * The same placement for something drawn at full size and then scaled down, like a web page:
 * the page keeps its normal layout and just gets smaller. Main view: centred at the screen size.
 * Side View: at the chosen spot, with the Side View size as its share of the view.
 * W and H are the size of the area; returns where the top-left corner goes and the scale.
 */
export function scaledFrame(W: number, H: number, p: Pick<Prefs, 'screenScale' | 'sideView' | 'sidePosition' | 'sideScale'>) {
  if (!p.sideView) {
    const s = p.screenScale;
    return { x: (W - s * W) / 2, y: (H - s * H) / 2, scale: s };
  }
  const s = p.sideScale, w = s * W, h = s * H, pos = p.sidePosition;
  const ex = EDGE_X * W, ey = EDGE_Y * H;
  const x = pos === 'topLeft' || pos === 'left' || pos === 'bottomLeft' ? ex : onRightEdge(pos) ? W - ex - w : (W - w) / 2;
  const y = pos.startsWith('top') ? ey : pos.startsWith('bottom') ? H - ey - h : (H - h) / 2;
  return { x, y, scale: s };
}
