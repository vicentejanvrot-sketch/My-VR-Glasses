import { useSyncExternalStore } from 'react';
import { Layout } from '../stereo';
import { load, save } from '../storage';

// Talks to the Windows app over the local Wi-Fi. Message shapes: protocol/remote-protocol.md.

export type PcVideo = { id: string; title: string; kind: 'file' | 'link'; layout: Layout; duration: number; resume: number; hasThumb: boolean };
export type PcScene = { id: string; name: string; builtIn: boolean };
export type PcState = {
  open: boolean; playing: boolean; itemId?: string; title?: string; position: number; duration: number;
  layout: Layout; layoutOverride: Layout; depth: number; screenScale: number; volume: number; muted: boolean;
  audioTracks: string[]; audioTrack: number; subtitleTracks: string[]; subtitleTrack: number;
  subtitleScale: number; subtitleBacking: boolean; outputStereo: boolean; glassesConnected: boolean;
  glassesName?: string; glassesControl: boolean;
  glassesBrightness?: number | null; glassesDimming?: number | null; glassesStereo?: boolean | null; sceneId?: string; notice?: string;
  // Protocol 2 (PC app with VITURE support). Missing on older PC apps, so every use has a fallback.
  screenSizeInches?: number; screenDistanceMetres?: number; ipdMm?: number;
  placement?: Placement; stabiliser?: boolean; headTracking?: '6dof' | '3dof' | 'none';
  appDrawnScreen?: boolean; autoSideBySide?: boolean; testPattern?: boolean;
  glassesModel?: string | null; glassesNote?: string | null;
  glassesVolume?: number | null; glassesRefreshHz?: number | null;
  glassesBrightnessMax?: number; glassesDimmingMax?: number; glassesVolumeMax?: number; glassesRefreshRates?: number[];
};
export type Placement = 'fixed' | 'anchor' | 'follow';

/** Floating screen limits, the same as the PC app's (protocol/remote-protocol.md). */
export const SCREEN = {
  size: { min: 40, max: 200, step: 5 },
  distance: { min: 1, max: 10, step: 0.25 },
  ipd: { min: 54, max: 74, step: 0.5, opticsMin: 58, opticsMax: 70 },
} as const;
export type Pairing = { host: string; port: number; pin: string; name?: string };
export type Command = { cmd: string; id?: string; text?: string; value?: number; index?: number; flag?: boolean };

type Snapshot = {
  status: 'off' | 'connecting' | 'connected' | 'error';
  error?: string;
  pairing?: Pairing;
  pcName?: string;
  state?: PcState;
  library: PcVideo[];
  scenes: PcScene[];
};

const KEY = 'pairing.v1';
let snap: Snapshot = { status: 'off', library: [], scenes: [] };
const listeners = new Set<() => void>();
let ws: WebSocket | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;
let wanted = false;

function set(p: Partial<Snapshot>) { snap = { ...snap, ...p }; listeners.forEach(l => l()); }

export function useRemote(): Snapshot {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => snap);
}

/** Accepts the PC's QR code (http://ip:port/?pin=123456) or a typed "ip:port" plus PIN. */
export function parsePairing(text: string, pin?: string): Pairing | null {
  try {
    const t = text.trim();
    const url = new URL(/^[a-z]+:\/\//i.test(t) ? t : `http://${t}`);
    const p = url.searchParams.get('pin') ?? pin ?? '';
    if (!url.hostname || !/^\d{6}$/.test(p)) return null;
    return { host: url.hostname, port: Number(url.port) || 48650, pin: p, name: url.searchParams.get('name') ?? undefined };
  } catch {
    return null;
  }
}

export async function restorePairing() {
  const saved = await load<{ pairing?: Pairing }>(KEY, {});
  if (saved.pairing) connect(saved.pairing);
}

export function connect(p: Pairing) {
  disconnect(false);
  wanted = true;
  failures = 0;
  set({ pairing: p, status: 'connecting', error: undefined });
  void save(KEY, { pairing: p });
  open();
}

export function disconnect(forget = true) {
  wanted = false;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  const s = ws; ws = null;
  try { s?.close(); } catch { }
  if (forget) { void save(KEY, {}); set({ status: 'off', pairing: undefined, state: undefined, library: [], scenes: [] }); }
}

function open() {
  const p = snap.pairing;
  if (!p) return;
  const sock = new WebSocket(`ws://${p.host}:${p.port}/ws?pin=${encodeURIComponent(p.pin)}`);
  ws = sock;
  sock.onopen = () => { failures = 0; set({ status: 'connected', error: undefined }); };
  sock.onmessage = e => {
    try {
      const m = JSON.parse(String(e.data));
      if (m.type === 'hello') set({ pcName: m.name });
      else if (m.type === 'library') set({ library: m.items });
      else if (m.type === 'scenes') set({ scenes: m.scenes });
      else if (m.type === 'state') set({ state: m });
    } catch { /* ignore malformed */ }
  };
  sock.onerror = () => { };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    if (!wanted) return;
    failures++;
    set({
      status: failures > 3 ? 'error' : 'connecting',
      error: failures > 3 ? `Can't reach ${p.host}. Check the PC app is open, the PIN is right and both are on the same Wi-Fi.` : undefined,
    });
    retryTimer = setTimeout(open, Math.min(10000, 1000 * failures));
  };
}

export function send(c: Command) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(c));
}

export const thumbUrl = (id: string) => {
  const p = snap.pairing;
  return p ? `http://${p.host}:${p.port}/api/thumb?id=${encodeURIComponent(id)}&pin=${p.pin}` : undefined;
};

export const snapshot = () => snap;
