// render/pixel/draw.js - whole-pixel lines, rings and text.
import { INK, TAU, bake, color, lerp, makeCanvas } from './palette.js';

const R = Math.round;
export const FONT = '18.66px "Jersey 10"';

export function line(g, x0, y0, x1, y1, width, style) {
  g.fillStyle = style;
  const n = Math.max(1, R(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), o = width >> 1;
  for (let i = 0; i <= n; i++) g.fillRect(R(lerp(x0, x1, i / n)) - o, R(lerp(y0, y1, i / n)) - o, width, width);
}
export function ring(g, x, y, rx, ry, width, style, a0 = 0, a1 = TAU, dash = 0) {
  g.fillStyle = style;
  const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry) * 1.1));
  for (let i = 0; i < n; i++) {
    if (dash && (i / dash | 0) & 1) continue;
    const a = a0 + (a1 - a0) * i / n;
    g.fillRect(R(x + Math.cos(a) * rx), R(y + Math.sin(a) * ry), width, width);
  }
}
export function disc(g, x, y, r) {
  for (let j = -r; j <= r; j++) { const w = Math.sqrt(r * r - j * j) | 0; g.fillRect(R(x) - w, R(y) + j, w * 2 + 1, 1); }
}

// Text in the game's font: rasterized, thresholded, outlined with ink, then cached.
const cache = new Map();
export function text(t, hex = '#efdc9f', outlined = true) {
  const key = t + hex + outlined, hit = cache.get(key);
  if (hit) return hit;
  const q = makeCanvas(8, 8), g = q.getContext('2d', { willReadFrequently: true });
  g.font = FONT;
  const w = Math.ceil(g.measureText(t).width) + 4, h = 18;
  q.width = w; q.height = h; g.font = FONT; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.fillText(t, 2, 13);
  const d = g.getImageData(0, 0, w, h).data, c = color(hex), on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 110;
  const k = bake(w, h, (x, y) => (on(x, y) ? c : outlined && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) ? INK : 0));
  if (document.fonts.check(FONT)) { cache.set(key, k); if (cache.size > 300) cache.delete(cache.keys().next().value); }
  return k;
}
