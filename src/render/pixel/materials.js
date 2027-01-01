// render/pixel/materials.js - 8-step color ramps per material, from a cool shadow to a warm highlight,
// with a separate set for surfaces lit by fire, thrusters, lamps and neon signs. A paint with ramps of its own
// (PAINTS) keeps its colors exactly; shade() picks five of the eight steps from it, so its light falls in flat planes.
import { PAINTED, PAINTS } from '../../data/paints.js';
import { abgr, lerp, raw, rgb } from './palette.js';

export const MATERIALS = 10, STEPS = 8;
export const [ARMOR, PLATE, DARK, JOINT, METAL, GLOW, RUBBER, BRASS, GLASS, WHITE] = Array(MATERIALS).keys();
const mix = (a, b, t) => [0, 1, 2].map(i => lerp(a[i], b[i], t));
const SHADOW = [16, 14, 34], HIGHLIGHT = [255, 246, 220];

export const CRISP = [0, 2, 4, 5, 7]; // the steps of the five colors of an own ramp
const OWN = { white: WHITE, armor: ARMOR, dark: DARK, metal: METAL };

// [light 0..5][material][step]; lights: none, fire, thruster, lamp or window, sea-green neon, pink neon.
export function buildRamps({ colors, flame, ramps = {} }) {
  const own = Object.fromEntries(Object.entries(ramps).map(([k, r]) => { const c = r.map(rgb); return [OWN[k], [c[0], mix(c[0], c[1], 0.5), c[1], mix(c[1], c[2], 0.5), c[2], c[3], mix(c[3], c[4], 0.5), c[4]]]; }));
  const out = new Uint32Array(7 * MATERIALS * STEPS);
  const lights = [null, [255, 150, 60], flame === 'ice' ? [90, 215, 240] : [255, 110, 40], [255, 196, 112], [70, 215, 235], [255, 96, 140], [120, 225, 255]];
  colors.forEach((hex, m) => {
    const c = rgb(hex);
    const steps = own[m] || [...[0.86, 0.68, 0.48, 0.28, 0.10].map(t => mix(c, SHADOW, t)), c, mix(c, HIGHLIGHT, 0.34), mix(c, HIGHLIGHT, 0.72)];
    for (let l = 0; l < 7; l++) {
      steps.forEach((q, i) => {
        let k = q;
        if (m === GLOW) k = i < 3 ? mix(c, SHADOW, 0.5 - i * 0.2) : mix(c, [255, 255, 255], (i - 3) * 0.2);
        else if (l) { const w = i / 7; k = mix(q, q.map((v, j) => v * 0.45 + lights[l][j] * (0.25 + 0.55 * w)), 0.30 + 0.45 * w); }
        out[(l * MATERIALS + m) * STEPS + i] = own[m] ? raw(...k) : abgr(...k);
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
