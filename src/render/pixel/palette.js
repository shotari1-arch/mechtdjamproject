// render/pixel/palette.js - the 96-color palette of the effects, color matching, dithering and noise.
// 1 game pixel = 1.25 body units, so a 28 px street cell is a 32 px tile.
export const SCALE = 0.8; // game pixels per body unit
export const INK = 0xff0f0807, TAU = Math.PI * 2;
export const PALETTE = ('07080f111523231415192219131c3f3f161a272b382f225a182c5d172970432c215f1c15482b4e213f301b3d5337436c663441263a9925428558432f4b36888023184d4b5745542c7740261f5782265f4a2c5c6b634e86a02d1a2f58a9475c9b705d359347557b5b5481527656658a774eb0a14e2f2a748ebe2e1c5d74562f7e586f6f773f807a9869414274c381783d2e7eb1c64f21657cb98c6cb9bf5a6a68849fa47476bd6e2de93c253593a9917da38e8777339e70619880ae8a46e46b26c67a93989b62d57c60e9687337a5cd7a9ace879eacbe8f74b18dd152b2c247bd8de68f35b1a2a67bb899c8b069e49da798bae0e7a76e3fcbe4b8bb9bc9b0db75d6acdeb8a1aac6d2f2be4cabdbba84e1eddfced4efdc9fe9e4cbc9ececfffaeb').match(/.{6}/g).map(e => parseInt(e, 16));

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w | 0);
  c.height = Math.max(1, h | 0);
  return c;
}
// Bakes a canvas from a function that returns an ABGR pixel (0 = transparent).
export function bake(w, h, pixel) {
  const c = makeCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), p = new Uint32Array(im.data.buffer);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p[y * w + x] = pixel(x, y);
  g.putImageData(im, 0, 0);
  return c;
}

// --- Color matching in OKLab, hue weighted over lightness ---
const linear = e => (e <= 0.04045 ? e / 12.92 : ((e + 0.055) / 1.055) ** 2.4);
function oklab(r, g, b) {
  r = linear(r); g = linear(g); b = linear(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const LAB = PALETTE.map(e => oklab((e >> 16) / 255, (e >> 8 & 255) / 255, (e & 255) / 255));
const ABGR = Uint32Array.from(PALETTE, e => (0xff000000 | (e & 255) << 16 | e & 0xff00 | e >> 16) >>> 0);
function nearest(r, g, b) {
  const c = oklab(clamp(r, 0, 255) / 255, clamp(g, 0, 255) / 255, clamp(b, 0, 255) / 255);
  let best = 1e9, index = 0;
  for (let i = 0; i < LAB.length; i++) {
    const l = c[0] - LAB[i][0], a = c[1] - LAB[i][1], d = c[2] - LAB[i][2], e = l * l + 3 * (a * a + d * d);
    if (e < best) { best = e; index = i; }
  }
  return index;
}
export const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
export const abgr = (r, g, b) => ABGR[nearest(r, g, b)];
export const raw = (r, g, b) => (0xff000000 | Math.round(clamp(b, 0, 255)) << 16 | Math.round(clamp(g, 0, 255)) << 8 | Math.round(clamp(r, 0, 255))) >>> 0; // the color itself
export const color = hex => abgr(...rgb(hex)); // pixel value of the closest palette color
const cssCache = {};
export const css = hex => cssCache[hex] || (cssCache[hex] = '#' + PALETTE[nearest(...rgb(hex))].toString(16).padStart(6, '0'));
export const ramp = (...hex) => Uint32Array.from(hex, color), exact = (...hex) => Uint32Array.from(hex, e => raw(...rgb(e))); // exact: not matched to the palette

// Effect ramps, darkest first.
export const RAMPS = {
  fire: ramp('#7a2416', '#c64f21', '#ff8b2e', '#ffd76a', '#fffaeb'),
  ice: ramp('#1d3f6b', '#2f86c4', '#3fcbe4', '#84e1ed', '#ffffff'),
  ember: ramp('#802318', '#be2e1c', '#e46b26', '#f2be4c', '#fffaeb'),
  dust: exact('#1e282d', '#3a464d', '#5d6c70', '#838d8a', '#b0b4a8'),
  smoke: exact('#0e131b', '#1a2027', '#343e46', '#56646a', '#808b8a'),
};

// --- Ordered dithering and hash noise ---
export const BAYER = Float32Array.from([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], v => (v + 0.5) / 16);
export const dither = (x, y) => BAYER[(y & 3) << 2 | x & 3];
export function noise(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
export function smoothNoise(x, y, s) {
  const a = Math.floor(x), b = Math.floor(y);
  let u = x - a, v = y - b;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(noise(a, b, s), noise(a + 1, b, s), u), lerp(noise(a, b + 1, s), noise(a + 1, b + 1, s), u), v);
}
export function seededRandom(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
