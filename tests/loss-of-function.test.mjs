// tests/loss-of-function.test.mjs - every broken slot takes its function away (DESIGN.md section 5).
import { damageMechSlot, updateMech } from '../src/sim/mech.js';
import { spawnElite } from '../src/sim/enemies.js';
import { updateCombat } from '../src/sim/combat.js';
import { DT, check, count, run, sandbox } from './helpers.mjs';

function broken(slotKey) {
  const s = sandbox();
  damageMechSlot(s, slotKey, 9999);
  s.events.length = 0;
  return s;
}

// --- Arms ---
{
  const s = broken('rightArm');
  s.input.fireL = s.input.fireR = true;
  const shots = run(s, 60).filter(ev => ev.type === 'SHOT');
  check('a broken right arm cannot fire', shots.every(ev => ev.archetype !== 'rifle'));
  check('the intact left arm still fires', shots.some(ev => ev.archetype === 'maul'));
}
{
  const s = broken('leftArm');
  s.input.fireR = true;
  check('a broken left arm cannot fire', count(run(s, 60), 'SHOT') === 0);
}

// --- Legs ---
{
  const healthy = sandbox(), limping = broken('legs');
  for (const s of [healthy, limping]) { s.input.right = true; run(s, 40); }
  check('broken legs walk at 35% speed', Math.abs(limping.mech.vx / healthy.mech.vx - 0.35) < 0.001);
  limping.input.jumpPressed = true;
  updateMech(limping, DT);
  check('broken legs cannot jump', limping.mech.grounded && limping.mech.vy === 0);
}

// --- Booster ---
{
  const s = broken('booster');
  s.input.dashPressed = true;
  check('a broken booster cannot dash', count(run(s, 5), 'DASH') === 0 && s.mech.energy === 100);
  s.mech.y -= 300; s.mech.grounded = false;
  s.input.up = true;
  let boosted = false;
  run(s, 10, () => { boosted = boosted || s.mech.boosting; });
  check('a broken booster cannot hover', !boosted && s.mech.vy > 0);
}

// --- Torso ---
{
  const s = broken('torso');
  check('a broken torso is a defeat', s.defeat === true);
  const x = s.mech.x;
  s.input.right = s.input.up = s.input.fireL = s.input.fireR = true;
  const events = run(s, 60, () => { s.input.jumpPressed = s.input.dashPressed = true; });
  check('a defeated mech ignores movement input', s.mech.x === x && s.mech.grounded);
  check('a defeated mech neither dashes nor fires', count(events, 'DASH') === 0 && count(events, 'SHOT') === 0);
}
{
  const s = sandbox();
  s.input.dashPressed = true;
  updateMech(s, DT);
  spawnElite(s, s.mech.x + 80);
  s.enemies[0].state = 'telegraph';
  damageMechSlot(s, 'torso', 9999);
  s.events.length = 0;
  updateCombat(s, DT);
  check('defeat in mid-dash does not trigger a clash', count(s.events, 'CLASH') === 0 && s.hitStop === 0);
}
{
  const s = sandbox();
  s.mech.y -= 400; s.mech.grounded = false;
  damageMechSlot(s, 'torso', 9999);
  run(s, 90);
  check('a mech defeated in the air falls to the ground', s.mech.grounded);
}
