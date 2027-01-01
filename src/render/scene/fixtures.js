// render/scene/fixtures.js - street lamps, neon signs and the hangar.
import { SANDBOX } from '../../data/waves.js';
import { INK, bake, clamp, color, css, dither, makeCanvas, noise, raw, rgb, smoothNoise } from '../pixel/palette.js';
import { FONT, text } from '../pixel/draw.js';
import { SCALE } from '../pixel/palette.js';
import { TILE, WORLD_UNITS, pxX } from '../space.js';

// --- Street lamps, one every few dozen meters; a blast next to one puts it out ---
const solid = hex => raw(...rgb(hex));
const LAMP_W = 28, LAMP_H = 99, inside = (x, y, a, b, c, d) => x >= a && x < b && y >= c && y < d;
const lampImage = bake(LAMP_W, LAMP_H, (x, y) => {
  const s = (...o) => inside(x, y, ...o), POLE = ['#46545a', '#2a343a', '#151c22'].map(solid);
  if (s(14, 26, 8, 10)) return solid('#ffe2a4');
  if (s(13, 27, 6, 10)) return POLE[y === 6 ? 0 : 2];
  if (s(5, 27, 3, 6)) return POLE[y - 3];
  if (y > 5 && y < 15 && Math.abs(15 - y - (x - 6)) < 1 && x < 15) return POLE[2]; // brace
  const r = y > 89 ? 3 : y > 86 ? 2 : 1;
  return x >= 6 - r && x <= 6 + r && y > 2 ? POLE[x < 6 ? 0 : x === 6 ? 1 : 2] : 0;
});
const lampGlow = bake(LAMP_W, LAMP_H, (x, y) => (inside(x, y, 14, 26, 8, 10) ? solid('#ffe2a4') : 0));
const lampCone = bake(95, 89, (x, y) => { // dust in the light, in dithered steps
  const u = Math.abs(x - 47) / (5 + y * 0.46), v = (1 - u) ** 0.8 * (1 - (89 - y) * 0.002) * (0.75 + 0.5 * smoothNoise(x / 20, y / 14, 6));
  return u < 1 ? raw(...rgb('#ffcf86').map(e => e * 0.13 * Math.floor(v * 6 + dither(x, y)) / 6)) : 0;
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
export const drawLampCones = (g, lamps, x0, x1) => { for (const l of lamps) if (l.on && near(l, x0 - 60, x1)) g.drawImage(lampCone, l.x + 20 - 47, l.y + 2); };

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
const tones = (...hex) => hex.map(solid);
function bakeHangar() {
  const w = Math.round(pxX(SANDBOX.hangarWidth)) - 12, h = HANGAR_H, steel = tones('#12181d', '#28333b', '#46545c', '#69797c', '#a6b0a8'), rust = tones('#170f0d', '#3a2319', '#6b402b', '#a06c48', '#dcb07c'), door = tones('#080b10', '#131b24', '#26333f', '#42535f', '#7f919a'), lit = tones('#6d3c1c', '#a86226', '#d98e38', '#f2b75a', '#fbd98a');
  const d0 = 44, d1 = w - 44, top = h - 150, yellow = solid('#f2b75a'), dark = solid('#120e0d'), at = (r, v, x, y) => r[clamp(v + dither(x, y) * 0.8, 0, 4) | 0];
  return bake(w, h, (x, y) => {
    if (x === 0 || x === w - 1) return INK;
    const stain = smoothNoise(x / 9, y / 40, 2) * 0.6 + smoothNoise(x / 3, y / 26, 5) * 0.4, grain = (stain - 0.5) * 1.5;
    if (y < 9) return at(steel, [3.4, 3, 2.2, 1.4, 0.2, 2.4, 1.8, 1, 0][y] + grain * 0.5, x, y); // cornice
    if (x >= d0 && x < d1 && y >= top) {
      const u = y - top, k = u % 15, panel = (x - d0) % 41;
      if (x === d0 || x === d1 - 1 || u === 0) return INK;
      if (u < 10) return (x + y >> 3) & 1 ? (stain > 0.68 ? solid('#a86226') : yellow) : dark;
      if (u < 14) return at(door, 0, x, y); // shade under the beam
      return at(stain > 0.66 && k > 9 ? rust : door, 1.9 + (k < 1 ? 1.3 : k === 14 ? -1.7 : k === 13 ? -0.8 : 0) + (panel === 0 ? -1.4 : panel === 1 ? 0.7 : 0) + grain * 0.7 - u / 170, x, y);
    }
    const side = x < d0 ? x : w - 1 - x;
    if (y >= top - 7 && x >= d0 - 7 && x < d1 + 7) return at(steel, y < top - 5 ? 3.2 : x < d0 - 5 || x >= d1 + 5 ? 2.6 : 1.7 + grain * 0.5, x, y); // door frame
    if (side > 8 && side < 14 && y > 30) return at(rust, 2.7 - (side - 9) * 0.55 * (x < d0 ? 1 : -1) * (x < d0 ? 1 : -1) + (y % 44 < 3 ? 1 : 0) - (y % 44 === 3 ? 2 : 0), x, y); // pipes
    const a = side - 18, b = (y - 88) % 46;
    if (a >= 0 && a < 16 && y > 88 && y < 178 && b < 22) { // tall works windows next to the door
      if (a === 0 || a === 15 || b === 0 || b === 21 || a % 5 === 0 || b % 7 === 0) return at(steel, b === 21 ? 3 : 0.3, x, y);
      return noise(a / 5 | 0, (y - 88) / 7 | 0, x < d0 ? 3 : 8) > 0.42 ? at(lit, 2.5 - b / 14, x, y) : at(door, 0.8 + (a + b) % 9 / 6, x, y);
    }
    const px = (x + (y / 24 & 1) * 20) % 40, py = y % 24; // slabs in a bond
    return at(stain > 0.74 ? rust : steel, 1.75 + (px === 0 || py === 0 ? 0.8 : px === 39 || py === 23 ? -1.5 : (px === 3 || px === 36) && (py === 3 || py === 20) ? -1.2 : 0) + grain - y / h * 0.5, x, y);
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
