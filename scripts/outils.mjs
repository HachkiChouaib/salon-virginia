/** Vecteurs, bruits et tirages partagés par les scripts qui fabriquent les modèles 3D. */

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
export const clamp = (x, lo = 0, hi = 1) => Math.min(Math.max(x, lo), hi);
export const smooth = (x, a, b) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const bell = (d, size) => Math.exp(-((d / size) ** 2));
export const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const fade = (d) => d * d * (3 - 2 * d);
/** Bruit doux en 3D, entre 0 et 1. */
export const noise = ([px, py, pz], f) => {
  const [x, y, z] = [px * f, py * f, pz * f];
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [fade(x - i), fade(y - j), fade(z - k)];
  let sum = 0;
  for (let c = 0; c < 8; c++) {
    const [a, b, d] = [c & 1, (c >> 1) & 1, c >> 2];
    sum += (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w) * hash(i + a, j + b, k + d);
  }
  return sum;
};
/** Pores : distance au point le plus proche d'une grille irrégulière. */
export const pores = ([px, py, pz], f) => {
  const [x, y, z] = [px * f, py * f, pz * f];
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let best = 81;
  for (let a = i - 1; a < i + 2; a++)
    for (let b = j - 1; b < j + 2; b++)
      for (let c = k - 1; c < k + 2; c++) {
        const dx = a + hash(a, b, c) - x;
        if (dx * dx >= best) continue;
        const dy = b + hash(a + 31, b, c) - y;
        const dz = c + hash(a + 62, b, c) - z;
        best = Math.min(best, dx * dx + dy * dy + dz * dz);
      }
  return Math.sqrt(best);
};
