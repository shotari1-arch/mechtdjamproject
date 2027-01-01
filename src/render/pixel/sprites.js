// render/pixel/sprites.js - effect sprites, each baked once: clouds, light pools, rubble. warmSprites() bakes
// the large ones before the game starts, so that the first explosion does not stall the picture.
import { INK, RAMPS, TAU, bake, clamp, dither, noise, raw, rgb, smoothNoise } from './palette.js';

const memo = (cache, key, make) => { let k = cache.get(key); if (!k) cache.set(key, k = make()); return k; };

// A cloud: a noisy ball lit from the top left. Later phases tear holes instead of fading.
const RADII = [3, 4, 6, 8, 11, 15, 20, 26, 34, 44], PHASES = 8, CLOUD_RAMPS = [RAMPS.dust, RAMPS.smoke, RAMPS.fire, RAMPS.ice], clouds = new Map();
export function cloudSprite(kind, grain, radius, phase) {
  let r = RADII[0];
  for (const e of RADII) if (Math.abs(e - radius) < Math.abs(r - radius)) r = e;
  const z = grain & 1, f = clamp(phase * PHASES | 0, 0, PHASES - 1);
  return memo(clouds, kind + '|' + z + '|' + r + '|' + f, () => bake(r * 2 + 3, r * 2 + 3, (a, b) => {
    const x = (a - r - 1) / r, y = (b - r - 1) / r, d = Math.hypot(x, y), s = 1.7 + r / 16, w = f / (PHASES - 1), p = dither(a, b);
    const u = smoothNoise(a / r * s + z * 9, b / r * s + 3, kind * 7 + z) * 0.74 + smoothNoise(a / r * s * 2.3, b / r * s * 2.3 + z * 5, 4) * 0.26, rim = 1 - d + (u - 0.5) * 0.62;
    if (rim < 0.06 || u < w * 0.86 - 0.12 + (p - 0.5) * 0.12 - (1 - d) * 0.10) return 0;
    const v = kind >= 2 ? 4.6 * (1 - w) * (0.45 + rim * 0.7) + u * 1.2 - w * 0.6 : 1.9 - (x * 0.55 + y * 0.85) * 1.5 + (u - 0.5) * 2.4 - w * 0.4;
    return CLOUD_RAMPS[kind][clamp(v + p - 0.5, 0, 4) | 0];
  }));
}

// A pool of light on the world: dithered bands, so light on a wall is made of pixels too.
const POOL_COLORS = [null, [255, 150, 70], [255, 150, 70], [255, 188, 104], [70, 205, 225], [255, 84, 130], [70, 190, 240]], pools = new Map();
export function lightPool(kind, radius) {
  const r = Math.max(8, Math.round(radius / 8) * 8), c = POOL_COLORS[kind];
  return memo(pools, kind * 1000 + r, () => bake(r * 2, r * 2, (a, b) => {
    const d = Math.hypot(a + 0.5 - r, b + 0.5 - r) / r;
    if (d >= 1) return 0;
    const v = Math.min(1, Math.floor((1 - d) ** 1.25 * 6 + dither(a, b) * 0.9) / 5);
    return v <= 0 ? 0 : (0xff000000 | c[2] * v << 16 | (c[1] * v | 0) << 8 | c[0] * v) >>> 0;
  }));
}

// blastPools: [light kind, radius] of what explosions throw.
export function warmSprites(blastPools) {
  for (const r of RADII) for (let i = 0; i < 8 * PHASES; i++) cloudSprite(i & 3, i >> 2 & 1, r, (i >> 3) / PHASES);
  for (const [kind, r] of blastPools) lightPool(kind, r);
}

// A piece of rubble: a polygon with a bright top edge and an outline. Kinds follow the tiles of a building.
const RUBBLE = {
  1: ['#33232a', '#5a3d3a', '#8b6a58'], 2: ['#28333b', '#46545c', '#788587'], 3: ['#141d29', '#22384a', '#647783'],
  4: ['#283634', '#465853', '#7f8f7f'], 5: ['#3a2319', '#6b402b', '#a8744f'],
}, rubble = new Map();
export function rubbleSprite(kind, radius, angle, grain) {
  const r = clamp(Math.round(radius), 1, 12), bucket = ((Math.round(angle / TAU * 12) % 12) + 12) % 12, q = grain & 3;
  return memo(rubble, kind * 1e5 + r * 1e3 + bucket * 10 + q, () => {
    const c = Math.cos(bucket / 12 * TAU), s = Math.sin(bucket / 12 * TAU), R = RUBBLE[kind].map(hex => raw(...rgb(hex)));
    const inside = (a, b) => {
      const x = ((a - r - 1) * c + (b - r - 1) * s) / r, y = (-(a - r - 1) * s + (b - r - 1) * c) / r;
      return Math.max(Math.abs(x) * (0.95 + q * 0.08), Math.abs(y) * (1.2 + (3 - q) * 0.16), Math.abs(x + y) * 0.74, Math.abs(x - y) * (0.62 + q * 0.1)) <= 0.98;
    };
    return bake(r * 2 + 3, r * 2 + 3, (a, b) => {
      if (!inside(a, b)) return r > 2 && (inside(a - 1, b) || inside(a + 1, b) || inside(a, b - 1) || inside(a, b + 1)) ? INK : 0;
      return !inside(a, b - 1) ? R[2] : !inside(a, b + 1) || !inside(a + 1, b) ? R[0] : R[1];
    });
  });
}

// A dithered ground shadow.
const shadows = new Map();
export function drawShadow(g, x, y, radius) {
  const r = Math.round(radius);
  if (r < 3) return;
  const k = memo(shadows, r, () => bake(r * 2, 7, (a, b) => (((a - r + 0.5) / r) ** 2 + ((b - 3) / 3.4) ** 2 < 1 && (a + b) & 1 ? INK : 0)));
  g.drawImage(k, Math.round(x) - r, Math.round(y) - 3);
}
