// render/pixel/shapeCell.js - builds a cell of normals and materials from tapered capsules, so figures without
// part images get the same lighting, outline and palette as the mech.
import { clamp, smoothNoise } from './palette.js';
import { finishEdges } from './partImages.js';

// own: the tag of the capsule on top of each pixel, set by the caller (enemies tag their machine parts).
export class ShapeCell {
  constructor(size) { this.size = size; this.px = new Uint8Array(size * size * 6); this.own = new Uint8Array(size * size); this.tag = 0; this.half = size / 2; }
  begin() { this.px.fill(0); this.own.fill(0); this.tag = 0; this.x0 = this.y0 = this.size; this.x1 = this.y1 = 0; this.outline = []; }
  // A capsule from a (radius ra) to b (radius rb); (0, 0) is the middle of the cell. tone: 0..255, 170 is neutral.
  capsule(a, b, ra, rb, material, tone = 170) {
    const { size: n, half, px } = this, ax = a.x + half, ay = a.y + half, dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy || 1e-6, len = Math.sqrt(len2), r = Math.max(ra, rb);
    const x0 = clamp(Math.floor(Math.min(ax, ax + dx) - r), 1, n - 2), x1 = clamp(Math.ceil(Math.max(ax, ax + dx) + r), 1, n - 2);
    const y0 = clamp(Math.floor(Math.min(ay, ay + dy) - r), 1, n - 2), y1 = clamp(Math.ceil(Math.max(ay, ay + dy) + r), 1, n - 2);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = clamp(((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / len2, 0, 1), ox = x + 0.5 - ax - dx * t, oy = y + 0.5 - ay - dy * t, R = ra + (rb - ra) * t, d = Math.hypot(ox, oy);
      if (d > R) continue;
      const o = (y * n + x) * 6;
      this.own[y * n + x] = this.tag;
      px[o] = 128 + ox / R * 120; px[o + 1] = 128 - oy / R * 120; px[o + 2] = material + 1;
      px[o + 3] = d > R - 1.2 ? tone * 0.72 : tone; px[o + 4] = smoothNoise(t * len / 4 + 40, (ox * dy - oy * dx) / len / 4 + 40, this.tag + 1) * 255; // the rim separates overlapping limbs; wear stays on the limb
    }
    this.x0 = Math.min(this.x0, x0); this.x1 = Math.max(this.x1, x1); this.y0 = Math.min(this.y0, y0); this.y1 = Math.max(this.y1, y1);
  }
  // Only the pixels of one tag, as a cell of its own.
  only(tag) {
    const { size: n, own } = this, px = new Uint8Array(n * n * 6);
    for (let k = 0; k < own.length; k++) if (own[k] === tag && this.px[k * 6 + 2]) px[k * 6 + 2] = 1;
    return { px, x0: this.x0, x1: this.x1, y0: this.y0, y1: this.y1 };
  }
  finish() { this.outline = finishEdges(this.px, this, this.size, this.size); return this; }
}
