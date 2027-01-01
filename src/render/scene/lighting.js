// render/scene/lighting.js - the night: a light map multiplied over the world layer, and bloom from the glow layer.
import { clamp } from '../pixel/palette.js';
import { lightPool } from '../pixel/sprites.js';
import { HALO_MARGIN, windowHalo } from './city.js';
import { layer } from './layers.js';

const AMBIENT = '#9aa2a8'; // cloudy night: all the light walls get away from any source

// Multiplies the world layer by ambient + light pools + lit windows, then draws it. lights: [{ x, y, pool, kind, power }]
export function lightWorld(g, world, w, h, kx, ky, lights, buildings, glow) {
  const m = layer('light', w, h);
  m.fillStyle = AMBIENT; m.fillRect(0, 0, w, h); m.globalCompositeOperation = 'lighter';
  for (const s of lights) {
    if (!s.pool) continue;
    const k = lightPool(s.kind, s.pool), x = Math.round(s.x - kx - k.width / 2), y = Math.round(s.y - ky - k.height / 2);
    if (x > w || y > h || x + k.width < 0 || y + k.height < 0) continue;
    m.globalAlpha = clamp(s.power, 0, 1); m.drawImage(k, x, y);
  }
  m.globalAlpha = 1;
  for (const b of buildings) {
    if (!b.lit.size) continue;
    const x = b.x - kx - HALO_MARGIN, y = b.y - ky - HALO_MARGIN;
    if (x < w && y < h && x + b.w + HALO_MARGIN * 2 > 0) m.drawImage(windowHalo(b), x, y);
  }
  m.drawImage(glow, 0, 0);
  m.globalCompositeOperation = 'destination-in'; m.drawImage(world.canvas, 0, 0);
  world.setTransform(1, 0, 0, 1, 0, 0);
  world.globalCompositeOperation = 'multiply'; world.drawImage(m.canvas, 0, 0); world.globalCompositeOperation = 'source-over';
  g.drawImage(world.canvas, 0, 0);
}

// The glow layer goes down through 1/2, 1/4 ... 1/32 and comes back added up: a wide, cheap halo.
export function bloom(g, glow, w, h, strength = 1) {
  const levels = [2, 4, 8, 16, 32].map(e => { const q = layer('bloom' + e, Math.ceil(w / e), Math.ceil(h / e)); q.imageSmoothingEnabled = true; return q; });
  let from = glow.canvas;
  for (const q of levels) { q.drawImage(from, 0, 0, from.width, from.height, 0, 0, from.width / 2, from.height / 2); from = q.canvas; }
  for (let i = levels.length - 1; i > 0; i--) {
    const a = levels[i].canvas, b = levels[i - 1];
    b.globalCompositeOperation = 'lighter'; b.globalAlpha = 0.85; b.drawImage(a, 0, 0, a.width * 2, a.height * 2);
  }
  const top = levels[0];
  top.globalCompositeOperation = 'destination-out'; top.globalAlpha = 0.9; top.drawImage(glow.canvas, 0, 0, w / 2, h / 2); // the source keeps its color, its surroundings shine
  g.save();
  g.globalCompositeOperation = 'lighter'; g.imageSmoothingEnabled = true;
  for (let s = strength; s > 0; s--) { g.globalAlpha = Math.min(1, s); g.drawImage(top.canvas, 0, 0, top.canvas.width * 2, top.canvas.height * 2); }
  g.restore();
}
