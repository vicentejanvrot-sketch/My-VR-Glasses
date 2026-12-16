import { useSyncExternalStore } from 'react';
import { load, save } from './storage';

// The in-app browser: saved sites, the page that is open, whether pages open in portrait or
// landscape, and the page size. Pages open in WebViewer, which shares Side View with videos
// but keeps its own page size, so a small video size doesn't shrink web pages.

export type Site = { id: string; title: string; url: string };
export type Orientation = 'portrait' | 'landscape';

const KEY = 'web.sites.v1';
const DEFAULTS: Site[] = [
  { id: 'travel-one', title: 'Travel One', url: 'https://travelone.ca' },
  { id: 'gmail', title: 'Gmail', url: 'https://mail.google.com' },
];

let sites: Site[] = DEFAULTS;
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
  const saved = await load<{ sites: Site[] | null; orientation?: Orientation; pageScale?: number }>(KEY, { sites: null });
  if (Array.isArray(saved.sites)) { sites = saved.sites; sitesSaved = true; siteListeners.forEach(l => l()); }
  if (saved.orientation === 'portrait' || saved.orientation === 'landscape') { orientation = saved.orientation; orientationListeners.forEach(l => l()); }
  if (typeof saved.pageScale === 'number' && saved.pageScale >= 0.5 && saved.pageScale <= 1) { pageScale = saved.pageScale; scaleListeners.forEach(l => l()); }
}
const persist = () => void save(KEY, { sites: sitesSaved ? sites : null, orientation, pageScale });
function setSites(next: Site[]) { sites = next; sitesSaved = true; siteListeners.forEach(l => l()); persist(); }

export const useSites = () => useSyncExternalStore(cb => { siteListeners.add(cb); return () => siteListeners.delete(cb); }, () => sites);
export const useOpenPage = () => useSyncExternalStore(cb => { pageListeners.add(cb); return () => pageListeners.delete(cb); }, () => page);
export const useWebOrientation = () => useSyncExternalStore(cb => { orientationListeners.add(cb); return () => orientationListeners.delete(cb); }, () => orientation);
export function setWebOrientation(o: Orientation) { orientation = o; orientationListeners.forEach(l => l()); persist(); }
export const usePageScale = () => useSyncExternalStore(cb => { scaleListeners.add(cb); return () => scaleListeners.delete(cb); }, () => pageScale);
export function setPageScale(v: number) { pageScale = Math.min(1, Math.max(0.5, v)); scaleListeners.forEach(l => l()); persist(); }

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
