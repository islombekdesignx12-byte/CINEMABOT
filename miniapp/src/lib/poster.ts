/** Deterministic artwork tokens derived only from a movie's own data. */

export function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Tiny seeded PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Muted cinematic accents, one per genre key; unknown genres are hashed into the palette. */
const ACCENTS: Record<string, string> = {
  action: '#ff5a36',
  drama: '#b57cff',
  comedy: '#ffc247',
  horror: '#d1213b',
  thriller: '#3fd0c9',
  fantasy: '#7a6bff',
  scifi: '#00b7ff',
  sci_fi: '#00b7ff',
  fiction: '#00b7ff',
  romance: '#ff6fa5',
  melodrama: '#ff6fa5',
  adventure: '#3ddc97',
  animation: '#ffa23a',
  cartoon: '#ffa23a',
  anime: '#ff7ad9',
  family: '#7dd87d',
  crime: '#c0c0c0',
  detective: '#c0c0c0',
  war: '#9aa86a',
  history: '#d7a86e',
  documentary: '#5fb6ff',
  biography: '#d7a86e',
  music: '#c36bff',
  sport: '#44d17a',
  western: '#d98a4a',
  mystery: '#6f8bff',
  series: '#00b7ff',
  serial: '#00b7ff',
};
const FALLBACK = ['#00b7ff', '#7a8cff', '#3fd0c9', '#ff7a59', '#c0c0c0', '#b57cff', '#4cc9f0', '#f2b950'];

export function accentFor(genre: string | null | undefined, code: number): string {
  const key = (genre ?? '').toLowerCase();
  if (ACCENTS[key]) return ACCENTS[key];
  return FALLBACK[hash(key || String(code)) % FALLBACK.length];
}
