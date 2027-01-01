// render/scene/street.js - the road, the rubble heaps and the shards that settled on them.
import { INK, SCALE, bake, clamp, color, css, dither, lerp, makeCanvas, noise, ramp, smoothNoise } from '../pixel/palette.js';
import { rubbleSprite } from '../pixel/sprites.js';
import { WORLD_PX } from '../space.js';

const R = Math.round, HEAP_W = 256, HEAP_H = 96, STONE = ramp('#231415', '#432c21', '#58432f', '#7b5b54', '#8e8777', '#b8bb9b');
const heapImage = bake(HEAP_W, HEAP_H, (x, y) => { // boulders: a cell pattern that repeats every 256 px
  const B = 8;
  let n = 99, n2 = 99, gx = 0, gy = 0, id = 0;
  for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
    const cx = (x / B | 0) + a, cy = (y / B | 0) + b, w = ((cx % 32) + 32) % 32, px = (cx + 0.15 + noise(w, cy, 1) * 0.7) * B, py = (cy + 0.15 + noise(w, cy, 2) * 0.7) * B;
    const d = Math.max(Math.abs(x - px), Math.abs(y - py)) * 0.6 + Math.hypot(x - px, y - py) * 0.5;
    if (d < n) { n2 = n; n = d; gx = x - px; gy = y - py; id = w * 97 + cy; } else if (d < n2) n2 = d;
  }
  return n2 - n < 1.1 ? STONE[0] : STONE[clamp(2.3 + noise(id, 3) * 1.6 - (gx + gy * 1.5) * 0.22 - y / 40 + dither(x, y) * 0.7, 1, 5) | 0];
});
const ASPHALT = ramp('#07080f', '#111523', '#272b38', '#4d4b57', '#6f6f77');
const roadImage = bake(256, 160, (x, y) => {
  if (y === 0) return color('#b8bb9b');
  if (y < 4) return color(y < 2 || x % 32 === 31 ? '#6f6f77' : '#8e8777');
  if (y === 4) return INK;
  if (y > 22 && y < 26 && x % 128 < 58) return color(noise(x >> 1, y, 3) > 0.16 ? '#c8b069' : '#4d4b57');
  return ASPHALT[clamp(2.7 - (y - 5) / 30 + (noise(x, y, 9) - 0.5) * 0.7 + (smoothNoise(x / 32, y / 9, 6) - 0.5) * 0.8 + dither(x, y) * 0.8 - 0.4, 0, 4) | 0];
});
const TOP_EDGE = css('#b8bb9b'), STAMP_H = 150, STAMP_BASE = 128;

export const createStamps = () => makeCanvas(WORLD_PX, STAMP_H).getContext('2d'); // settled shards, drawn once each

export function drawStreet(g, rubble, stamps, kx, w, bottom) {
  for (let x = Math.floor(kx / 256) * 256; x < kx + w; x += 256) g.drawImage(roadImage, x, 0);
  g.fillStyle = css('#07080f'); g.fillRect(kx, 160, w, Math.max(0, bottom - 160));
  for (const o of rubble.settled) {
    const k = rubbleSprite(o.grain % 5 === 0 ? 5 : o.kind, o.r * SCALE, o.angle, o.grain);
    stamps.drawImage(k, R(o.x * SCALE - k.width / 2), R(STAMP_BASE + o.y * SCALE - k.height / 2));
  }
  rubble.settled.length = 0;
  const heap = rubble.heap, height = x => {
    const u = clamp(x / SCALE / rubble.step, 0, heap.length - 1.001), i = u | 0;
    return R(lerp(heap[i], heap[i + 1], u - i) * SCALE + (noise(x >> 1, 5) - 0.5) * 1.6);
  };
  let a = kx, h = height(kx);
  for (let x = kx + 1; x <= kx + w; x++) { // runs of equal height
    const n = x === kx + w ? -9 : height(x);
    if (n === h && ((x % 256) + 256) % 256 !== 0) continue;
    if (h > 0) {
      const l = x - a, v = Math.min(HEAP_H, h);
      g.drawImage(heapImage, ((a % 256) + 256) % 256, 0, l, v, a, -h, l, v);
      g.fillStyle = '#07080f'; g.fillRect(a, -h - 1, l, 1);
      if (h > 2) { g.fillStyle = TOP_EDGE; g.fillRect(a, -h, l, 1); }
    }
    a = x; h = n;
  }
  g.drawImage(stamps.canvas, 0, -STAMP_BASE);
}
