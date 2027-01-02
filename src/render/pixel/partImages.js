// render/pixel/partImages.js - part images are buffers of normals and materials, not finished pictures:
// a part is rotated once per angle bucket and shaded every frame, so lights hit it from the right side.
import duelist from '../../data/figures/duelist.js';
import gunslinger from '../../data/figures/gunslinger.js';
import turbine from '../../data/figures/turbine.js';
import incendiary from '../../data/figures/incendiary.js';
import grasshopper from '../../data/figures/grasshopper.js';
import carrier from '../../data/figures/carrier.js';
import jump from '../../data/figures/jump.js';
import weapons, { PIECES } from '../../data/figures/weapons.js';
import { PLACEHOLDERS } from '../../data/placeholders.js';
import { FODDER_FIGURE } from '../../data/fodderFigure.js';
import { WEAPON_FIGURES } from '../../data/weaponFigures.js';
import { PART_SPRITES } from '../../data/partSprites.js';
import { RIGS, TEXELS } from '../../data/rigs.js';
import { TAU, noise, smoothNoise } from './palette.js';
import { shapeImage } from './shapeImages.js';

const FIGURES = { duelist, gunslinger, turbine, incendiary, grasshopper, carrier, jump };
export const CELL_SIZE = 64; // of the small parts; a large one brings its own
const BUCKETS = 128, CACHE_BYTES = 9e7;
// id -> { w, h: texels, scale: of them per game pixel, u, v: the middle from the joint, v up, data: 4 bytes per texel (normal x, y,
//   material + 1, tone), seed, edge: the longer side, area, size: edge of its cell in game pixels, turns: angle buckets,
//   axis: where it points, across?: angle of its short way }
export const IMAGES = {};

const inflate = async packed => new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(packed), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
// Four planes of differences from `at` on -> texels.
function unpack(raw, at, w, h, rows) {
  const data = new Uint8Array(w * h * 4);
  for (let c = 0; c < 4; c++) for (let j = 0, k = at + c * w * h, p = 0; j < h; j++) {
    if (rows) p = 0;
    for (let i = 0; i < w; i++, k++) { p = c === 2 ? raw[k] : (p + raw[k]) & 255; data[(j * w + i) * 4 + c] = p; }
  }
  return data;
}

// A painted picture of w x h texels, its left top corner at (x, y) from the joint, drawn `size` times as large.
function painted(x, y, w, h, data, seed, across, size = 1) {
  const W = w * size / TEXELS, H = h * size / TEXELS;
  return { axis: 'forward', w, h, scale: TEXELS / size, edge: Math.max(W, H), area: W * H * 0.6, size: Math.max(32, Math.ceil((Math.hypot(W, H) + 4) / 2) * 2), turns: 2 * BUCKETS, u: x * size + W / 2, v: -y * size - H / 2, data, seed, ...(across === undefined ? {} : { across }) };
}

export async function loadPartImages() {
  const { size, parts, packed } = PART_SPRITES, raw = await inflate(packed), ids = Object.keys(FIGURES), [pieces, ...figures] = await Promise.all([weapons, ...ids.map(id => FIGURES[id])].map(inflate));
  Object.entries(parts).forEach(([id, [axis, edge, u, v]], k) => {
    IMAGES[id] = { axis, w: size, h: size, scale: size / edge, edge, area: edge * edge, size: CELL_SIZE, turns: BUCKETS, u, v, data: unpack(raw, k * 4 * size * size, size, size, false), seed: k };
  });
  Object.entries(FODDER_FIGURE.images).forEach(([id, shapes], k) => { IMAGES[id] = shapeImage(shapes, 50 + k); });
  Object.entries(WEAPON_FIGURES.images).forEach(([id, shapes], k) => { IMAGES[id] = shapeImage(shapes, 60 + k); });
  Object.entries(PLACEHOLDERS).forEach(([id, shapes], k) => { IMAGES[id] = shapeImage(shapes, 260 + k); });
  let from = 0;
  Object.entries(PIECES).forEach(([id, [x, y, w, h]], k) => { IMAGES[id] = painted(x, y, w, h, unpack(pieces, from, w, h, true), 80 + k); from += w * h * 4; });
  ids.forEach((rig, r) => { // painted machines: turned away from the pose they were painted in
    let at = 0;
    Object.entries(RIGS[rig].parts).forEach(([key, [, , x, y, w, h, dx, dy]], k) => {
      if (!key.startsWith('leg0')) IMAGES[rig + '/' + key] = painted(x, y, w, h, unpack(figures[r], at, w, h, true), 100 + r * 20 + k, dx === undefined ? 0 : Math.atan2(-dy, dx) + Math.PI / 2, key.startsWith('leg') ? RIGS[rig].leg : 1);
      at += w * h * 4;
    });
  });
}

// The same picture at another size: k times as large. Returns its id.
export function sizedPart(id, k) {
  const key = id + '@' + k.toFixed(3), { scale, edge, area, size, u, v } = IMAGES[id];
  if (!IMAGES[key]) IMAGES[key] = { ...IMAGES[id], scale: scale / k, edge: edge * k, area: area * k * k, size: Math.max(16, Math.ceil(size * k / 2) * 2), u: u * k, v: v * k };
  return key;
}

// One part at one angle: per pixel the world normal (x, y), material + 1, tone, wear noise and edge flags,
// plus the list of outline pixels and the offset from the joint. Least recently used entries are dropped.
const cache = new Map();
let held = 0;
export const bucketOf = (image, angle) => ((Math.round(angle / TAU * image.turns) % image.turns) + image.turns) % image.turns;
export function partCell(id, angle, side) {
  const image = IMAGES[id], bucket = bucketOf(image, angle), key = id + bucket + (side < 0 ? '-' : '+');
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const cell = rotate(image, bucket / image.turns * TAU, side);
  cache.set(key, cell); held += cell.px.length;
  while (held > CACHE_BYTES) { const [old, { px }] = cache.entries().next().value; held -= px.length; cache.delete(old); }
  return cell;
}

function rotate(image, angle, side) {
  const { w, h, scale, data: d, size: N } = image, HALF = N / 2, c = Math.cos(angle), z = Math.sin(angle), W = w / scale / 2 + 1, H = h / scale / 2 + 1;
  const px = new Uint8Array(N * N * 6), votes = new Uint8Array(12);
  let x0 = N, x1 = 0, y0 = N, y1 = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const mx = (i + 0.5 - HALF) * side, my = HALF - j - 0.5;
    if (Math.abs(mx * c + my * z) > W || Math.abs(my * c - mx * z) > H) continue;
    let covered = 0, nx = 0, ny = 0, tone = 0, cu = 0, cv = 0;
    votes.fill(0);
    for (let e = 0; e < 9; e++) { // 3 x 3 samples per pixel
      const X = (i + (e % 3 + 0.5) / 3 - HALF) * side, Y = HALF - (j + ((e / 3 | 0) + 0.5) / 3);
      const u = X * c + Y * z, v = -X * z + Y * c, a = Math.floor(u * scale + w / 2), b = Math.floor(h / 2 - v * scale);
      if (e === 4) { cu = u; cv = v; }
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const o = (b * w + a) * 4, m = d[o + 2];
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
  return { px, size: N, outline: finishEdges(px, box, N, N), ...box,
    dx: Math.round((image.u * c - image.v * z) * side), dy: -Math.round(image.u * z + image.v * c) };
}

// Marks lit (top, left) and shaded (bottom, right) edges; returns the transparent pixels that touch the part.
export function finishEdges(px, { x0, x1, y0, y1 }, w = CELL_SIZE, h = CELL_SIZE) {
  const full = (i, j) => i >= 0 && j >= 0 && i < w && j < h && px[(j * w + i) * 6 + 2] > 0, outline = [];
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    if (full(i, j)) px[(j * w + i) * 6 + 5] = (!full(i, j - 1) || !full(i - 1, j) ? 1 : 0) | (!full(i, j + 1) || !full(i + 1, j) ? 2 : 0);
  }
  for (let j = Math.max(0, y0 - 1); j <= Math.min(h - 1, y1 + 1); j++) for (let i = Math.max(0, x0 - 1); i <= Math.min(w - 1, x1 + 1); i++) {
    if (!full(i, j) && (full(i - 1, j) || full(i + 1, j) || full(i, j - 1) || full(i, j + 1))) outline.push(i, j);
  }
  return Uint8Array.from(outline);
}
