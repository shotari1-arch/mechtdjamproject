// render/pixel/partImages.js - part images are buffers of normals and materials, not finished pictures:
// a part is rotated once per angle bucket and shaded every frame, so lights hit it from the right side.
import { FODDER_FIGURE } from '../../data/fodderFigure.js';
import { WEAPON_FIGURES } from '../../data/weaponFigures.js';
import { PART_SPRITES } from '../../data/partSprites.js';
import { TAU, noise, smoothNoise } from './palette.js';
import { shapeImage } from './shapeImages.js';

export const CELL_SIZE = 64, HALF = CELL_SIZE / 2;
const BUCKETS = 128, CACHE_LIMIT = 1600, N = CELL_SIZE;
export const IMAGES = {}; // id -> { axis, edge, u, v, data, seed }

export async function loadPartImages() {
  const { size, parts, packed } = PART_SPRITES, bytes = Uint8Array.from(atob(packed), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer()), n = size * size;
  Object.entries(parts).forEach(([id, [axis, edge, u, v]], k) => {
    const data = new Uint8Array(n * 4);
    for (let c = 0; c < 4; c++) {
      let p = 0;
      const z = (k * 4 + c) * n;
      for (let i = 0; i < n; i++) { p = c === 2 ? raw[z + i] : (p + raw[z + i]) & 255; data[i * 4 + c] = p; }
    }
    IMAGES[id] = { axis, edge, u, v, data, seed: k };
  });
  Object.entries(FODDER_FIGURE.images).forEach(([id, shapes], k) => { IMAGES[id] = shapeImage(shapes, 50 + k); });
  Object.entries(WEAPON_FIGURES.images).forEach(([id, shapes], k) => { IMAGES[id] = shapeImage(shapes, 60 + k); });
}

// One part at one angle: per pixel the world normal (x, y), material + 1, tone, wear noise and edge flags,
// plus the list of outline pixels and the offset from the joint. Least recently used entries are dropped.
const cache = new Map();
export function partCell(id, angle, side) {
  const bucket = ((Math.round(angle / TAU * BUCKETS) % BUCKETS) + BUCKETS) % BUCKETS, key = id + bucket + (side < 0 ? '-' : '+');
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const cell = rotate(IMAGES[id], bucket / BUCKETS * TAU, side);
  cache.set(key, cell);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return cell;
}

function rotate(image, angle, side) {
  const n = PART_SPRITES.size, d = image.data, c = Math.cos(angle), z = Math.sin(angle), scale = n / image.edge;
  const px = new Uint8Array(N * N * 6), votes = new Uint8Array(12);
  let x0 = N, x1 = 0, y0 = N, y1 = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let covered = 0, nx = 0, ny = 0, tone = 0, cu = 0, cv = 0;
    votes.fill(0);
    for (let e = 0; e < 9; e++) { // 3 x 3 samples per pixel
      const X = (i + (e % 3 + 0.5) / 3 - HALF) * side, Y = HALF - (j + ((e / 3 | 0) + 0.5) / 3);
      const u = X * c + Y * z, v = -X * z + Y * c, a = Math.floor(u * scale + n / 2), b = Math.floor(n / 2 - v * scale);
      if (e === 4) { cu = u; cv = v; }
      if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const o = (b * n + a) * 4, m = d[o + 2];
      if (!m) continue;
      covered++; nx += d[o] - 128; ny += d[o + 1] - 128; tone += d[o + 3]; votes[m] += m === 6 ? 2 : 1;
    }
    if (covered < 4) continue;
    let m = 1;
    for (let k = 2; k < 12; k++) if (votes[k] > votes[m]) m = k;
    nx /= covered; ny /= covered;
    const o = (j * N + i) * 6;
    px[o] = (nx * c - ny * z) * side + 128; px[o + 1] = nx * z + ny * c + 128; px[o + 2] = m; px[o + 3] = tone / covered;
    px[o + 4] = (smoothNoise(cu / 4 + 40, cv / 4 + 40, image.seed) * 0.65 + noise(Math.round(cu), Math.round(cv), image.seed) * 0.35) * 255;
    if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
  }
  const box = { x0, x1, y0, y1 };
  return { px, outline: finishEdges(px, box), ...box,
    dx: Math.round((image.u * c - image.v * z) * side), dy: -Math.round(image.u * z + image.v * c) };
}

// Marks lit (top, left) and shaded (bottom, right) edges; returns the transparent pixels that touch the part.
export function finishEdges(px, { x0, x1, y0, y1 }, w = N, h = N) {
  const full = (i, j) => i >= 0 && j >= 0 && i < w && j < h && px[(j * w + i) * 6 + 2] > 0, outline = [];
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    if (full(i, j)) px[(j * w + i) * 6 + 5] = (!full(i, j - 1) || !full(i - 1, j) ? 1 : 0) | (!full(i, j + 1) || !full(i + 1, j) ? 2 : 0);
  }
  for (let j = Math.max(0, y0 - 1); j <= Math.min(h - 1, y1 + 1); j++) for (let i = Math.max(0, x0 - 1); i <= Math.min(w - 1, x1 + 1); i++) {
    if (!full(i, j) && (full(i - 1, j) || full(i + 1, j) || full(i, j - 1) || full(i, j + 1))) outline.push(i, j);
  }
  return Uint8Array.from(outline);
}
