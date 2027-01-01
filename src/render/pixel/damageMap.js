// render/pixel/damageMap.js - the damage of one part, kept in the part's own frame so that it turns with it.
// Every map pixel (half a game pixel) knows whether the material is gone, scorched, hot, stripped to bare metal,
// dented or tilted. cellAt() applies that to the part's rotated image; the normal lighting does the rest.
// Nothing here needs Canvas. Local coordinates: u along the image, v up, origin in the middle of the image.
import { HEAT } from '../../data/damage.js';
import { DARK, GLOW, JOINT, METAL } from './materials.js';
import { TAU, clamp, dither } from './palette.js';
import { IMAGES, bucketOf, finishEdges, partCell } from './partImages.js';

export const PER_PIXEL = 2;
const HEAT_RATE = 15; // hot parts are redrawn 15 times a second
const LAYERS = { gone: Uint8Array, soot: Uint8Array, bare: Uint8Array, heat: Float32Array, cold: Uint8Array, du: Int8Array, dv: Int8Array, tu: Int8Array, tv: Int8Array };
export const PUSH = 8; // du, dv: displacement in 1/8 game pixel

// The farthest point in 12 directions, as far: [[reach, u, v]].
const COS = Array.from({ length: 12 }, (_, q) => Math.cos(q / 12 * TAU)), SIN = COS.map((_, q) => Math.sin(q / 12 * TAU));
const nowhere = () => COS.map(() => [-1e9, 0, 0]);
function stretch(far, u, v) { for (let q = 0; q < 12; q++) { const d = u * COS[q] + v * SIN[q]; if (d > far[q][0]) { far[q][0] = d; far[q][1] = u; far[q][2] = v; } } }

// The square that holds a part: MAP map pixels wide, HALF game pixels from its middle to its edge.
const fieldOf = id => { const HALF = IMAGES[id].size / 2; return { HALF, MAP: HALF * 2 * PER_PIXEL, COUNT: (HALF * 2 * PER_PIXEL) ** 2 }; };
const masks = new Map();
function solidMask(id) { // where the intact part has material
  if (masks.has(id)) return masks.get(id);
  const { data, w, h, scale } = IMAGES[id], { HALF, MAP, COUNT } = fieldOf(id), out = new Uint8Array(COUNT);
  for (let b = 0; b < MAP; b++) for (let a = 0; a < MAP; a++) {
    const x = Math.floor(((a + 0.5) / PER_PIXEL - HALF) * scale + w / 2), y = Math.floor(((b + 0.5) / PER_PIXEL - HALF) * scale + h / 2);
    if (x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 2]) out[b * MAP + a] = 1;
  }
  masks.set(id, out);
  return out;
}

// Does the intact part have material within r of (u, v)?
export function touches(id, u, v, r) {
  const solid = solidMask(id), { HALF, MAP } = fieldOf(id), R = Math.ceil(r * PER_PIXEL), a0 = Math.floor((u + HALF) * PER_PIXEL), b0 = Math.floor((HALF - v) * PER_PIXEL);
  for (let b = Math.max(0, b0 - R); b <= Math.min(MAP - 1, b0 + R); b++) for (let a = Math.max(0, a0 - R); a <= Math.min(MAP - 1, a0 + R); a++) if (solid[b * MAP + a]) return true;
  return false;
}
// The farthest material in 12 directions; map: its damage, if any.
export function hullOf(id, map = null) {
  const solid = solidMask(id), { HALF, MAP, COUNT } = fieldOf(id), far = nowhere(), has = k => solid[k] && !(map && map.gone[k]);
  for (let k = 0; k < COUNT; k++) {
    if (!has(k) || (has(k - 1) && has(k + 1) && has(k - MAP) && has(k + MAP))) continue; // only the rim reaches far
    const u = (k % MAP + 0.5) / PER_PIXEL - HALF, v = HALF - ((k / MAP | 0) + 0.5) / PER_PIXEL;
    stretch(far, u, v);
  }
  return far.map(f => [f[1], f[2]]);
}
// The material of a part closest to its joint: where it is really held.
const anchors = new Map();
export function anchorOf(id) {
  if (anchors.has(id)) return anchors.get(id);
  const solid = solidMask(id), { u, v } = IMAGES[id], { HALF, MAP, COUNT } = fieldOf(id);
  let best = 1e9, at = [-u, -v];
  for (let k = 0; k < COUNT; k++) {
    if (!solid[k]) continue;
    const a = (k % MAP + 0.5) / PER_PIXEL - HALF, b = HALF - ((k / MAP | 0) + 0.5) / PER_PIXEL, d = Math.hypot(a + u, b + v);
    if (d < best) { best = d; at = [a, b]; }
  }
  anchors.set(id, at);
  return at;
}

export class DamageMap {
  constructor(id, from = null) {
    this.id = id; this.solid = solidMask(id); Object.assign(this, fieldOf(id)); this.version = this.removed = 0; this.coldAt = from ? from.coldAt : -1; this.hits = from ? { ...from.hits } : {};
    for (const k in LAYERS) this[k] = from ? from[k].slice() : new LAYERS[k](this.COUNT);
    this.key = ''; this.broken = false; // broken: a piece is already off
  }
  index(u, v) {
    const { HALF, MAP } = this;
    const a = Math.floor((u + HALF) * PER_PIXEL), b = Math.floor((HALF - v) * PER_PIXEL);
    return a < 0 || b < 0 || a >= MAP || b >= MAP ? -1 : b * MAP + a;
  }
  has(u, v) { const k = this.index(u, v); return k >= 0 && this.solid[k] === 1 && !this.gone[k]; }

  // Calls fn(k, x, y, d) for every map pixel within r of (u, v); x, y: offset in game pixels.
  around(u, v, r, fn) {
    const { HALF, MAP } = this;
    const a0 = Math.max(0, Math.floor((u - r + HALF) * PER_PIXEL)), a1 = Math.min(MAP - 1, Math.ceil((u + r + HALF) * PER_PIXEL));
    const b0 = Math.max(0, Math.floor((HALF - v - r) * PER_PIXEL)), b1 = Math.min(MAP - 1, Math.ceil((HALF - v + r) * PER_PIXEL));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      if (!this.solid[b * MAP + a]) continue;
      const x = (a + 0.5) / PER_PIXEL - HALF - u, y = HALF - (b + 0.5) / PER_PIXEL - v, d = Math.hypot(x, y);
      if (d <= r) fn(b * MAP + a, x, y, d);
    }
    this.version++;
  }
  remove(k) { if (!this.gone[k]) { this.gone[k] = 1; this.removed++; } }
  // until: when the pixel has cooled down. cold: it glows blue (plasma).
  warm(k, until, cold = 0) { if (until > this.heat[k]) this.cold[k] = cold; if (until > this.heat[k]) this.heat[k] = until; if (until > this.coldAt) this.coldAt = until; }

  // The part's image at this angle with the damage applied; same shape as partCell() plus `burn`, the palette
  // step of every scorched or glowing pixel (0 = none, 1 = black ... HEAT.colors.length = white hot; then the same
  // steps of HEAT.cold).
  cellAt(angle, side, now) {
    const image = IMAGES[this.id], bucket = bucketOf(image, angle), hot = now < this.coldAt;
    const key = bucket + '|' + side + '|' + this.version + '|' + (hot ? now * HEAT_RATE | 0 : '');
    if (key !== this.key) { this.key = key; this.cell = this.compose(partCell(this.id, angle, side), bucket / image.turns * TAU, side, hot ? now : 1e9); }
    return this.cell;
  }

  compose(base, angle, side, now) {
    const { HALF } = this, N = HALF * 2, c = Math.cos(angle), z = Math.sin(angle), px = new Uint8Array(N * N * 6), burn = new Uint8Array(N * N), src = base.px;
    const box = { x0: Math.max(0, base.x0 - 3), x1: Math.min(N - 1, base.x1 + 3), y0: Math.max(0, base.y0 - 3), y1: Math.min(N - 1, base.y1 + 3) };
    for (let j = box.y0; j <= box.y1; j++) for (let i = box.x0; i <= box.x1; i++) {
      const X = (i + 0.5 - HALF) * side, Y = HALF - j - 0.5, k = this.index(X * c + Y * z, -X * z + Y * c);
      if (k < 0 || this.gone[k]) continue;
      let from = j * N + i;
      if (this.du[k] || this.dv[k]) { // dented: the surface here was somewhere else
        const pu = this.du[k] / PUSH, pv = this.dv[k] / PUSH, a = Math.round(i + (pu * c - pv * z) * side), b = Math.round(j - (pu * z + pv * c));
        if (a < 0 || b < 0 || a >= N || b >= N) continue;
        from = b * N + a;
      }
      if (!src[from * 6 + 2]) continue;
      const at = j * N + i, e = at * 6, t = dither(i, j), s = this.soot[k] / 255, tu = this.tu[k], tv = this.tv[k];
      for (let q = 0; q < 5; q++) px[e + q] = src[from * 6 + q];
      if (tu || tv) { px[e] = clamp(px[e] + (tu * c - tv * z) * side, 4, 252); px[e + 1] = clamp(px[e + 1] + tu * z + tv * c, 4, 252); }
      if (this.bare[k]) { px[e + 2] = (this.bare[k] === 1 ? METAL : this.bare[k] === 2 ? JOINT : DARK) + 1; px[e + 3] = this.bare[k] === 1 ? 215 : 120; px[e + 4] = 255; }
      if (s > 0 && (s === 1 || px[e + 2] !== GLOW + 1)) { // a light shines through soot, a hole puts it out
        const q = s * 2.6 + t * 0.9;
        if (q > 2.5) burn[at] = 1; else if (q > 1.75) burn[at] = 2; else if (q > 0.95) px[e + 3] *= 0.5;
      }
      const h = (this.heat[k] - now) / HEAT.span;
      if (h > 0) burn[at] = (clamp(1 + h * HEAT.colors.length + (t - 0.5) * 0.9, 1, HEAT.colors.length) | 0) + (this.cold[k] ? HEAT.colors.length : 0);
    }
    return { px, burn, size: N, outline: finishEdges(px, box, N, N), ...box, dx: base.dx, dy: base.dy };
  }

  // Labels connected material. Bits smaller than `chip` map pixels are removed and returned as chips.
  // Returns { label, pieces: [{ id, size, u, v, hull: [[u, v]] }], chips: [{ u, v }] }.
  pieces(chip) {
    const { HALF, MAP, COUNT } = this, label = new Int16Array(COUNT), stack = new Int32Array(COUNT), pieces = [], chips = [];
    let next = 0;
    for (let start = 0; start < COUNT; start++) {
      if (!this.solid[start] || this.gone[start] || label[start]) continue;
      let top = 0, size = 0, su = 0, sv = 0;
      label[start] = ++next; stack[top++] = start;
      const first = top - 1, far = nowhere();
      while (top > first) {
        const k = stack[--top], a = k % MAP, b = k / MAP | 0, u = (a + 0.5) / PER_PIXEL - HALF, v = HALF - (b + 0.5) / PER_PIXEL;
        size++; su += u; sv += v;
        stretch(far, u, v);
        for (let side = 0; side < 4; side++) {
          const n = side === 0 ? (a > 0 ? k - 1 : -1) : side === 1 ? (a < MAP - 1 ? k + 1 : -1) : side === 2 ? k - MAP : k + MAP;
          if (n >= 0 && n < COUNT && this.solid[n] && !this.gone[n] && !label[n]) { label[n] = next; stack[top++] = n; }
        }
      }
      if (size >= chip) pieces.push({ id: next, size, u: su / size, v: sv / size, hull: far.map(f => [f[1], f[2]]) });
      else {
        chips.push({ u: su / size, v: sv / size });
        for (let k = 0; k < COUNT; k++) if (label[k] === next) this.gone[k] = 1;
        this.version++;
      }
    }
    return { label, pieces, chips };
  }
  // A copy that holds only the piece with this label.
  only(label, id) {
    const out = new DamageMap(this.id, this);
    for (let k = 0; k < this.COUNT; k++) if (label[k] !== id) out.gone[k] = 1;
    return out;
  }
  keep(label, id) { for (let k = 0; k < this.COUNT; k++) if (label[k] !== id) this.gone[k] = 1; this.version++; }
}
