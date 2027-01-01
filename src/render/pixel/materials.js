// render/pixel/materials.js - 8-step color ramps per material, from a cool shadow to a warm highlight,
// with a separate set for surfaces lit by fire, thrusters, lamps and neon signs.
import { PAINTED, PAINTS } from '../../data/paints.js';
import { abgr, lerp, rgb } from './palette.js';

export const MATERIALS = 10, STEPS = 8;
export const [ARMOR, PLATE, DARK, JOINT, METAL, GLOW, RUBBER, BRASS, GLASS, WHITE] = Array(MATERIALS).keys();
const mix = (a, b, t) => [0, 1, 2].map(i => lerp(a[i], b[i], t));
const SHADOW = [16, 14, 34], HIGHLIGHT = [255, 246, 220];

// [light 0..5][material][step]; lights: none, fire, thruster, lamp or window, sea-green neon, pink neon.
export function buildRamps({ colors, flame }) {
  const out = new Uint32Array(6 * MATERIALS * STEPS);
  const lights = [null, [255, 150, 60], flame === 'ice' ? [90, 215, 240] : [255, 110, 40], [255, 196, 112], [70, 215, 235], [255, 96, 140]];
  colors.forEach((hex, m) => {
    const c = rgb(hex);
    const steps = [...[0.86, 0.68, 0.48, 0.28, 0.10].map(t => mix(c, SHADOW, t)), c, mix(c, HIGHLIGHT, 0.34), mix(c, HIGHLIGHT, 0.72)];
    for (let l = 0; l < 6; l++) {
      steps.forEach((q, i) => {
        let k = q;
        if (m === GLOW) k = i < 3 ? mix(c, SHADOW, 0.5 - i * 0.2) : mix(c, [255, 255, 255], (i - 3) * 0.2);
        else if (l) { const w = i / 7; k = mix(q, q.map((v, j) => v * 0.45 + lights[l][j] * (0.25 + 0.55 * w)), 0.30 + 0.45 * w); }
        out[(l * MATERIALS + m) * STEPS + i] = abgr(...k);
      });
    }
  });
  return out;
}

const cache = new Map();
export function paintRamps(paint) {
  if (!cache.has(paint)) cache.set(paint, buildRamps(PAINTS[paint]));
  return cache.get(paint);
}
// paints: { part of PAINTED: key of PAINTS }. Returns the ramps of every group of the figure.
export const groupRamps = paints => Object.fromEntries(Object.entries(PAINTED).flatMap(([part, { groups }]) => groups.map(g => [g, paintRamps(paints[part])])));
