// tests/dash.test.mjs - dash direction and the gamble of dashing on a nearly empty tank.
import { PARTS } from '../src/data/parts.js';
import { check, count, run, sandbox } from './helpers.mjs';

const booster = PARTS.find(p => p.id === 'ion-booster').stats;

// Dash direction for the given keys; the mouse aims up and to the right.
function direction(keys, inAir = false) {
  const s = sandbox();
  if (inAir) { s.mech.y -= 800; s.mech.grounded = false; }
  Object.assign(s.input, { mouseWorldX: s.mech.x + 300, mouseWorldY: s.mech.y - 74 - 300, dashPressed: true }, keys);
  run(s, 1);
  return [s.mech.dashDirX, s.mech.dashDirY];
}
const is = ([x, y], ex, ey) => Math.abs(x - ex) < 0.01 && Math.abs(y - ey) < 0.01;
const D = Math.SQRT1_2;
check('a dash follows the movement keys, not the mouse', is(direction({ left: true }), -1, 0));
check('without movement keys a dash follows the aim', is(direction({}), D, -D));
check('two keys dash diagonally', is(direction({ left: true, up: true }, true), -D, -D));
check('opposite keys cancel out and fall back to the aim', is(direction({ left: true, right: true }), D, -D));
check('S dashes down in the air', is(direction({ down: true }, true), 0, 1));
check('on the ground S does not waste a sideways dash', is(direction({ right: true, down: true }), 1, 0));
check('on the ground S alone falls back to the aim', is(direction({ down: true }), D, -D));

function dashWith(energy) {
  const s = sandbox();
  s.mech.energy = energy;
  s.mech.y -= 400; s.mech.grounded = false; // no ground recharge
  s.input.dashPressed = true;
  return { s, events: run(s, 1) };
}
{
  const { s, events } = dashWith(booster.dashMinEnergy + 0.1);
  check('a nearly empty tank still dashes', count(events, 'DASH') === 1);
  check('and overheats the booster for it', s.mech.energy === 0 && count(events, 'OVERHEAT') === 1);
}
check('below the minimum there is no dash', count(dashWith(booster.dashMinEnergy - 0.1).events, 'DASH') === 0);
{
  const { s } = dashWith(100);
  check('a dash costs 24 energy', s.mech.energy === 76);
}
