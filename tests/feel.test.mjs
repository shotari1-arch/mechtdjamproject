// tests/feel.test.mjs - the mech answers the keys at once. Every machine keeps its weight, but none of them wades.
import { FRAMES } from '../src/data/kits.js';
import { UNIT } from '../src/data/kits.js';
import { DT, check, run, sandbox } from './helpers.mjs';

// Seconds until `done`, at most 3.
const until = (s, done) => { for (let i = 1; i <= 180; i++) { run(s, 1); if (done()) return i * DT; } return Infinity; };
const top = {};
for (const id in FRAMES) {
  const s = sandbox([], id, { core: id }), { body } = s.mech, { input } = s, v = () => body.moveV * UNIT, m = body.kit.massRatio;
  run(s, 40); input.right = true; run(s, 150); const speed = top[id] = v();
  input.right = false;
  check(`${id}: stops soon`, until(s, () => Math.abs(v()) < 8) < 0.2 + 0.14 * m); run(s, 40);
  input.right = true; check(`${id}: starts at once`, until(s, () => v() > speed * 0.9) < 0.17 + 0.14 * m); run(s, 60);
  Object.assign(input, { right: false, left: true, mouseWorldX: -1e5 });
  const t = until(s, () => body.turn < -0.75);
  check(`${id}: turns on its heel`, t < 0.13 + 0.1 * m);
  check(`${id}: and is on its way back`, t + until(s, () => v() < -speed * 0.9) < 0.24 + 0.2 * m);
  input.left = false; run(s, 60); input.up = true;
  check(`${id}: leaves the ground at once`, until(s, () => body.phaseName === 'air') < 0.05 + 0.08 * m);
  input.up = false;
}
check('the heavy machines march, the light ones run', Math.min(top.gunslinger, top.turbine, top.incendiary) > 88 && Math.min(top.duelist, top.carrier, top.jump) > 175);
check('and nobody is as fast as another class', Math.max(top.gunslinger, top.turbine, top.incendiary) < 0.7 * top.grasshopper);
