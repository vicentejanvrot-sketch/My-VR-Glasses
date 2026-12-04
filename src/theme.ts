export const C = {
  bg: '#0b0d12',
  card: '#151924',
  line: '#252b3a',
  text: '#eef1f7',
  dim: '#8a93a8',
  accent: '#5ad1c8',
  onAccent: '#06201e',
  warn: '#f2b35a',
};

export const fmt = (s: number) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + ':' + String(x).padStart(2, '0');
};
