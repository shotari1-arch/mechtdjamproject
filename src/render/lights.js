// render/lights.js - collects every light of the frame, in game pixels. pool: radius of the patch on walls and
// street; r and z: reach and depth for figures (negative z = behind them, only their edges catch it).
import { BLAST } from '../data/tuning.js';
import { UNIT } from '../data/kits.js';
import { PAINTS } from '../data/paints.js';
import { PROJECTILES } from '../data/projectiles.js';
import { SCALE, noise } from './pixel/palette.js';
import { inView } from './scene/city.js';
import { hangarLights, signOf } from './scene/fixtures.js';
import { towerLights } from './scene/towers.js';
import { TILE, pxX, pxY } from './space.js';

// The pools that flashes throw (see flash() in fx/impacts.js), baked before the game starts: [light kind, radius].
export const BLAST_POOLS = [[1, 190], [1, BLAST.radius / UNIT * 2.6], [6, 70], ...Object.values(PROJECTILES).flatMap(p => [[p.visual.light, p.blast * 2.6], [p.visual.light, p.visual.flash]])].map(([kind, r]) => [kind, r * SCALE * 2.2]);

export function collectLights(state, fx, city, lamps, paint, x0, x1) {
  const L = [], seen = (x, r) => x > x0 - r && x < x1 + r, body = state.mech.body;
  for (const b of fx.flashes) { const u = 1 - b.t / 0.22, r = b.r * SCALE; L.push({ x: b.x * SCALE, y: b.y * SCALE, z: 34, r: r * 2.3, power: 1.05 * u, kind: b.kind, pool: r * 2.2 }); }
  for (const p of state.projectiles) {
    const { light, glow, pool } = PROJECTILES[p.kind].visual;
    if (p.active) L.push({ x: pxX(p.x), y: pxY(p.y), z: 20, r: glow, power: 0.6, kind: light, pool });
  }
  const { beam } = state.mech;
  if (beam) for (const u of [0, 0.35, 0.7, 1]) { const x = pxX(beam.x0 + (beam.x1 - beam.x0) * u); if (seen(x, 130)) L.push({ x, y: pxY(beam.y0 + (beam.y1 - beam.y0) * u), z: 26, r: 120, power: 0.6, kind: 6, pool: 100 }); }
  for (const o of fx.fires) {
    const x = o.x * SCALE, f = 0.85 + 0.15 * noise(fx.time * 12 | 0, o.x);
    if (seen(x, 130)) L.push({ x, y: o.y * SCALE - 14, z: 12, r: 120 * o.k, power: 1.4 * f, kind: 1, pool: 100 * o.k * f });
  }
  L.push(...towerLights(state, fx, seen));
  for (const l of lamps) if (l.on && seen(l.x, 110)) L.push({ x: l.x + 20, y: l.y + 8, z: 14, r: 120, power: 0.7, kind: 3, pool: 90 });
  if (seen(110, 130)) L.push(...hangarLights(fx.time));
  for (const b of city.buildings) {
    if (!inView(b, x0 - 100, x1 + 100)) continue;
    const n = signOf(b, fx.time);
    if (n && n.on) L.push({ x: n.x + n.w / 2, y: n.y + n.h / 2, z: 11, r: 140, power: 0.8, kind: n.kind, pool: 104 });
    for (const i of b.lit) { const x = b.x + (i % b.cols + 0.5) * TILE; if (seen(x, 50)) L.push({ x, y: b.y + ((i / b.cols | 0) + 0.5) * TILE, z: -5, r: 64, power: 0.7, kind: 3 }); }
  }
  if (body.base !== 'wreck' && body.drive.power > 0.1) {
    const c = body.pose.mid, p = body.drive.power;
    L.push({ x: c.x * SCALE - body.facing * 18, y: c.y * SCALE + 24, pool: 48 + 42 * p, power: 0.8 * p, kind: PAINTS[paint].flame === 'ice' ? 6 : 1, r: 0 });
  }
  return L;
}
// The few lights that matter for a figure at (x, y).
export function lightsNear(L, x, y, n) {
  const far = l => Math.hypot(l.x - x, l.y - y) - l.r;
  return L.filter(l => l.r && far(l) < 90).sort((a, b) => far(a) - far(b)).slice(0, n);
}
