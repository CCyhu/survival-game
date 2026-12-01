// Seeded deterministic PRNG (mulberry32) and continuous 1D value noise for stable worlds, art, fire flicker & trauma shake.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash1D(i, seed) {
  let h = Math.imul(i ^ (seed | 0), 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) / 4294967296) * 2 - 1;
}

// Smooth cubic-interpolated deterministic noise in [-1, 1] (used for trauma camera shake & firelight flicker).
export function smoothNoise1D(x, seed = 1337) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1D(i, seed) * (1 - u) + hash1D(i + 1, seed) * u;
}
