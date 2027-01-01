// tests/flight.test.mjs - jump, ascent, hover and air momentum.
import { PARTS } from '../src/data/parts.js';
import { damageMechSlot } from '../src/sim/mech.js';
import { check, count, run, sandbox } from './helpers.mjs';

const booster = PARTS.find(p => p.id === 'ion-booster').stats;
function airborne(height = 400, press = {}) {
  const s = sandbox();
  s.mech.y -= height; s.mech.grounded = false;
  Object.assign(s.input, press);
  return s;
}

// --- Jump and ascent ---
{
  const tap = sandbox(), hold = sandbox();
  tap.input.jumpPressed = hold.input.jumpPressed = true;
  hold.input.up = true;
  let worse = 0;
  for (let i = 0; i < 40; i++) {
    run(tap, 1); run(hold, 1);
    if (hold.mech.y > tap.mech.y + 0.01) worse++;
  }
  check('holding W never makes a jump lower', worse === 0 && hold.mech.y < tap.mech.y - 30);
}
{
  const s = airborne(600, { up: true });
  run(s, 60);
  check('ascending drains the tank', Math.abs(100 - s.mech.energy - booster.ascendDrain) < 1);
}

// --- Hover ---
for (const [name, vy] of [['a climb', -240], ['a fall', 400]]) {
  const s = airborne(700);
  s.mech.vy = vy;
  s.input.hoverPressed = true;
  run(s, 45);
  const y = s.mech.y, energy = s.mech.energy;
  let drift = 0;
  run(s, 60, () => { drift = Math.max(drift, Math.abs(s.mech.y - y)); });
  check(`hover entered from ${name} holds its altitude`, drift < 3 && !s.mech.grounded);
  check(`hover entered from ${name} drains less than an ascent`,
    Math.abs(energy - s.mech.energy - booster.hoverDrain) < 1 && booster.hoverDrain < booster.ascendDrain);
}
{
  const s = airborne(500);
  s.input.hoverPressed = true;
  run(s, 30);
  s.input.hoverPressed = true;
  run(s, 60);
  check('a second press ends the hover', s.mech.vy > 300 || s.mech.grounded);
}
{
  const s = airborne(500);
  s.input.hoverPressed = true;
  run(s, 30);
  s.input.down = true;
  run(s, 20);
  check('S drops out of a hover', s.mech.vy > 300);
}
{
  const s = airborne(1500);
  s.input.hoverPressed = true;
  const events = run(s, 420);
  check('hovering on an empty tank overheats and falls', count(events, 'OVERHEAT') === 1 && s.mech.overheated);
}
{
  const s = airborne(500);
  s.input.hoverPressed = true;
  run(s, 30);
  damageMechSlot(s, 'booster', 9999);
  run(s, 20);
  check('a broken booster ends the hover', s.mech.vy > 300);
}
{
  const s = sandbox();
  s.input.hoverPressed = true;
  run(s, 30);
  check('hover does nothing on the ground', s.mech.grounded && s.mech.energy === 100);
}

// --- Air momentum ---
{
  const s = airborne(1900, { fireR: true });
  run(s, 1);
  s.input.fireR = false;
  const x = s.mech.x;
  run(s, 30);
  check('recoil pushes a flying mech back', x - s.mech.x > 50);
}
{
  const s = airborne(1900, { right: true });
  run(s, 40);
  check('the jets carry the mech faster than its legs', s.mech.vx > s.mech.walkSpeed * 1.4);
  s.input.right = false;
  const v = s.mech.vx;
  run(s, 20);
  check('without input the mech glides', s.mech.vx > v * 0.7 && s.mech.vx < v);
}
{
  const s = airborne(1900);
  s.input.dashPressed = true;
  run(s, 60);
  check('an air dash does not glide on at dash speed', s.mech.vx < s.mech.walkSpeed * 1.6);
}
