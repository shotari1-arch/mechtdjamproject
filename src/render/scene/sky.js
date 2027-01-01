// render/scene/sky.js - dusk sky with a low sun and three skylines in parallax.
import { disc } from '../pixel/draw.js';
import { bake, clamp, color, css, dither, noise, seededRandom, smoothNoise } from '../pixel/palette.js';

const SKY = ['#07080f', '#111523', '#131c3f', '#1b3d53', '#1b3d53', '#2c5c6b', '#3f807a', '#989b62', '#e68f35'];
let sky = null;

function drawSky(g, w, h, horizon) {
  if (!sky || sky.w !== w || sky.h !== h || sky.horizon !== horizon) {
    const sx = w * 0.70, sy = horizon - 34, ramp = SKY.map(color), disc = color('#fffaeb'), star = color('#abdbba');
    sky = { w, h, horizon, sx, sy, image: bake(w, h, (x, y) => {
      const d = Math.hypot(x - sx, y - sy);
      if (d < 19) return disc;
      let u = clamp(y / horizon, 0, 1) ** 1.25 * 7.6 + Math.max(0, 1 - d / 190) ** 2 * 2.6;
      const haze = smoothNoise(x / 90, y / 9, 3) * 0.6 + smoothNoise(x / 34, y / 5, 8) * 0.4;
      if (haze > 0.60 && y > 24) u += (haze - 0.60) * 5;
      if (y < horizon * 0.5 && noise(x, y, 77) > 0.9988) return star;
      return ramp[clamp(u + dither(x, y), 0, 8) | 0];
    }) };
  }
  g.drawImage(sky.image, 0, 0);
}

// parallax, width, height, colors, share of lit windows, seed
const SKYLINES = [
  [0.10, 960, 150, '#2c5c6b', '#1b3d53', 0, 3],
  [0.24, 1200, 190, '#1b3d53', '#131c3f', 0.12, 8],
  [0.45, 1500, 170, '#131c3f', '#111523', 0.20, 21],
];
const DEPTH = 130; // rows below the base of a skyline
let skylines = null;
function bakeSkyline([parallax, w, h, light, dark, windows, seed]) {
  const r = seededRandom(seed), A = color(light), B = color(dark), G = color('#f2be4c'), Z = color('#c8b069');
  const top = new Int16Array(w), local = new Int16Array(w), mast = new Uint8Array(w);
  for (let x = 0, n = 0; x < w;) {
    const b = Math.min(w - x, 18 + r() * 46 | 0), q = h * (0.22 + r() * 0.62) | 0, step = r() < 0.3 ? 1 : 0;
    n++;
    for (let i = 0; i < b; i++) { top[x + i] = q + (step && i > b * 0.3 && i < b * 0.7 ? 12 : 0); local[x + i] = n * 64 + i % 64; }
    if (r() < 0.4) mast[x + (b >> 1)] = 10 + r() * 22;
    if (r() < 0.25 && b > 24) for (let i = 4; i < 12; i++) top[x + i] += 20;
    x += b + (r() < 0.3 ? 5 : 0);
  }
  return { parallax, w, h: h + 40, image: bake(w, h + 40 + DEPTH, (x, y) => {
    const t = h + 40 - y;
    if (t <= 0) return dither(x, y) > 0.48 ? A : B; // foundations: seen below the horizon when the frame rises
    if (t > top[x]) return mast[x] && t < top[x] + mast[x] ? B : 0;
    const lx = local[x] % 64, b = local[x] >> 6;
    if (windows && lx > 2 && t < top[x] - 5 && lx % 5 < 2 && t % 7 < 3 && noise(b * 9 + (lx / 5 | 0), t / 7 | 0, seed) < windows) return noise(lx / 5 | 0, t / 7 | 0, b) > 0.5 ? G : Z;
    const v = lx < 2 ? 0.75 : t > top[x] - 2 ? 0.9 : 0.10 + 0.42 * Math.max(0, 1 - t / 60);
    return v + dither(x, y) - 0.5 > 0.5 ? A : B;
  }) };
}

function eachSkyline(w, kx, ky, horizon, draw) {
  skylines = skylines || SKYLINES.map(bakeSkyline);
  for (const p of skylines) {
    const y = Math.round(horizon - ky * p.parallax * 0.35 - p.h + 40);
    for (let x = -(((kx * p.parallax) % p.w + p.w) % p.w) | 0; x < w; x += p.w) draw(p.image, x, y);
  }
}

export function drawBackdrop(g, w, h, kx, ky, horizon) {
  drawSky(g, w, h, h * 0.84 | 0);
  eachSkyline(w, kx, ky, horizon, (image, x, y) => g.drawImage(image, x, y));
}

// The sun on the glow layer: only the part of the disc that no skyline covers.
export function drawSunGlow(glow, w, kx, ky, horizon) {
  glow.fillStyle = css('#f2be4c'); disc(glow, sky.sx, sky.sy, 18);
  glow.globalCompositeOperation = 'destination-out';
  eachSkyline(w, kx, ky, horizon, (image, x, y) => glow.drawImage(image, x, y));
  glow.globalCompositeOperation = 'source-over';
}
