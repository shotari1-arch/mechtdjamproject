// sim/hazards.js - what burns on the ground or hangs in the air for a moment and hurts whoever stands in it.
import { HAZARD } from '../data/cores.js';
import { foesOf, hitFoe } from './actors.js';
import { surfaceBelow } from './buildings.js';

// spec: { look, radius, life, damage, by, burn? }. look 'fire' lies on the surface below (x, y).
export function addHazard(state, who, x, y, spec) {
  state.hazards.push({ who, x, y: spec.look === 'fire' ? surfaceBelow(state.grid, x, y) : y, t: 0, bite: 0, spec });
  if (state.hazards.length > HAZARD.limit) state.hazards.shift();
}

export function updateHazards(state, own, slow = own) {
  for (const h of state.hazards) {
    const dt = h.who === state.mech ? own : slow;
    h.t += dt; h.bite -= dt;
    if (h.bite > 0) continue;
    h.bite = HAZARD.interval;
    const { radius, damage, by, burn } = h.spec;
    for (const foe of foesOf(state, h.who)) {
      if (Math.abs(foe.x - h.x) > radius + foe.w / 2 || h.y < foe.y - foe.h - radius || h.y > foe.y + radius) continue;
      const at = { x: Math.max(foe.x - foe.w / 2, Math.min(foe.x + foe.w / 2, h.x)), y: Math.max(foe.y - foe.h, Math.min(foe.y - 4, h.y - 6)) };
      hitFoe(state, h.who, foe, { damage, by, burn, ...at, dx: Math.sign(foe.x - h.x), quiet: true });
    }
  }
  state.hazards = state.hazards.filter(h => h.t < h.spec.life);
}
