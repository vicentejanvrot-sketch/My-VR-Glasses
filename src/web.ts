import { useSyncExternalStore } from 'react';
import { load, save } from './storage';

// The in-app browser: saved sites, the page that is open, whether pages open in portrait or
// landscape, and the page size. Pages open in WebViewer, which shares Side View with videos
// but keeps its own page size, so a small video size doesn't shrink web pages.

export type Site = { id: string; title: string; url: string };
export type Orientation = 'portrait' | 'landscape';

const KEY = 'web.sites.v1';
// Starter shortcuts. One added in a later version also shows up for people who already saved
// their own list, once; one they removed stays removed.
const STARTERS: Site[] = [
  { id: 'travel-one', title: 'Travel One', url: 'https://webapp.travelone.ca/dashboard-new' },
  { id: 'my-feeds', title: 'My Feeds', url: 'https://webapp.myfeeds.ca/' },
  { id: 'gmail', title: 'Gmail', url: 'https://mail.google.com' },
  { id: 'youtube', title: 'YouTube', url: 'https://m.youtube.com' },
  { id: 'netflix', title: 'Netflix', url: 'https://www.netflix.com' },
  { id: 'spotify', title: 'Spotify', url: 'https://open.spotify.com' },
  { id: 'ge', title: 'GE', url: 'https://ge.globo.com' },
];
/** Starters the first browser build already offered, for lists saved before this was tracked. */
const FIRST_STARTERS = ['travel-one', 'gmail'];
/** Travel One's home page (the first browser build's shortcut, or a saved copy of it), with or
 * without www or a trailing slash, on either domain. It moves to the web app's dashboard. */
const isOldTravelOne = (url: string) => /^https?:\/\/(www\.)?(travelone|travel1)\.ca\/?$/i.test(url.trim());

let sites: Site[] = STARTERS;
let offered: string[] = STARTERS.map(s => s.id); // starter ids already put in the list once
let sitesSaved = false; // false until the list is saved once, so the starter sites keep showing
let orientation: Orientation = 'portrait'; // portrait is easier for typing
let pageScale = 1; // page size in the main view, 0.5 to 1
let page: string | null = null;
const siteListeners = new Set<() => void>();
const pageListeners = new Set<() => void>();
const orientationListeners = new Set<() => void>();
const scaleListeners = new Set<() => void>();

export async function initWeb() {
  // sites null means the list was never saved, so the starter sites show; an empty list stays empty.
  const saved = await load<{ sites: Site[] | null; offered?: string[]; orientation?: Orientation; pageScale?: number }>(KEY, { sites: null });
  // Read these first, so saving the updated site list below keeps them.
  if (saved.orientation === 'portrait' || saved.orientation === 'landscape') { orientation = saved.orientation; orientationListeners.forEach(l => l()); }
  if (typeof saved.pageScale === 'number' && saved.pageScale >= 0.5 && saved.pageScale <= 1) { pageScale = saved.pageScale; scaleListeners.forEach(l => l()); }
  if (Array.isArray(saved.sites)) {
    let list = saved.sites.map(s => (isOldTravelOne(s.url) ? { ...s, url: STARTERS[0].url } : s));
    list = list.filter((s, i) => list.findIndex(x => x.url === s.url) === i); // one entry per address
    const before = Array.isArray(saved.offered) ? saved.offered : FIRST_STARTERS;
    const fresh = STARTERS.filter(s => !before.includes(s.id) && !list.some(x => x.url === s.url));
    list = [...list, ...fresh];
    const changed = fresh.length > 0 || list.length !== saved.sites.length || list.some((s, i) => s !== saved.sites![i]) || !Array.isArray(saved.offered);
    sites = list; sitesSaved = true; offered = STARTERS.map(s => s.id);
    siteListeners.forEach(l => l());
    if (changed) persist();
  }
}
function persist() { void save(KEY, { sites: sitesSaved ? sites : null, offered, orientation, pageScale }); }
function setSites(next: Site[]) { sites = next; sitesSaved = true; siteListeners.forEach(l => l()); persist(); }

export const useSites = () => useSyncExternalStore(cb => { siteListeners.add(cb); return () => siteListeners.delete(cb); }, () => sites);
export const useOpenPage = () => useSyncExternalStore(cb => { pageListeners.add(cb); return () => pageListeners.delete(cb); }, () => page);
export const useWebOrientation = () => useSyncExternalStore(cb => { orientationListeners.add(cb); return () => orientationListeners.delete(cb); }, () => orientation);
export function setWebOrientation(o: Orientation) { orientation = o; orientationListeners.forEach(l => l()); persist(); }
export const usePageScale = () => useSyncExternalStore(cb => { scaleListeners.add(cb); return () => scaleListeners.delete(cb); }, () => pageScale);
export function setPageScale(v: number) { pageScale = Math.min(1, Math.max(0.5, v)); scaleListeners.forEach(l => l()); persist(); }

export const getOpenPage = () => page;
export function openPage(url: string) { page = url; pageListeners.forEach(l => l()); }
export function closePage() { page = null; pageListeners.forEach(l => l()); }

export function addSite(url: string, title?: string) {
  if (sites.some(s => s.url === url)) return;
  setSites([...sites, { id: `site-${Date.now()}`, title: title?.trim() || hostOf(url), url }]);
}
export function removeSite(id: string) { setSites(sites.filter(s => s.id !== id)); }

/** "travelone.ca/trips?x=1" -> "travelone.ca" */
export const hostOf = (url: string) => url.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].replace(/^www\./i, '');

/** What was typed in the address bar -> a page to open: a web address, or a Google search. */
export function toUrl(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) return t;
  if (!/\s/.test(t) && /^[^\s/]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(t)) return `https://${t}`;
  return `https://www.google.com/search?q=${encodeURIComponent(t)}`;
}
