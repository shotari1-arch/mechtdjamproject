// sim/combat.js - the combat part of a step: everything in flight, drones, what burns, then clashes by dashing.
import { updateDashClash } from './clash.js';
import { updateDrones } from './drones.js';
import { updateHazards } from './hazards.js';
import { updateHulks } from './hulks.js';
import { updateBurns } from './hurt.js';
import { updateProjectiles } from './projectiles.js';

export function updateCombat(state, dt) {
  updateProjectiles(state, dt);
  updateDrones(state, dt);
  updateHazards(state, dt);
  updateBurns(state, dt);
  updateHulks(state, dt);
  updateDashClash(state);
}
