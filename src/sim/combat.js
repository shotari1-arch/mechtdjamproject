// sim/combat.js - the combat part of a step: everything in flight, what burns, then clashes by dashing.
import { updateDashClash } from './clash.js';
import { updateBurns } from './hurt.js';
import { updateProjectiles } from './projectiles.js';

export function updateCombat(state, dt) {
  updateProjectiles(state, dt);
  updateBurns(state, dt);
  updateDashClash(state);
}
