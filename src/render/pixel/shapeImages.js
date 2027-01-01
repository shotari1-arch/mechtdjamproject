// render/pixel/shapeImages.js - part images built from tapered capsules instead of loaded ones, in the same format
// (see IMAGES in partImages.js), so that they turn, catch light and take damage like every other part.
import { PART_SPRITES } from '../../data/partSprites.js';
import { clamp } from './palette.js';

const MARGIN = 2, RIM = 1.1; // the darker rim separates overlapping shapes

// shapes: [x0, y0, x1, y1, r0, r1, material, tone] in game pixels from the joint, y down.
export function shapeImage(shapes, seed) {
  const n = PART_SPRITES.size, data = new Uint8Array(n * n * 4), span = (k, s) => shapes.flatMap(q => [q[k] + s * q[4], q[k + 2] + s * q[5]]);
  const x0 = Math.min(...span(0, -1)), x1 = Math.max(...span(0, 1)), y0 = Math.min(...span(1, -1)), y1 = Math.max(...span(1, 1));
  const edge = Math.ceil(Math.max(x1 - x0, y1 - y0)) + MARGIN, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    const x = ((a + 0.5) / n - 0.5) * edge + cx, y = ((b + 0.5) / n - 0.5) * edge + cy, o = (b * n + a) * 4;
    for (const [ax, ay, bx, by, ra, rb, material, tone = 170] of shapes) {
      const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1), R = ra + (rb - ra) * t, u = x - ax - dx * t, v = y - ay - dy * t, d = Math.hypot(u, v);
      if (d > R) continue;
      data[o] = 128 + u / R * 120; data[o + 1] = 128 - v / R * 120; data[o + 2] = material + 1; data[o + 3] = d > R - RIM && R > 2 ? tone * 0.7 : tone;
    }
  }
  return { axis: 'forward', w: n, h: n, scale: n / edge, edge, area: edge * edge, size: Math.max(64, Math.ceil((Math.hypot(x1 - x0, y1 - y0) + 4) / 2) * 2), turns: 128, u: cx, v: -cy, data, seed }; // u, v: from the joint to the middle, v up
}
