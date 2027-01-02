// tests/dash.test.mjs - dash direction, its energy gamble and the walls the style 'boost' breaks. Slow time: slow-time.test.mjs.
import { ENERGY } from '../src/data/kits.js';
import { CELL, isSolid } from '../src/sim/buildings.js';
import { block, check, count, placeMech, run, sandbox } from './helpers.mjs';

function direction(keys, aimX = 300) {
  const s = sandbox();
  Object.assign(s.input, { mouseWorldX: s.mech.x + aimX });
  run(s, 2);
  Object.assign(s.input, { dashPressed: true }, keys);
  return run(s, 1).find(ev => ev.type === 'DASH').dir;
}
check('a dash follows the movement keys, not the mouse', direction({ left: true }) === -1);
check('without movement keys a dash follows the facing', direction({}) === 1 && direction({}, -300) === -1);
check('opposite keys cancel out and fall back to the facing', direction({ left: true, right: true }) === 1);

function dashWith(energy) {
  const s = sandbox();
  s.mech.body.drive.energy = energy; s.mech.body.drive.regenDelay = 9;
  s.input.dashPressed = true;
  return { s, events: run(s, 1) };
}
{
  const { s, events } = dashWith(ENERGY.dashMin + 0.1);
  check('a nearly empty tank still dashes', count(events, 'DASH') === 1);
  check('and overheats the booster for it', s.mech.energy === 0 && s.mech.overheated && count(events, 'OVERHEAT') === 1);
}
check('below the minimum there is no dash', count(dashWith(ENERGY.dashMin - 0.1).events, 'DASH') === 0);
check('a dash costs 24 energy', dashWith(100).s.mech.energy === 76);
{
  const s = sandbox([block(18, 1, 8)]);
  placeMech(s, 400);
  s.input.right = true;
  run(s, 60);
  check('a walking mech is stopped by a wall', isSolid(s.grid, 18, 2) && s.mech.x < 18 * CELL);
  placeMech(s, 400);
  s.dashStyle = 'boost'; s.input.dashPressed = true;
  const events = run(s, 40);
  check('a boosted mech breaks through it', count(events, 'RAM') > 0 && s.mech.x > 19 * CELL);
}
