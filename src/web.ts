import { useSyncExternalStore } from 'react';
import { load, save } from './storage';

// The in-app browser: saved sites and the page that is open. Pages open in WebViewer, which
// follows the same Side View and screen size as videos.

export type Site = { id: string; title: string; url: string };

const KEY = 'web.sites.v1';
const DEFAULTS: Site[] = [
  { id: 'travel-one', title: 'Travel One', url: 'https://travelone.ca' },
  { id: 'gmail', title: 'Gmail', url: 'https://mail.google.com' },
];

let sites: Site[] = DEFAULTS;
let page: string | null = null;
const siteListeners = new Set<() => void>();
const pageListeners = new Set<() => void>();

export async function initWeb() {
  // null means the list was never saved, so the starter sites show; an empty list stays empty.
  const saved = await load<{ sites: Site[] | null }>(KEY, { sites: null });
  if (Array.isArray(saved.sites)) { sites = saved.sites; siteListeners.forEach(l => l()); }
}
function setSites(next: Site[]) { sites = next; siteListeners.forEach(l => l()); void save(KEY, { sites }); }

export const useSites = () => useSyncExternalStore(cb => { siteListeners.add(cb); return () => siteListeners.delete(cb); }, () => sites);
export const useOpenPage = () => useSyncExternalStore(cb => { pageListeners.add(cb); return () => pageListeners.delete(cb); }, () => page);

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
