// tests/flight.test.mjs - jump, ascent, hover and momentum in the air, through the game's input.
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { check, count, placeMech, run, sandbox } from './helpers.mjs';

function airborne(height = 400, press = {}, preset = 'medium') {
  const s = sandbox([], preset);
  placeMech(s, 340, height);
  Object.assign(s.input, press);
  return s;
}
{
  const s = sandbox();
  s.input.up = true;
  const events = run(s, 60);
  check('holding W jumps and climbs', count(events, 'TAKEOFF') === 1 && !s.mech.grounded && s.grid.groundY - s.mech.y > 60);
  check('climbing drains the tank', s.mech.energy < 90);
  s.input.up = false;
  check('letting go comes back down', count(run(s, 120), 'LAND') === 1 && s.mech.grounded);
}
for (const [name, vy] of [['a climb', 300], ['a fall', -350]]) {
  const s = airborne(300);
  s.mech.body.vy = vy;
  s.input.hoverPressed = true;
  run(s, 70);
  const y = s.mech.y;
  let drift = 0;
  run(s, 30, () => { drift = Math.max(drift, Math.abs(s.mech.y - y)); });
  check(`hover entered from ${name} holds its altitude`, drift < 3 && !s.mech.grounded && s.mech.hovering);
}
for (const [name, press] of [['a second press', { hoverPressed: true }], ['W', { up: true }], ['S', { down: true }]]) {
  const s = airborne(300, { hoverPressed: true });
  run(s, 30);
  Object.assign(s.input, press);
  run(s, 2);
  check(`${name} ends the hover`, !s.mech.hovering);
}
{
  const s = airborne(400, { hoverPressed: true });
  const events = run(s, 420);
  check('hovering on an empty tank overheats and falls', count(events, 'OVERHEAT') === 1 && count(events, 'LAND') === 1);
}
{
  const s = airborne(300, { hoverPressed: true });
  run(s, 30);
  damageMechSlot(s, 'booster', 9999);
  run(s, 90);
  check('a broken booster ends the flight', s.mech.grounded);
}
{
  const s = sandbox();
  s.input.hoverPressed = true;
  run(s, 30);
  check('hover does nothing on the ground', s.mech.grounded && !s.mech.hovering && s.mech.energy === 100);
}
{
  const walk = sandbox(), fly = airborne(400, { right: true, up: true });
  walk.input.right = true;
  run(walk, 90); run(fly, 90);
  check('the jets carry the mech faster than its legs', fly.mech.vx > walk.mech.vx * 1.4);
  fly.input.right = fly.input.up = false;
  const v = fly.mech.vx;
  run(fly, 8);
  check('without input the mech glides', fly.mech.vx < v && fly.mech.vx > v * 0.4);
}
{ // Haul thrusters lift twice the mass of a light build: they pay less energy for it.
  const climb = preset => { const s = airborne(300, { up: true }, preset); run(s, 60); return (s.grid.groundY - s.mech.y - 300) / (100 - s.mech.energy); };
  check('a heavy build climbs as far on its energy as a medium one', climb('heavy') > climb('medium') * 0.95);
}
