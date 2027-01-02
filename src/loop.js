// loop.js - the fixed-step simulation loop. No DOM: main.js feeds it real time.
import { PRESSED } from './state.js';
import { updateBase } from './sim/base.js';
import { updateCores } from './sim/cores.js';
import { updateMech } from './sim/mech.js';
import { updateEnemies } from './sim/enemies.js';
import { updateCombat } from './sim/combat.js';
import { stepTraining } from './sim/training.js';
import { updateTowers } from './sim/towers.js';
import { updateBuildings } from './sim/buildings.js';

export const FIXED_DT = 1 / 60;
export const MAX_DT = 0.05;

export function stepSim(state, dt) {
  state.time += dt;
  updateBase(state, dt); // before the orders of this step: it moves the mech as well
  updateMech(state, dt);
  updateTowers(state, dt);
  updateEnemies(state, dt);
  updateCombat(state, dt);
  updateBuildings(state, dt);
  updateCores(state, dt); // last: it answers the events of this step
  if (state.training) stepTraining(state, dt);
  // Edge-triggered inputs are consumed by the first step that sees them.
  for (const k of PRESSED) if (k !== 'restartPressed') state.input[k] = false; // main.js restarts
}

// Runs every whole step that fits in `acc` seconds and returns the unspent time.
// A clash starts its hit-stop on the spot: the rest of the frame is dropped.
// pace: below 1 in slow motion. The steps get shorter, not fewer, so that everything keeps moving in every frame.
export function advance(state, acc, pace = 1) {
  while (acc >= FIXED_DT) {
    if (state.training && state.training.card) return 0; // a freeze frame
    stepSim(state, FIXED_DT * pace);
    acc -= FIXED_DT;
    if (state.hitStop > 0) return 0;
  }
  return acc;
}
