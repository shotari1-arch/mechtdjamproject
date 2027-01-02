// sim/combat.js - the combat part of a step: everything in flight, drones, what burns, then clashes by dashing.
// slow: the time of the enemies, see sim/slowTime.js.
import { updateDashClash } from './clash.js';
import { updateDrones } from './drones.js';
import { updateHazards } from './hazards.js';
import { updateBurns } from './hurt.js';
import { updateProjectiles } from './projectiles.js';

export function updateCombat(state, dt, slow = dt) {
  updateProjectiles(state, dt, slow);
  updateDrones(state, dt);
  updateHazards(state, dt, slow);
  updateBurns(state, slow);
  updateDashClash(state);
}
