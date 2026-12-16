import { useSyncExternalStore } from 'react';
import { LocalVideo } from './library';

// Which phone video is open in the full-screen player. Any screen can open one.
let current: LocalVideo | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

export const getPlaying = () => current;
export const usePlaying = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => current);
export function play(v: LocalVideo) { current = v; emit(); }
export function closePlayer() { current = null; emit(); }
