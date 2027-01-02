// loop.js - the fixed-step simulation loop. No DOM: main.js feeds it real time.
import { PRESSED } from './state.js';
import { updateBase } from './sim/base.js';
import { updateCores } from './sim/cores.js';
import { updateMech } from './sim/mech.js';
import { updateEnemies } from './sim/enemies.js';
import { updateCombat } from './sim/combat.js';
import { stepSlowTime } from './sim/slowTime.js';
import { stepTraining } from './sim/training.js';
import { updateTowers } from './sim/towers.js';
import { updateBuildings } from './sim/buildings.js';

export const FIXED_DT = 1 / 60;
export const MAX_DT = 0.05;

export function stepSim(state, dt) {
  state.time += dt;
  updateBase(state, dt); // before the orders of this step: it moves the mech as well
  updateMech(state, dt);
  stepSlowTime(state, dt);
  const slow = dt * state.pace; // the time of everything that is not the mech's own
  updateTowers(state, dt, slow);
  updateEnemies(state, slow);
  updateCombat(state, dt, slow);
  updateBuildings(state, slow);
  updateCores(state, dt, slow); // last: it answers the events of this step
  if (state.training) stepTraining(state, dt);
  // Edge-triggered inputs are consumed by the first step that sees them.
  for (const k of PRESSED) if (k !== 'restartPressed') state.input[k] = false; // main.js restarts
}

// Runs every whole step that fits in `acc` seconds and returns the unspent time.
// A clash starts its hit-stop on the spot: the rest of the frame is dropped.
export function advance(state, acc) {
  while (acc >= FIXED_DT) {
    if (state.training && state.training.card) return 0; // a freeze frame
    stepSim(state, FIXED_DT);
    acc -= FIXED_DT;
    if (state.hitStop > 0) return 0;
  }
  return acc;
}
