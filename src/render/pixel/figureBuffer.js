// render/pixel/figureBuffer.js - the pixel buffer of one figure. Parts and flames write straight into
// pixels; a second image holds only the glowing ones and feeds the bloom.
import { BAYER, INK, RAMPS, clamp, color, makeCanvas, noise, smoothNoise } from './palette.js';
import { CRISP, GLOW, JOINT, MATERIALS, METAL, STEPS } from './materials.js';
import { partCell } from './partImages.js';
import { HEAT } from '../../data/damage.js';

const FLASH = 0xffe0f6ff, BURN = [...HEAT.colors, ...HEAT.cold].map(color), HOT = HEAT.colors.length, GLOWING = 4; // from this step on a hot pixel feeds the bloom
const MATERIAL_VIEW = ['#efdc9f', '#e46b26', '#2f225a', '#4274c3', '#84e1ed', '#fffaeb', '#231415', '#f2be4c', '#339e70', '#e49da7'].map(color);
export const view = { mode: 0 }; // workshop inspection: 1 = normals, 2 = materials

export class FigureBuffer {
  constructor(w, h) {
    this.w = w; this.h = h; this.ox = this.oy = 0; // game-pixel position of the top left corner
    this.canvas = makeCanvas(w, h); this.g = this.canvas.getContext('2d');
    this.image = this.g.createImageData(w, h); this.px = new Uint32Array(this.image.data.buffer);
    this.glowCanvas = makeCanvas(w, h); this.glowG = this.glowCanvas.getContext('2d');
    this.glowImage = this.glowG.createImageData(w, h); this.glow = new Uint32Array(this.glowImage.data.buffer);
  }
  clear() { this.px.fill(0); this.glow.fill(0); }
  commit() { this.g.putImageData(this.image, 0, 0); return this.canvas; }
  commitGlow() { this.glowG.putImageData(this.glowImage, 0, 0); return this.glowCanvas; }

  // Draws a part with its joint at (x, y). o: { ramps, side, far: limb on the far side, wear: 0..1, flash, power: of its lights,
  // damage: DamageMap, now: time for its hot edges, crisp: five flat steps of light, for paints with ramps of their own }
  // lights: [{ x, y, z, r, power, kind: 1 fire | 2 thruster | 3 lamp | 4, 5 neon | 6 ice }]
  part(id, x, y, angle, o, lights) {
    const at = this.locate(id, x, y, angle, o);
    this.shade(at.cell, at.size, at.X, at.Y, o, lights.filter(l => Math.hypot(l.x - x, l.y - y) < l.r + at.size * 0.55));
  }
  // Where part() draws: its cell and the buffer pixel of the cell's corner.
  locate(id, x, y, angle, { damage, side, now }) {
    const cell = damage ? damage.cellAt(angle, side, now) : partCell(id, angle, side);
    return { cell, size: cell.size, X: Math.round(x) - this.ox + cell.dx - cell.size / 2, Y: Math.round(y) - this.oy + cell.dy - cell.size / 2 };
  }

  // Lights a cell of normals and materials with its corner at buffer pixel (X, Y).
  shade(cell, size, X, Y, o, lights) {
    const { px: src, outline, burn } = cell, { w, h, px, glow } = this, R = o.ramps, dim = o.far ? 0.58 : 1, { wears, crisp } = o;
    for (let i = 0; i < outline.length; i += 2) {
      const a = X + outline[i], b = Y + outline[i + 1];
      if (a >= 0 && b >= 0 && a < w && b < h) { px[b * w + a] = INK; glow[b * w + a] = 0; }
    }
    for (let j = cell.y0; j <= cell.y1; j++) {
      const b = Y + j;
      if (b < 0 || b >= h) continue;
      for (let i = cell.x0; i <= cell.x1; i++) {
        const e = (j * size + i) * 6, m = src[e + 2] - 1, a = X + i;
        if (m < 0 || a < 0 || a >= w) continue;
        const at = b * w + a;
        glow[at] = 0;
        if (o.flash) { px[at] = FLASH; continue; }
        if (view.mode) { px[at] = view.mode === 2 ? MATERIAL_VIEW[m] : (0xff000000 | 200 << 16 | src[e + 1] << 8 | src[e]) >>> 0; continue; }
        const scorch = burn ? burn[j * size + i] : 0;
        if (scorch) { px[at] = BURN[scorch - 1]; if ((scorch - 1) % HOT + 1 >= GLOWING) glow[at] = px[at]; continue; }
        const threshold = BAYER[(j & 3) << 2 | i & 3];
        if (m === GLOW) {
          const v = clamp((o.power ?? 1) * Math.min(1, src[e + 3] / 170) * 6.4 * (o.far ? 0.7 : 1) + threshold, 0, 7) | 0;
          px[at] = R[GLOW * STEPS + v];
          if (v > 3) glow[at] = R[GLOW * STEPS + 3];
          continue;
        }
        const nx = (src[e] - 128) / 127, ny = (src[e + 1] - 128) / 127, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), edge = src[e + 5];
        const d = -0.46 * nx + 0.74 * ny + 0.49 * nz; // the moon, fixed in the world
        let tone = src[e + 3] / 170, v = 0.17 + 0.07 * ny + 0.80 * (d > 0 ? d : 0), shine = -0.27 * nx + 0.42 * ny + 0.86 * nz, hot = 0;
        const wear = wears ? wears[cell.own[j * size + i]] : o.wear || 0; // wears: of each tag of a ShapeCell
        if (wear > 0) {
          const u = src[e + 4] / 255, worn = wear * 0.82;
          if (u < worn) { tone *= u < worn - 0.16 ? 0.40 : 0.62; shine = 0; if (wear > 0.6 && u > worn - 0.013) hot = 1; }
        }
        v *= tone * dim;
        if (shine > 0.93) v += (m === METAL || m === JOINT ? 0.34 : 0.14) * (shine - 0.93) * 14 * dim;
        if (edge & 1) v += 0.17 * dim;
        if (edge & 2) v -= 0.09;
        if (crisp) v = ((0.2 + 0.08 * ny + 0.86 * (d > 0 ? d : 0)) * Math.min(1.36, tone) + (shine > 0.93 ? (m === METAL ? 1.6 : 0.5) * (shine - 0.93) * tone : 0) + (edge & 1 ? 0.24 : 0)) * dim;
        let warm = 0, kind = 1;
        for (const l of lights) {
          const lx = l.x - (a + this.ox), ly = (b + this.oy) - l.y, dist = Math.sqrt(lx * lx + ly * ly + l.z * l.z), fade = 1 - dist / l.r;
          if (fade <= 0) continue;
          const f = (nx * lx + ny * ly + nz * l.z) / dist;
          if (f <= 0) continue;
          const s = f * fade * fade * l.power * (o.far ? 0.8 : 1);
          v += crisp ? s * tone * (1 - 0.8 * Math.min(1, v)) : s * (0.35 + 0.65 * tone); // a lamp does not wash out the painted detail
          if (s > warm) { warm = s; kind = l.kind; }
        }
        const step = crisp ? v * 4 + 0.5 + (threshold - 0.5) * 0.35 : v * 6.7 + threshold * 0.56 + 0.10, n = crisp ? CRISP[step < 0 ? 0 : step > 4 ? 4 : step | 0] : step < 0 ? 0 : step > 7 ? 7 : step | 0;
        px[at] = hot ? RAMPS.ember[2] : R[((warm > 0.13 + threshold * 0.16 ? kind : 0) * MATERIALS + m) * STEPS + n];
      }
    }
  }

  // A dithered flame cone without an outline, from (x, y) along (dx, dy).
  flame(x, y, dx, dy, length, width, colors, t) {
    if (length < 2) return;
    const n = Math.hypot(dx, dy) || 1, { w, h } = this;
    dx /= n; dy /= n; x -= this.ox; y -= this.oy; length *= 0.88 + 0.22 * noise(t * 30, x, 5);
    const R = length + width + 2, xa = Math.max(0, x - R | 0), xb = Math.min(w - 1, x + R | 0), ya = Math.max(0, y - R | 0), yb = Math.min(h - 1, y + R | 0), f = t * 26;
    for (let j = ya; j <= yb; j++) for (let i = xa; i <= xb; i++) {
      const u = (i + 0.5 - x) * dx + (j + 0.5 - y) * dy, v = -(i + 0.5 - x) * dy + (j + 0.5 - y) * dx, a = u / length;
      if (a < -0.04 || a > 1) continue;
      const half = width * (a < 0.16 ? 0.72 + a * 2.2 : 1.07 * (1 - ((a - 0.16) / 0.84) ** 1.6)) + (smoothNoise(u / 3.2 - f, v / 2.4, 9) - 0.5) * 2.4 * a;
      if (Math.abs(v) > half) continue;
      const heat = (1 - a) * 3.5 + (1 - Math.abs(v) / (half + 0.01)) * 2.3 - 0.9 + BAYER[(j & 3) << 2 | i & 3], k = heat < 0 ? 0 : heat > 4 ? 4 : heat | 0;
      if (heat < 0.35 && a > 0.5) continue;
      this.px[j * w + i] = colors[k]; this.glow[j * w + i] = colors[Math.min(k, 3)];
    }
  }
}
