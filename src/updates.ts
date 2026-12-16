import * as Updates from 'expo-updates';
import { useSyncExternalStore } from 'react';
import { getOpenPage } from './web';
import { getPlaying } from './playback';

// Over-the-air updates. By default the app only switches to a downloaded update on a later full
// restart, so new code could stay invisible. Here the app checks when it opens (and when it comes
// back after a while), downloads any update and restarts into it straight away, unless a video
// or web page is open; then it switches on the next start, as before.

export type UpdateStatus = 'idle' | 'checking' | 'downloading' | 'ready' | 'current' | 'error' | 'off';

let status: UpdateStatus = Updates.isEnabled ? 'idle' : 'off';
let detail = '';
let lastCheck = 0;
const listeners = new Set<() => void>();
const set = (s: UpdateStatus, d = '') => { status = s; detail = d; listeners.forEach(l => l()); };

export const useUpdateStatus = () => useSyncExternalStore(
  cb => { listeners.add(cb); return () => listeners.delete(cb); },
  () => status,
);
export const updateDetail = () => detail;

/** Which code is running: the code built into the TestFlight build, or an update (with its date). */
export function runningCode() {
  if (!Updates.isEnabled) return 'Development';
  const when = Updates.createdAt ? ` · ${Updates.createdAt.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : '';
  if (Updates.isEmbeddedLaunch) return `Built-in code${when}`;
  return `Update ${Updates.updateId?.slice(0, 8) ?? ''}${when}`;
}

/** Set when the last update failed to start and the app fell back to its built-in code. */
export const fallbackReason = () => (Updates.isEmergencyLaunch ? Updates.emergencyLaunchReason ?? 'The last update failed to start.' : null);

/**
 * Look for an update and, if there is one, download it and restart into it.
 * `quiet` checks (on open or return) are skipped if one ran in the last 5 minutes.
 */
export async function checkForUpdate(quiet = false) {
  if (!Updates.isEnabled || __DEV__) { set('off'); return; }
  if (status === 'checking' || status === 'downloading') return;
  if (quiet && Date.now() - lastCheck < 5 * 60 * 1000) return;
  // After an update failed to start, don't keep retrying on our own; the Settings button still works.
  if (quiet && Updates.isEmergencyLaunch) return;
  lastCheck = Date.now();
  try {
    set('checking');
    const found = await Updates.checkForUpdateAsync();
    if (!found.isAvailable) { set('current'); return; }
    set('downloading');
    const got = await Updates.fetchUpdateAsync();
    if (!got.isNew) { set('current'); return; }
    // Don't cut off a video or a page in use; the update starts next time the app opens.
    if (getPlaying() || getOpenPage()) { set('ready'); return; }
    await Updates.reloadAsync();
  } catch (e) {
    set('error', e instanceof Error ? e.message : String(e));
  }
}

/** Restart into an update that was downloaded while a video or page was open. */
export async function restartIntoUpdate() {
  try { await Updates.reloadAsync(); } catch (e) { set('error', e instanceof Error ? e.message : String(e)); }
}
