// render/fx/gibs.js - how an enemy comes apart. The picture it had last is cut up the way its killer works: a shell
// tears it, a blast scatters it, a beam halves it, plasma dissolves it. Pieces are rigid bodies (pieces.js) whose
// items hold pixels. No Canvas here. Visual only.
import { DAMAGE, HEAT } from '../../data/damage.js';
import { INK, TAU, color, dither, noise, smoothNoise } from '../pixel/palette.js';
import { createBody } from './pieces.js';

const CHAR = [color('#07080f'), color('#231415')], COLD = HEAT.cold.map(color), LIFE = 9, FADE = 0.8; // [s]
const DIRECTIONS = Array.from({ length: 10 }, (_, q) => [Math.cos(q / 10 * TAU), Math.sin(q / 10 * TAU)]);

// snap: { px: Uint32Array, own: machine part of each pixel, size, ox, oy } - ox, oy: top left corner in game pixels.
// by: kind of damage, (dx, dy): its direction. part: only the pixels of this machine part.
export function shatter(snap, by, dx, dy, rng, part = 0) {
  const { px, own, size, ox, oy } = snap, D = DAMAGE[by].gibs, n = Math.hypot(dx, dy) || 1, solid = [];
  for (let k = 0; k < px.length; k++) if (px[k] && (!part || own[k] === part)) solid.push(k);
  if (!solid.length) return [];
  const count = part ? 1 : Math.min(D.pieces, solid.length), owner = new Int16Array(px.length).fill(-1), groups = Array.from({ length: count }, () => []);
  const mid = [0, 0];
  for (const k of solid) { mid[0] += k % size / solid.length; mid[1] += (k / size | 0) / solid.length; }
  const angle = Math.atan2(dy, dx) + (rng() - 0.5) * 0.6;
  const seeds = groups.map((_, i) => { // spread over the figure; two halves lie on both sides of a straight cut
    if (count === 2) return [mid[0] - Math.sin(angle) * (i ? 9 : -9), mid[1] + Math.cos(angle) * (i ? 9 : -9)];
    const k = solid[Math.floor((i + rng()) / count * solid.length)];
    return [k % size, k / size | 0];
  });
  const rough = by === 'laser' ? 0 : 7;
  for (const k of solid) { // the nearest seed takes it
    const x = k % size, y = k / size | 0, wx = x + (smoothNoise(x / 4, y / 4, 11) - 0.5) * rough, wy = y + (smoothNoise(x / 4, y / 4, 12) - 0.5) * rough;
    let best = 0, near = 1e9;
    for (let i = 0; i < count; i++) { const a = wx - seeds[i][0], b = wy - seeds[i][1], d = a * a + b * b; if (d < near) { near = d; best = i; } }
    owner[k] = best; groups[best].push(k);
  }
  groups.forEach((g, i) => { if (!g.length) { const from = groups.find(q => q.length > 1); const k = from.pop(); g.push(k); owner[k] = i; } });
  return groups.map((g, i) => piece(snap, g, owner, i, D, by, { x: dx / n, y: dy / n, ox: ox + mid[0], oy: oy + mid[1] }, rng));
}

function piece({ px, size, ox, oy }, cells, owner, id, D, by, hit, rng) {
  let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0, cx = 0, cy = 0;
  for (const k of cells) { const x = k % size, y = k / size | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); cx += x / cells.length; cy += y / cells.length; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, pixels = new Uint32Array(w * h), far = Array.from({ length: 10 }, () => [-1e9, 0, 0]);
  for (const k of cells) {
    const x = k % size, y = k / size | 0, a = owner[k - 1], b = owner[k + 1], c = owner[k - size], d = owner[k + size], torn = (a >= 0 && a !== id) || (b >= 0 && b !== id) || (c >= 0 && c !== id) || (d >= 0 && d !== id);
    pixels[(y - y0) * w + x - x0] = torn ? INK : noise(x >> 1, y >> 1, 5) * 0.7 + dither(x, y) * 0.3 < D.char ? CHAR[noise(x, y) > 0.5 ? 1 : 0] : px[k];
    if (a === id && b === id && c === id && d === id) continue; // only the rim makes the outline
    const u = x + 0.5 - cx, v = y + 0.5 - cy;
    for (let q = 0; q < 10; q++) { const reach = u * DIRECTIONS[q][0] + v * DIRECTIONS[q][1]; if (reach > far[q][0]) far[q] = [reach, u, v]; }
  }
  const x = ox + cx, y = oy + cy, out = Math.atan2(y - hit.oy, x - hit.ox), v = D.push * (0.5 + rng() * 0.8), ahead = by === 'blast' ? 0.25 : 0.8;
  const item = { pixels, source: pixels.slice(), glow: null, w, h, x: x0 - cx, y: y0 - cy, seed: rng() * 99 | 0, version: 0 };
  return createBody([item], far.map(f => [f[1], f[2]]), x, y, {
    vx: (hit.x * ahead + Math.cos(out) * (1 - ahead)) * v, vy: (hit.y * ahead + Math.sin(out) * (1 - ahead)) * v - D.push * 0.55,
    spin: (rng() - 0.5) * D.push * 0.06, age: 0, melt: D.melt || 0,
  });
}

// Eats the piece from the top down; k: 0..1. hot: the edge glows like molten metal.
export function dissolve(item, k, hot) {
  const { pixels, source, w, h, seed } = item;
  item.glow = hot ? new Uint32Array(w * h) : null; item.version++;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!source[i]) continue;
    const left = (smoothNoise(x / 3, y / 5, seed) * 0.4 + noise(x, y, seed) * 0.12 + y / h * 0.48) * 0.78 + 0.22 - k * 1.22; // > 0: still there
    pixels[i] = k < 1 && left > 0 ? source[i] : 0;
    if (!hot || !pixels[i] || left > 0.3) continue;
    const c = COLD[Math.min(7, 7.9 * (1 - left / 0.3) | 0)];
    pixels[i] = c; if (left < 0.17) item.glow[i] = c;
  }
}

// Ages the pieces; returns the ones that are still there.
export function ageGibs(gibs, h) {
  for (const b of gibs) {
    const was = b.age; b.age += h;
    const stage = t => (b.melt ? t / b.melt : (t - LIFE) / FADE) * 14 | 0;
    if (stage(b.age) > 0 && stage(b.age) !== stage(was)) dissolve(b.items[0], Math.min(1, stage(b.age) / 14), b.melt > 0);
  }
  return gibs.filter(b => b.age < (b.melt || LIFE + FADE));
}
