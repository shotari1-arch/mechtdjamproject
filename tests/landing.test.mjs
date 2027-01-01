// tests/landing.test.mjs - what a landing costs: absorption time, and the roof under the feet.
import { CELL } from '../src/sim/buildings.js';
import { block, check, count, placeMech, run, sandbox } from './helpers.mjs';

function drop(preset, height, press = {}) {
  const s = sandbox([], preset);
  placeMech(s, 340, height);
  let land = null;
  while (!land) land = run(s, 1).find(ev => ev.type === 'LAND');
  Object.assign(s.input, press);
  return { s, land, hold: s.mech.body.drive.landing.dur };
}
{
  const hold = ['light', 'medium', 'heavy'].map(p => drop(p, 320).hold);
  check('heavier builds need longer to absorb a landing', hold[0] < hold[1] && hold[1] < hold[2]);
  check('a harder landing takes longer', drop('medium', 320).hold > drop('medium', 120).hold);
  check('a hop is a soft landing', drop('medium', 15).land.force === 0);
}
{
  const { s, hold } = drop('medium', 320, { right: true });
  run(s, 12);
  const stopped = Math.abs(s.mech.vx) < 15;
  run(s, Math.ceil(hold * 60) + 30);
  check('the legs give no drive until the landing is absorbed', stopped && s.mech.vx > 60);
}
{
  const { s, hold } = drop('medium', 320, { dashPressed: true });
  const early = count(run(s, Math.floor(hold * 30) - 10), 'DASH');
  run(s, 12);
  s.input.dashPressed = true;
  check('the first half of a hard landing blocks the dash, the second half does not', early === 0 && count(run(s, 3), 'DASH') === 1);
}
{
  const s = sandbox([block(8, 12, 4)]);
  placeMech(s, 400);
  check('the mech stands on a roof', s.mech.y === s.grid.groundY - 4 * CELL);
  const hp = s.grid.hp.slice();
  s.input.up = true; run(s, 1); s.input.up = false; run(s, 70);
  check('a short hop does not damage the roof', s.mech.grounded && s.grid.hp.every((v, i) => v === hp[i]));
  placeMech(s, 400, 330);
  run(s, 80);
  check('a hard landing damages the roof', s.grid.hp.some((v, i) => v < hp[i]));
}
