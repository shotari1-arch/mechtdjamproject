// render/pixel/shields.js - the energy shield of a figure's parts, drawn over the finished figure: a shell a few pixels off
// the armor that shines as long as the shield is up. A hit sends a wave over it, and the last one blows it apart.
import { SHIELD } from '../../data/damage.js';
import { BAYER, color, noise, smoothNoise } from './palette.js';

const SHELL = 5; // thickness of the standing shell, in pixels
const STRONG = SHIELD.strong.map(color), WEAK = SHIELD.weak.map(color), GAP = 3; // GAP: pixels between armor and shell
const bell = (v, width) => Math.max(0, 1 - Math.abs(v) / width);

// The wave runs over the armor and lights the contour as it passes. r: distance from the hit, u: 0..1 of the time,
// rim: on the outer edge of the shell. Returns the brightness: 0 = nothing ... 1 = white.
function ripple(r, u, rim) {
  const front = u * 150, fade = 1 - u;
  const wave = Math.max(bell(r - front, 13), 0.7 * bell(r - front + 26, 7)) * fade, hit = bell(r, 30) * bell(u, 0.35);
  return Math.max(wave * 1.15, hit * 1.3, rim && r < front + 6 ? 1.1 * fade : 0);
}

// cells: [{ cell, size, X, Y }] - what the shield covers, as drawn into `buffer`. s: { x, y: where it was hit in game
// pixels, t: seconds since, left: 0..1 of its strength, 0 = it bursts, seed }
export function drawShield(buffer, cells, s) {
  const { w, h, px, glow, ox, oy } = buffer, burst = s.left <= 0, u = s.t / (burst ? SHIELD.burst : SHIELD.time), pad = GAP + 1;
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
  const hx = s.x - ox - x0, hy = s.y - oy - y0, C = !burst && s.left < SHIELD.weakBelow ? WEAK : STRONG, seed = s.seed || 1;
  const put = (a, b, v) => { // brightness -> dithered color step
    if (a < 0 || b < 0 || a >= w || b >= h) return;
    const q = v * (C.length + 0.4) + BAYER[(b & 3) << 2 | a & 3] - 1.03;
    if (q >= 0) px[b * w + a] = glow[b * w + a] = C[Math.min(C.length - 1, q | 0)];
  };
  if (burst) { // the shell flies apart in flakes, away from the hit
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (far[j * W + i] > GAP) continue;
      const x = i - hx, y = j - hy, a = Math.floor(x / 5 + smoothNoise(x / 4 + 40, y / 4 + 40, seed)), b = Math.floor(y / 5 + smoothNoise(x / 4 + 40, y / 4 + 40, seed + 1)); // a, b: its flake
      const go = (8 + noise(a, b, seed + 3) * 34) * u * (2 - u), angle = Math.atan2(b * 5, a * 5) + (noise(a, b, seed + 4) - 0.5) * 0.3, life = 0.45 + noise(a, b, seed + 5) * 0.55;
      if (u < life) put(Math.round(x0 + i + Math.cos(angle) * go), Math.round(y0 + j + Math.sin(angle) * go + u * u * 16), (1 - u / life) * (0.5 + 0.6 * bell(Math.hypot(x, y) || 1, 70)) + 0.12);
    }
    return;
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const f = far[j * W + i], x = i - hx, y = j - hy, v = f > GAP ? 0 : ripple(Math.sqrt(x * x + y * y), u, f === GAP);
    if (v > 0) put(x0 + i, y0 + j, v * Math.min(1, (1 - u) * 5));
  }
}

let owner = new Uint8Array(0), ring = new Uint8Array(0);
// The standing field around a whole machine. parts: [{ cells, see drawShield, left: 0..1 of its strength, rise: seconds since it
// came back }]; where a shield is down the shell has a gap.
export function drawField(buffer, parts, t) {
  const { w, h, px, glow } = buffer;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (const { cells } of parts) for (const { cell: c, X, Y } of cells) if (c.x1 >= c.x0) { x0 = Math.min(x0, X + c.x0); x1 = Math.max(x1, X + c.x1); y0 = Math.min(y0, Y + c.y0); y1 = Math.max(y1, Y + c.y1); }
  if (x1 < x0) return;
  const pad = SHELL + 1, W = x1 - x0 + 1 + pad * 2, H = y1 - y0 + 1 + pad * 2; x0 -= pad; y0 -= pad;
  if (owner.length < W * H) { owner = new Uint8Array(W * H); ring = new Uint8Array(W * H); }
  owner.fill(0, 0, W * H); ring.fill(9, 0, W * H); // owner: index of the part + 1, ring: pixels from the armor
  parts.forEach(({ cells }, n) => { for (const { cell: c, size, X, Y } of cells) for (let j = c.y0; j <= c.y1; j++) for (let i = c.x0, k = (Y + j - y0) * W + X + i - x0; i <= c.x1; i++, k++) if (c.px[(j * size + i) * 6 + 2]) { owner[k] = n + 1; ring[k] = 0; } });
  for (let d = 1; d <= SHELL; d++) for (let j = 1; j < H - 1; j++) for (let k = j * W + 1, end = k + W - 2; k < end; k++) {
    if (ring[k] !== 9) continue;
    const from = ring[k - 1] === d - 1 ? k - 1 : ring[k + 1] === d - 1 ? k + 1 : ring[k - W] === d - 1 ? k - W : ring[k + W] === d - 1 ? k + W : -1;
    if (from >= 0) { ring[k] = d; owner[k] = owner[from]; }
  }
  const sweep = t * 90 % (W + H + 120); // a gleam that wanders over the shell
  const looks = parts.map(({ left, rise }) => ({ left, C: left < SHIELD.weakBelow ? WEAK : STRONG, line: rise < SHIELD.rise ? H * (1 - rise / SHIELD.rise) : -99, beat: left < SHIELD.weakBelow ? 0.12 * Math.sin(t * 22) : 0.05 * Math.sin(t * 3) }));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, f = ring[k], a = x0 + i, b = y0 + j;
    if (f > SHELL || a < 0 || b < 0 || a >= w || b >= h) continue;
    const q = looks[owner[k] - 1], gleam = bell(i + j - sweep, 16), fresh = q.line > -99 ? bell(j - q.line, 12) : 0;
    if (q.left <= 0 || j < q.line - 6) continue;
    const v = Math.max(f === 0 ? gleam * 0.24 : f < 3 ? 0.14 + gleam * 0.3 : (f === SHELL ? 0.5 : 0.78) + q.beat + gleam * 0.35, fresh);
    const level = v * (q.C.length + 0.4) + BAYER[(b & 3) << 2 | a & 3] - 1.03;
    if (level >= 0) { const c = q.C[Math.min(q.C.length - 1, level | 0)]; px[b * w + a] = c; if (f > 2 || fresh) glow[b * w + a] = c; }
  }
}
