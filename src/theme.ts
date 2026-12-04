// Same palette as the Windows app: black, iOS-style grey cards, amber accent.
export const C = {
  bg: '#000000',
  card: '#1C1C1E',
  raised: '#2C2C2E',
  line: '#2C2C2E',
  text: '#FFFFFF',
  dim: '#8E8E93',
  accent: '#F5A83B',
  accentSoft: '#F3C46A',
  onAccent: '#1A1200',
  ok: '#34C759',
  warn: '#F5A83B',
};

/** Scene tile colours, in the same order as on the PC. */
export const SCENE_COLORS = ['#6B4EE6', '#2F80ED', '#13A5B8', '#F59E2B', '#2DB24A', '#F2456A'];

export const fmt = (s: number) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + ':' + String(x).padStart(2, '0');
};

/** "1h 52m" / "48m" for tiles. */
export const short = (s: number) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

export const date = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(2)}`;
};

/** Space pages leave at the bottom so the floating mini player and tab bar never cover content. */
export const BOTTOM = 190;
