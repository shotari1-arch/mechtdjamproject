// render/fx/towerLooks.js - what the towers, the energy line, the carrier and the scrap leave in the air. Works in body units
// like all effects; fx.bolts: [{ kind: 'tracer' | 'arc', pad, points: [[x, y]], t, seed }], fx.notes: [{ text, x, y, t }].
import { TOWER_LOOKS } from '../../data/towerFigures.js';
import { unitX, unitY } from '../space.js';
import { SMOKE } from './clouds.js';
import { ICE, flash, spark } from './impacts.js';
import { mendFigure } from './mechDamage.js';

const at = p => [unitX(p.x), unitY(p.y)];
const ring = (fx, x, y, r, grow, life) => fx.particles.add({ kind: 'ring', x, y, r, grow, life, cold: true });

export const TOWER_EVENTS = {
  TOWER_SHOT(fx, e) { fx.bolts.push({ kind: 'tracer', pad: e.pad, points: [at(e.to)], t: 0, seed: 0 }); },
  TOWER_ARC(fx, e) {
    fx.bolts.push({ kind: 'arc', pad: e.pad, points: e.points.map(at), t: 0, seed: fx.time * 60 | 0 });
    for (const p of e.points) { const q = at(p); flash(fx, ...q, 46, ICE); spark(fx, ...q, 0, -1, 7, 380, 6, true); }
  },
  TOWER_BUILT(fx, e, x, y) { flash(fx, x, y, 120, ICE); ring(fx, x, y, 12, 360, 0.3); spark(fx, x, y, 0, -1, 20, 460, 6.28, true); },
  TOWER_SOLD(fx, e, x, y) { for (let i = 0; i < 8; i++) fx.clouds.add(SMOKE, x + (fx.clouds.rng() - 0.5) * 60, y, (fx.clouds.rng() - 0.5) * 80, -20, 9, 40, 0.8, 0.4); },
  SCRAP(fx, e, x, y) { // those of one blow make one word
    const near = fx.notes.find(n => n.t < 0.25 && Math.abs(n.x - x) < 60);
    if (near) { near.amount += e.amount; return; }
    fx.notes.push({ amount: e.amount, x, y, t: 0 });
  },
  LINE(fx, e, x, y) { flash(fx, x, y + 30, 60, ICE); spark(fx, x, y + 30, 0, 1, 9, 420, 2, true); },
  LINE_OFF(fx, e, x, y) { spark(fx, x, y, 0, -1, 6, 300, 6, true); },
  CARRIER_LIFT(fx, e, x, y) { ring(fx, x, y + 40, 20, 260, 0.3); },
  CARRIER_TOOK(fx, e, x, y) { flash(fx, x, y, 190, ICE); ring(fx, x, y, 90, -260, 0.3); },
  CARRIER_HOME(fx) { const { x, y } = fx.figure.motion.at?.['torso:torso'] || { x: 0, y: 0 }; if (x) ring(fx, x, y, 10, 300, 0.3); },
  CARRIER_GONE(fx, e) { fx.leaving = { x: e.x, y: e.y, t: 9, gone: 1e-3 }; },
  REPAIRED(fx, e, x, y) { if (e.slots.length) { mendFigure(fx, e.slots); spark(fx, x, y, 0, -1, 24, 420, 6.28); } },
  REACH_BASE(fx, e, x, y) { fx.shake.add(0.16); spark(fx, x, y, -1, -0.5, 14, 460, 2); fx.clouds.add(SMOKE, x, y, 0, -40, 10, 44, 0.9, 0.5); },
  HANGAR_LOST(fx, e, x, y) { fx.shake.add(0.7); flash(fx, x, y, 320); for (let i = 0; i < 14; i++) fx.clouds.add(SMOKE, x + (fx.clouds.rng() - 0.5) * 200, y, (fx.clouds.rng() - 0.5) * 160, -60 - fx.clouds.rng() * 90, 16, 70, 1.8, 0.6); },
};

export function stepTowerLooks(fx, h) {
  for (const b of fx.bolts) b.t += h;
  for (const n of fx.notes) { n.t += h; n.y -= h * 34; }
  fx.bolts = fx.bolts.filter(b => b.t < (b.kind === 'arc' ? TOWER_LOOKS.bolt : TOWER_LOOKS.tracer));
  fx.notes = fx.notes.filter(n => n.t < TOWER_LOOKS.note);
  if (fx.leaving && (fx.leaving.gone += h) > 1.3) fx.leaving = null;
}
