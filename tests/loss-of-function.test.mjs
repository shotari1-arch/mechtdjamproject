// tests/loss-of-function.test.mjs - every broken slot takes its function away (DESIGN.md section 5).
import { spawnElite } from '../src/sim/elites.js';
import { updateCombat } from '../src/sim/combat.js';
import { DT, breakSlot, check, count, placeMech, run, sandbox } from './helpers.mjs';

function broken(slotKey) {
  const s = sandbox();
  run(s, 40); // the arm comes up
  breakSlot(s, slotKey);
  s.events.length = 0;
  return s;
}
for (const [slot, lost, kept] of [['leftArm', 'shell', 'rocket'], ['rightArm', 'rocket', 'shell']]) {
  const s = broken(slot);
  s.input.fireL = s.input.fireR = true;
  const shots = run(s, 60).filter(ev => ev.type === 'SHOT');
  check(`a broken ${slot} cannot fire, the other one can`, shots.some(ev => ev.kind === kept) && shots.every(ev => ev.kind !== lost));
}
{
  const s = sandbox();
  s.input.fireR = true;
  run(s, 20);
  breakSlot(s, 'rightArm');
  check('a salvo stops when the launcher breaks', count(run(s, 60), 'SHOT') === 0);
}
{
  const healthy = sandbox(), limping = broken('leftLeg'), down = broken('leftLeg'); breakSlot(down, 'rightLeg');
  for (const s of [healthy, limping, down]) { s.input.right = true; run(s, 120); }
  check('on one leg the mech walks half as fast and has half of the energy', Math.abs(limping.mech.vx / healthy.mech.vx - 0.5) < 0.02 && limping.mech.energy === 50);
  check('without legs it stands still', Math.abs(down.mech.vx) < 1 && down.mech.energy === 0);
  for (const s of [limping, down]) { s.input.dashPressed = true; s.events.length = 0; }
  check('one leg still dashes, none does not', count(run(limping, 5), 'DASH') === 1 && count(run(down, 5), 'DASH') === 0);
  down.input.up = true;
  check('nor does it jump or fly', count(run(down, 40), 'TAKEOFF') === 0 && down.mech.grounded);
}
{
  const s = broken('chest');
  check('a broken chest is a defeat and a wreck', s.defeat === true && s.mech.body.base === 'wreck');
  s.input.right = s.input.up = s.input.fireL = s.input.fireR = true;
  const events = run(s, 240, () => { s.input.dashPressed = true; });
  check('a defeated mech neither dashes, flies nor fires', count(events, 'DASH') + count(events, 'SHOT') + count(events, 'TAKEOFF') === 0);
  check('the wreck stays down', s.mech.body.base === 'wreck' && s.mech.body.pose.head.y > -90);
}
{
  const s = sandbox();
  s.input.dashPressed = true;
  run(s, 1);
  spawnElite(s, s.mech.x + 80);
  s.enemies[0].state = 'telegraph';
  breakSlot(s, 'chest');
  s.events.length = 0;
  updateCombat(s, DT);
  check('defeat in mid-dash does not trigger a clash', count(s.events, 'CLASH') === 0 && s.hitStop === 0);
}
{
  const s = sandbox();
  placeMech(s, 340, 300);
  breakSlot(s, 'chest');
  run(s, 150);
  check('a mech defeated in the air falls to the ground', s.mech.body.pose.pelvis.y > -60);
}
