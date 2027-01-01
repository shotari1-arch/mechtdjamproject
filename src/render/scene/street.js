// render/scene/street.js - the road, the rubble heaps and the shards that settled on them.
import { SCALE, bake, clamp, dither, lerp, makeCanvas, noise, raw, rgb } from '../pixel/palette.js';
import { rubbleSprite } from '../pixel/sprites.js';
import { WORLD_PX } from '../space.js';
import { layer } from './layers.js';
import { PICTURES, repeat } from './pictures.js';

const R = Math.round, HEAP_W = 256, HEAP_H = 96, STONE = ['#0e131b', '#1e282d', '#35424a', '#56646a', '#808b8a', '#b9bdb0'].map(e => raw(...rgb(e)));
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
const TOP_EDGE = '#b9bdb0', STAMP_H = 150, STAMP_BASE = 128;

export const createStamps = () => makeCanvas(WORLD_PX, STAMP_H).getContext('2d'); // settled shards, drawn once each

export function drawStreet(g, rubble, stamps, kx, w, bottom) {
  const { road } = PICTURES;
  repeat(g, road, kx, 0, w, kx);
  g.fillStyle = '#0a0f14'; g.fillRect(kx, road.height, w, Math.max(0, bottom - road.height));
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

// The wet patches of the road mirror what the frame shows above it. floor: row of the street on the screen.
const WET_TOP = 10, WET_STEEP = 2.2; // rows of the kerb that stay dry, and how much the mirror squeezes the picture
export function drawWet(g, w, h, kx, floor) {
  const { wet } = PICTURES, rows = Math.min(wet.height, h - floor);
  if (rows <= WET_TOP) return;
  const m = layer('wet', w, wet.height), deep = (wet.height - WET_TOP) * WET_STEEP;
  m.setTransform(1, 0, 0, -1, 0, wet.height);
  m.drawImage(g.canvas, 0, floor - deep, w, deep, 0, 0, w, wet.height - WET_TOP);
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.fillStyle = 'rgba(0,0,0,0.3)'; m.fillRect(0, 0, w, wet.height);
  const mask = layer('wetMask', w, wet.height);
  repeat(mask, wet, kx, 0, w);
  m.globalCompositeOperation = 'destination-in'; m.drawImage(mask.canvas, 0, 0);
  g.drawImage(m.canvas, 0, floor);
}
