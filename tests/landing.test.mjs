// tests/landing.test.mjs - landings: how deep the hips sink, and what a landing costs.
import { createRig, updateLandingSpring } from '../src/render/mechRig.js';
import { CELL } from '../src/sim/buildings.js';
import { applyMass } from '../src/sim/mech.js';
import { DT, block, check, count, run, sandbox, step } from './helpers.mjs';

// Drops the mech from a height and returns the deepest hip drop as a fraction of its height.
function hipBend(massClass, height) {
  const s = sandbox();
  s.mech.massClass = massClass;
  s.mech.y -= height; s.mech.grounded = false;
  const rig = createRig();
  let deepest = 0;
  for (let i = 0; i < 120; i++) {
    updateLandingSpring(rig, s.mech, step(s), DT);
    deepest = Math.max(deepest, rig.springOff);
  }
  return { bend: deepest / s.mech.h, rest: Math.abs(rig.springOff) };
}
for (const [massClass, bend] of [['light', 0.17], ['medium', 0.20], ['heavy', 0.24]]) {
  const r = hipBend(massClass, 300);
  check(`a ${massClass} mech sinks ${bend} H on a hard landing`, Math.abs(r.bend - bend) < bend * 0.1);
  check(`a ${massClass} mech stands back up`, r.rest < 0.5);
}
{
  const soft = hipBend('medium', 30).bend, hard = hipBend('medium', 300).bend;
  check('a soft landing bends the legs far less', soft > 0 && soft < hard * 0.3);
}

// --- Heavy landings ---
function drop(mass, height, press = {}) {
  const s = sandbox();
  applyMass(s.mech, mass);
  s.mech.y -= height; s.mech.grounded = false;
  Object.assign(s.input, press);
  while (!s.mech.grounded) step(s);
  return s;
}
{
  const s = sandbox();
  s.input.jumpPressed = true;
  const events = run(s, 60);
  check('a plain jump is a light landing', count(events, 'LAND') === 1 && count(events, 'HEAVY_LAND') === 0);
  check('a plain jump does not lock the legs', s.mech.moveLock <= 0);
}
{
  const s = sandbox([block(10, 12, 4)]);
  s.mech.y -= 4 * CELL;
  const hp = s.grid.hp.slice();
  s.input.jumpPressed = true;
  run(s, 60);
  check('a plain jump does not damage the roof', s.grid.hp.every((v, i) => v === hp[i]));
  s.mech.y -= 400; s.mech.grounded = false;
  check('a hard landing damages the roof', count(run(s, 60), 'HEAVY_LAND') === 1 && s.grid.hp.some((v, i) => v < hp[i]));
}
{
  const locks = [40, 59, 80].map(mass => drop(mass, 400).mech.moveLock);
  check('heavier builds need longer to absorb a landing', locks[0] < locks[1] && locks[1] < locks[2] && locks[0] > 0.2);
  check('a harder landing locks for longer', drop(59, 480).mech.moveLock > drop(59, 250).mech.moveLock);
}
{
  const s = drop(59, 400, { right: true });
  const lock = s.mech.moveLock;
  run(s, 12);
  const stopped = s.mech.vx === 0;
  run(s, Math.ceil(lock * 60));
  check('the legs give no drive until the landing is absorbed', stopped && s.mech.vx > 100);
}
{
  const s = drop(59, 400), half = Math.round(s.mech.moveLock * 30);
  s.input.dashPressed = true;
  const early = count(run(s, half - 10), 'DASH');
  run(s, 10);
  s.input.dashPressed = true;
  check('the first half of a heavy landing blocks the dash, the second half does not',
    early === 0 && count(run(s, 3), 'DASH') === 1);
}
