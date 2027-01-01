// tests/loss-of-function.test.mjs - every broken slot takes its function away (DESIGN.md section 5).
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { spawnElite } from '../src/sim/elites.js';
import { updateCombat } from '../src/sim/combat.js';
import { DT, check, count, placeMech, run, sandbox } from './helpers.mjs';

function broken(slotKey) {
  const s = sandbox();
  run(s, 40); // the arm comes up
  damageMechSlot(s, slotKey, 9999);
  s.events.length = 0;
  return s;
}
for (const [slot, lost, kept] of [['rightArm', 'shell', 'rocket'], ['leftArm', 'rocket', 'shell']]) {
  const s = broken(slot);
  s.input.fireL = s.input.fireR = true;
  const shots = run(s, 60).filter(ev => ev.type === 'SHOT');
  check(`a broken ${slot} cannot fire, the other one can`, shots.some(ev => ev.kind === kept) && shots.every(ev => ev.kind !== lost));
}
{
  const s = sandbox();
  s.input.fireR = true;
  run(s, 20);
  damageMechSlot(s, 'leftArm', 9999);
  check('a salvo stops when the launcher breaks', count(run(s, 60), 'SHOT') === 0);
}
{
  const healthy = sandbox(), limping = broken('legs');
  for (const s of [healthy, limping]) { s.input.right = true; run(s, 120); }
  check('broken legs walk at 35% speed', Math.abs(limping.mech.vx / healthy.mech.vx - 0.35) < 0.01);
  limping.input.up = true;
  check('broken legs cannot jump', count(run(limping, 40), 'TAKEOFF') === 0 && limping.mech.grounded);
}
{
  const s = broken('booster');
  s.input.dashPressed = true;
  check('a broken booster cannot dash', count(run(s, 5), 'DASH') === 0 && s.mech.energy === 100);
  placeMech(s, 340, 300);
  s.input.up = true;
  run(s, 30);
  check('a broken booster cannot fly', s.mech.vy > 0 && s.mech.energy === 100);
}
{
  const s = broken('torso');
  check('a broken torso is a defeat and a wreck', s.defeat === true && s.mech.body.base === 'wreck');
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
  damageMechSlot(s, 'torso', 9999);
  s.events.length = 0;
  updateCombat(s, DT);
  check('defeat in mid-dash does not trigger a clash', count(s.events, 'CLASH') === 0 && s.hitStop === 0);
}
{
  const s = sandbox();
  placeMech(s, 340, 300);
  damageMechSlot(s, 'torso', 9999);
  run(s, 150);
  check('a mech defeated in the air falls to the ground', s.mech.body.pose.pelvis.y > -60);
}
