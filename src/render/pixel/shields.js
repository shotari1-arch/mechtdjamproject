// render/pixel/shields.js - the energy shield of a figure's parts, drawn over the finished figure: a thin shell a few
// pixels off the armor that lights up where it was hit. STYLES hold the looks; SHIELD.style in data/damage.js picks one.
import { SHIELD } from '../../data/damage.js';
import { BAYER, TAU, clamp, color, noise, smoothNoise } from './palette.js';

const STRONG = SHIELD.strong.map(color), WEAK = SHIELD.weak.map(color), GAP = 3; // GAP: pixels between armor and shell
const bell = (v, width) => Math.max(0, 1 - Math.abs(v) / width);

// Nearest center of a hexagon grid with cells of radius s, and how far (x, y) is from the cell's border (0 = on it).
// The result is one shared object: this runs for every pixel.
const HEX = { col: 0, row: 0, x: 0, y: 0, edge: 0 };
function hexagon(x, y, s) {
  const w = s * 1.732, h = s * 1.5, row = Math.round(y / h);
  let near = 1e9, second = 1e9;
  for (let j = row - 1; j <= row + 1; j++) {
    const shift = (j & 1) * 0.5, col = Math.round(x / w - shift), dy = y - j * h;
    for (let i = col - 1; i <= col + 1; i++) {
      const dx = x - (i + shift) * w, d = dx * dx + dy * dy;
      if (d < near) { second = near; near = d; HEX.col = i; HEX.row = j; HEX.x = (i + shift) * w; HEX.y = j * h; } else if (d < second) second = d;
    }
  }
  HEX.edge = Math.sqrt(second) - Math.sqrt(near);
  return HEX;
}
// Directions and lengths of the lightning bolts; they jump 15 times a second.
const BOLTS = [];
function bolts(f, seed) {
  if (BOLTS.f !== f || BOLTS.seed !== seed) {
    BOLTS.f = f; BOLTS.seed = seed; BOLTS.length = 0;
    for (let i = 0; i < 6; i++) if (noise(i, f, seed) > 0.3) BOLTS.push(i / 6 * TAU + seed + f * 0.4);
  }
  return BOLTS;
}

// Each style: (p) => brightness, 0 = nothing ... 1 = white. p: { x, y: from the hit, r: distance from it, u: 0..1 of the
// time, rim: on the outer edge, seed, dome: 0 in the
// middle ... 1 on the edge of the dome }. flake: the piece of a bursting shell that (x, y) belongs to,
// [column, row, its center x, y], or null in a gap. free: not bound to the armor.
export const STYLES = {
  // A wave runs over the armor and lights the contour as it passes.
  ripple: { name: 'Ripple', light({ r, u, rim }) {
    const front = u * 95, fade = 1 - u;
    const wave = Math.max(bell(r - front, 7), 0.6 * bell(r - front + 17, 4)) * fade, hit = bell(r, 15) * bell(u, 0.28);
    return Math.max(wave * 1.05, hit * 1.2, rim && r < front + 4 ? 0.72 * fade : 0);
  } },
  // Hexagons flare up one after another and go out in no order.
  hex: { name: 'Hexagons', light({ x, y, r, u, rim, seed }) {
    if (r > 72) return 0;
    const h = hexagon(x, y, 5.2), d = Math.sqrt(h.x * h.x + h.y * h.y), late = noise(h.col, h.row, seed), start = d / 62 * 0.34 + late * 0.07, age = (u - start) / (0.34 + late * 0.3);
    if (age < 0 || age > 1 || d > 64) return 0;
    const power = (1 - age) * (1 - d / 84);
    return h.edge < 1.5 || rim ? power * 1.05 : power * (age < 0.22 ? 0.95 : 0.34) * (r < 16 ? 1.3 : 1);
  }, flake: (x, y) => { const h = hexagon(x, y, 5.2); return h.edge < 1.3 ? null : [h.col, h.row, h.x, h.y]; } },
  // Lightning crawls over the shell and jumps along the contour.
  arcs: { name: 'Lightning', light({ x, y, r, u, rim, seed }) {
    const f = u * 15 | 0, fade = 1 - u, reach = 16 + 58 * Math.min(1, u * 3), near = 1 - r / reach;
    if (near <= 0) return 0;
    const a = Math.atan2(y, x), wild = (smoothNoise(r / 5 + 40, f * 7, seed) - 0.5) * 2.3 + (smoothNoise(r / 2.2 + 40, f * 5, seed + 1) - 0.5) * 0.8;
    let bolt = 0;
    for (const q of bolts(f, seed)) { const turn = (a - q - wild) / TAU, d = Math.abs(turn - Math.round(turn)) * TAU * r; bolt = Math.max(bolt, d < 0.9 ? 1 : 0.5 * bell(d, 2.8)); }
    return Math.max(bolt * (0.55 + 0.6 * near) * Math.min(1, fade * 1.5), rim && noise((x + 99) / 4, (y + 99) / 4 + f * 9, seed) > 0.45 ? 0.9 * fade : 0, bell(r, 9) * bell(u, 0.25) * 1.3);
  } },
  // A glass dome around the whole part: a bright rim on the side of the hit, rings that spread from it.
  dome: { name: 'Dome', free: true, light({ r, u, dome }) {
    if (dome > 1) return 0;
    const fade = 1 - u, near = clamp(1 - r / 74, 0, 1), rim = bell(dome - 0.97, 0.07), glass = dome ** 5 * 0.55;
    return Math.max(rim * (0.35 + near) * fade, glass * near * fade, bell(r - u * 78, 5) * 0.8 * fade * near, bell(r, 11) * bell(u, 0.3) * 1.3);
  } },
  // Square pixels flicker from the hit outward, like a screen that loses its signal.
  grid: { name: 'Pixels', light({ x, y, r, u, rim, seed }) {
    const i = Math.floor((x + 400) / 4), j = Math.floor((y + 400) / 4), gap = Math.floor(x + 400) % 4 === 3 || Math.floor(y + 400) % 4 === 3, n = noise(i, j, seed), d = Math.hypot((i + 0.5) * 4 - 400, (j + 0.5) * 4 - 400), start = d / 70 * 0.4 + n * 0.14;
    const hit = bell(r, 12) * bell(u, 0.2) * 1.3;
    if (u < start) return hit;
    const fade = 1 - (u - start) / (1 - start), on = noise(i, j, seed + 1 + (u * 9 | 0)) < fade * 1.1 - 0.05;
    return Math.max(hit, rim ? 0.6 * fade : on && !gap ? fade * (u - start < 0.12 ? 1.1 : 0.35 + 0.45 * n) : 0);
  }, flake: (x, y) => (Math.floor(x + 400) % 4 === 3 || Math.floor(y + 400) % 4 === 3 ? null : [Math.floor(x / 4), Math.floor(y / 4), Math.floor(x / 4) * 4 + 2, Math.floor(y / 4) * 4 + 2]) },
};
export const styleNames = Object.keys(STYLES);

// cells: [{ cell, size, X, Y }] - what the shield covers, as drawn into `buffer`. s: { x, y: where it was hit in game
// pixels, t: seconds since, left: 0..1 of its strength, 0 = it bursts, style, seed }
export function drawShield(buffer, cells, s) {
  const { w, h, px, glow, ox, oy } = buffer, style = STYLES[s.style || SHIELD.style], burst = s.left <= 0, u = s.t / (burst ? SHIELD.burst : SHIELD.time), pad = GAP + 1;
  if (u >= 1 || !cells.length) return;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const { cell: c, X, Y } of cells) if (c.x1 >= c.x0) { x0 = Math.min(x0, X + c.x0); x1 = Math.max(x1, X + c.x1); y0 = Math.min(y0, Y + c.y0); y1 = Math.max(y1, Y + c.y1); }
  if (x1 < x0) return;
  const W = x1 - x0 + 1 + pad * 2, H = y1 - y0 + 1 + pad * 2, far = new Uint8Array(W * H).fill(9); x0 -= pad; y0 -= pad;
  for (const { cell: c, size, X, Y } of cells) for (let j = c.y0; j <= c.y1; j++) for (let i = c.x0; i <= c.x1; i++) if (c.px[(j * size + i) * 6 + 2]) far[(Y + j - y0) * W + X + i - x0] = 0;
  for (let d = 1; d <= GAP; d++) for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { // grows the armor outward
    const k = j * W + i;
    if (far[k] === 9 && (far[k - 1] === d - 1 || far[k + 1] === d - 1 || far[k - W] === d - 1 || far[k + W] === d - 1)) far[k] = d;
  }
  const hx = s.x - ox - x0, hy = s.y - oy - y0, mx = W / 2, my = H / 2, C = !burst && s.left < SHIELD.weakBelow ? WEAK : STRONG, seed = s.seed || 1;
  const put = (a, b, v) => { // brightness -> dithered color step
    if (a < 0 || b < 0 || a >= w || b >= h) return;
    const q = v * (C.length + 0.4) + BAYER[(b & 3) << 2 | a & 3] - 1.03;
    if (q >= 0) px[b * w + a] = glow[b * w + a] = C[Math.min(C.length - 1, q | 0)];
  };
  const grow = style.free ? 16 : 0, rx = mx + grow * 0.5, ry = my + grow * 0.5, domeAt = (i, j) => (style.free ? Math.sqrt(((i - mx) / rx) ** 2 + ((j - my) / ry) ** 2) : 0);
  if (burst) { // the shell flies apart, away from the hit
    const flake = style.flake || ((x, y) => { const a = Math.floor(x / 5 + smoothNoise(x / 4 + 40, y / 4 + 40, seed)), b = Math.floor(y / 5 + smoothNoise(x / 4 + 40, y / 4 + 40, seed + 1)); return [a, b, a * 5, b * 5]; });
    for (let j = -grow; j < H + grow; j++) for (let i = -grow; i < W + grow; i++) {
      const on = style.free ? bell(domeAt(i, j) - 0.9, 0.11) : i >= 0 && j >= 0 && i < W && j < H && far[j * W + i] <= GAP ? 1 : 0, x = i - hx, y = j - hy, f = on ? flake(x, y) : null;
      if (!f) continue;
      const q = noise(f[0], f[1], seed + 3), n = Math.hypot(x, y) || 1, a = Math.atan2(f[3], f[2]) + (noise(f[0], f[1], seed + 4) - 0.5) * 0.3, go = (8 + q * 34) * u * (2 - u), life = 0.45 + noise(f[0], f[1], seed + 5) * 0.55;
      if (u < life) put(Math.round(x0 + i + Math.cos(a) * go), Math.round(y0 + j + Math.sin(a) * go + u * u * 16), (1 - u / life) * (0.5 + 0.6 * bell(n, 70)) + 0.12);
    }
    return;
  }
  for (let j = -grow; j < H + grow; j++) for (let i = -grow; i < W + grow; i++) {
    const f = i < 0 || j < 0 || i >= W || j >= H ? 9 : far[j * W + i];
    if (!style.free && f > GAP) continue;
    const x = i - hx, y = j - hy, v = style.light({ x, y, r: Math.sqrt(x * x + y * y), u, rim: f === GAP, dome: domeAt(i, j), seed });
    if (v > 0) put(x0 + i, y0 + j, v * Math.min(1, (1 - u) * 5));
  }
}
