// sim/combat.js - the combat part of a step: everything in flight, then clashes by dashing.
import { updateDashClash } from './clash.js';
import { updateProjectiles } from './projectiles.js';

export function updateCombat(state, dt) {
  updateProjectiles(state, dt);
  updateDashClash(state);
}
