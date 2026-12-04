// How the two eye pictures are packed into a frame. Same names as the PC app uses on the wire.
export type Layout = 'auto' | 'mono2D' | 'halfSideBySide' | 'fullSideBySide' | 'overUnder' | 'spatial';

export const LAYOUTS: [Layout, string][] = [
  ['auto', 'Auto'], ['mono2D', '2D'], ['halfSideBySide', 'Half SBS'],
  ['fullSideBySide', 'Full SBS'], ['overUnder', 'Over-Under'], ['spatial', 'Spatial'],
];

export const layoutName = (l: Layout) => LAYOUTS.find(x => x[0] === l)?.[1] ?? l;
export const is3D = (l: Layout) => l === 'halfSideBySide' || l === 'fullSideBySide' || l === 'overUnder' || l === 'spatial';

const tag = (re: string) => new RegExp(`(^|[^a-z0-9])(${re})([^a-z0-9]|$)`, 'i');
const SPATIAL = tag('spatial|mv[-_. ]?hevc');
const FULL = tag('f[-_. ]?sbs|full[-_. ]?sbs|sbs[-_. ]?full');
const HALF = tag('h[-_. ]?sbs|half[-_. ]?sbs|sbs[-_. ]?half|3d[-_. ]?hsbs');
const OU = tag('h?ou|h?tab|tb|over[-_. ]?under|top[-_. ]?bottom|top[-_. ]?and[-_. ]?bottom');
const SBS = tag('sbs|side[-_. ]?by[-_. ]?side|lr|3d[-_. ]?sbs');

/** Guess the layout from the file name and (when known) the frame size. The user can always override. */
export function detectLayout(fileName: string, width = 0, height = 0): Layout {
  const name = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  if (SPATIAL.test(name)) return 'spatial';
  if (FULL.test(name)) return 'fullSideBySide';
  if (HALF.test(name)) return 'halfSideBySide';
  if (OU.test(name)) return 'overUnder';
  if (SBS.test(name)) return width && height && width / height >= 3 ? 'fullSideBySide' : 'halfSideBySide';
  if (width && height) {
    const r = width / height;
    if (r >= 3.3) return 'fullSideBySide';
    if (r <= 0.95 && r >= 0.8 && height >= 1440) return 'overUnder';
  }
  return 'mono2D';
}

/** "The.Mountains.2024.HSBS.1080p.mp4" -> "The Mountains 2024" */
export function titleFromName(name: string): string {
  let t = decodeURIComponent(name.replace(/^.*[\\/]/, '')).replace(/\.[^.]+$/, '');
  const raw = t;
  t = t.replace(/[._]+/g, ' ')
    .replace(/\b(h?sbs|f?sbs|half|full|3d|h?ou|h?tab|spatial|mv-?hevc|\d{3,4}p|x26[45]|h\.?26[45]|hevc|web-?dl|bluray|bdrip)\b/gi, ' ')
    .replace(/[\s\-\[\]()]+$/, '').replace(/\s{2,}/g, ' ').trim();
  return t || raw;
}
