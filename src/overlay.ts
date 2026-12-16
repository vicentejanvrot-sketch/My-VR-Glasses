import { useSyncExternalStore } from 'react';

/**
 * Whether the app's own time, Wi-Fi and battery row is hidden. The eye button over a full-screen
 * video turns it off together with the video's buttons; it comes back when full screen ends.
 */
let statusHidden = false;
const listeners = new Set<() => void>();

export function setStatusHidden(v: boolean) {
  if (v === statusHidden) return;
  statusHidden = v;
  listeners.forEach(l => l());
}

export function useStatusHidden() {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => statusHidden,
  );
}
