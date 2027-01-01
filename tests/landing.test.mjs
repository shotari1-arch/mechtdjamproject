// tests/landing.test.mjs - landings: how deep the hips sink, and what a landing costs.
import { createRig, updateLandingSpring } from '../src/render/mechRig.js';
import { DT, check, sandbox, step } from './helpers.mjs';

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
