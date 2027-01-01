// render/scene/fixtures.js - street lamps, neon signs and the hangar.
import { SANDBOX } from '../../data/waves.js';
import { INK, bake, clamp, color, css, dither, makeCanvas, noise, ramp, smoothNoise } from '../pixel/palette.js';
import { FONT, text } from '../pixel/draw.js';
import { SCALE } from '../pixel/palette.js';
import { TILE, WORLD_UNITS, pxX } from '../space.js';

// --- Street lamps, one every few dozen meters; a blast next to one puts it out ---
const LAMP_W = 28, LAMP_H = 99, inside = (x, y, a, b, c, d) => x >= a && x < b && y >= c && y < d;
const lampImage = bake(LAMP_W, LAMP_H, (x, y) => {
  const s = (...o) => inside(x, y, ...o);
  if (s(2, 7, 9, 97)) return x === 2 || x === 6 ? INK : color(x === 3 ? '#68849f' : x === 4 ? '#37436c' : '#272b38');
  if (s(0, 9, 91, 99)) return x === 0 || x === 8 || y === 91 ? INK : color(y === 92 ? '#68849f' : '#37436c');
  if (s(3, 22, 4, 9)) return y === 4 || y === 8 ? INK : color(y === 5 ? '#68849f' : '#272b38');
  if (s(13, 27, 5, 10)) return x === 13 || x === 26 || y === 5 ? INK : color(y === 6 ? '#68849f' : '#4d4b57');
  return s(14, 26, 10, 13) ? color(y === 12 ? '#f2be4c' : '#efdc9f') : 0;
});
const lampGlow = bake(LAMP_W, LAMP_H, (x, y) => (inside(x, y, 14, 26, 10, 13) ? color('#f2be4c') : 0));
const lampCone = bake(77, 86, (x, y) => {
  const u = Math.abs(x - 38) / (6 + y * 0.37);
  return u < 1 && (1 - u * 0.5) * (1 - y / 96) > 0.28 + dither(x, y) * 0.62 ? 0xff0e1c2a : 0;
});
export function createLamps() {
  const lamps = [];
  for (let x = 190, i = 0; x < WORLD_UNITS - 100; x += 300 + noise(i, 4) * 150, i++) lamps.push({ x: x * SCALE | 0, y: -90, on: true });
  return lamps;
}
export function breakLamps(lamps, bursts) {
  for (const b of bursts) for (const l of lamps) if (Math.hypot(l.x / SCALE + 24 - b.x, l.y / SCALE - b.y) < b.r) l.on = false;
}
const near = (l, x0, x1) => l.x > x0 && l.x < x1;
export const drawLamps = (g, lamps, x0, x1) => { for (const l of lamps) if (near(l, x0, x1)) g.drawImage(lampImage, l.x, l.y - 8); };
export const drawLampGlow = (g, lamps, x0, x1) => { for (const l of lamps) if (l.on && near(l, x0, x1)) g.drawImage(lampGlow, l.x, l.y - 8); };
export const drawLampCones = (g, lamps, x0, x1) => { for (const l of lamps) if (l.on && near(l, x0 - 60, x1)) g.drawImage(lampCone, l.x + 20 - 38, l.y + 5); };

// --- Neon signs on the outer pillar; lit as long as the cells they hang on stand ---
const SIGNS = ['BAR', 'CINEMA', 'HOTEL', 'REPAIR'];
// A letter scaled up by two with smoothed corners, so its strokes match the density of the picture.
function bigLetter(c, hex) {
  const m = text(c, hex, false), w = m.width, h = m.height, d = m.getContext('2d').getImageData(0, 0, w, h).data, k = color(hex);
  const p = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  return bake(w * 2, h * 2, (X, Y) => {
    const x = X >> 1, y = Y >> 1, up = p(x, y - 1), right = p(x + 1, y), left = p(x - 1, y), down = p(x, y + 1);
    let on = p(x, y);
    if (up !== down && left !== right) {
      const a = Y & 1 ? down : up, b = X & 1 ? right : left;
      if (a === b) on = b;
    }
    return on ? k : 0;
  });
}
function createSign(b) {
  if (b.rows < 7) return null;
  if (!document.fonts.check(FONT)) return undefined; // ask again once the font is there
  const kind = b.id & 1 ? 4 : 5, [tube, bright, off] = kind === 4 ? ['#3fcbe4', '#c9ecec', '#2c5c6b'] : ['#e96873', '#e49da7', '#663441'];
  const letters = [...SIGNS[b.id % 4]], w = 26, h = letters.length * 24 + 8;
  const draw = board => {
    const q = makeCanvas(w, h), g = q.getContext('2d');
    if (board) { g.fillStyle = '#07080f'; g.fillRect(0, 0, w, h); }
    g.fillStyle = css(board ? off : tube);
    g.fillRect(2, 2, w - 4, 1); g.fillRect(2, h - 3, w - 4, 1); g.fillRect(2, 2, 1, h - 4); g.fillRect(w - 3, 2, 1, h - 4);
    letters.forEach((c, i) => { const m = bigLetter(c, board ? off : bright); g.drawImage(m, Math.round((w - m.width) / 2), i * 24 + 3); });
    return q;
  };
  const c = b.id % 3 ? b.cols - 1 : 0;
  return { board: draw(true), tubes: draw(false), w, h, kind, c, r0: 1, r1: Math.min(b.rows - 1, 1 + Math.ceil(h / TILE)), x: b.x + (c ? b.cols * TILE - 12 : -14), y: b.y + TILE + 5, on: true };
}
export function signOf(b, t) {
  if (b.sign === undefined) b.sign = createSign(b);
  const n = b.sign;
  if (!n) return null;
  for (let r = n.r0; r <= n.r1; r++) if (!b.alive(n.c, r)) return b.sign = null;
  n.on = !(b.id % 4 === 1 && noise(t * 14 | 0, b.id) > 0.86);
  return n;
}

// --- The hangar at the left end of the street ---
const HANGAR_H = 224;
let hangar = null;
function bakeHangar() {
  const w = Math.round(pxX(SANDBOX.hangarWidth)) - 12, h = HANGAR_H, steel = ramp('#111523', '#272b38', '#37436c', '#56658a', '#879eac'), door = ramp('#07080f', '#111523', '#272b38', '#4d4b57', '#6f6f77');
  const d0 = 44, d1 = w - 44, top = h - 150, yellow = color('#f2be4c'), dark = color('#231415');
  return bake(w, h, (x, y) => {
    if (x === 0 || y === 0 || x === w - 1) return INK;
    if (x >= d0 && x < d1 && y >= top) {
      if (x === d0 || x === d1 - 1 || y === top) return INK;
      if (y < top + 9) return ((x + y) >> 3) & 1 ? yellow : dark;
      return door[clamp(1.6 + ((y - top) % 12 < 2 ? -1.4 : (y - top) % 12 === 2 ? 1.2 : 0) - (y - top) / 120 + dither(x, y) * 0.8, 0, 4) | 0];
    }
    const px = x % 32, py = y % 32;
    return steel[clamp(1.9 + (px === 0 || py === 0 ? 0.9 : px === 31 || py === 31 ? -1.5 : 0) + (smoothNoise(x / 13, y / 20, 2) - 0.5) * 1.4 - x / w * 0.8 + dither(x, y) * 0.8, 0, 4) | 0];
  });
}
export function drawHangar(g, glow, x0) {
  hangar = hangar || bakeHangar();
  if (8 + hangar.width < x0) return;
  g.drawImage(hangar, 8, -HANGAR_H);
  const sign = text('HANGAR', '#efdc9f'), x = 8 + (hangar.width - sign.width >> 1);
  g.drawImage(sign, x, -HANGAR_H + 32); glow.drawImage(sign, x, -HANGAR_H + 32);
}
export const hangarLights = t => {
  const x = 8 + (Math.round(pxX(SANDBOX.hangarWidth)) - 12) / 2, L = [{ x, y: -HANGAR_H + 42, z: 14, r: 120, power: 0.7, kind: 3, pool: 88 }];
  if (Math.sin(t * 2.4) > 0) L.push({ x, y: -144, z: 14, r: 90, power: 0.6, kind: 5, pool: 64 });
  return L;
};
