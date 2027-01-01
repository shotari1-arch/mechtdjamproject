// tests/clash.test.mjs - the clash window, its triggers and the launch impact (DESIGN.md section 9).
import { ENEMIES } from '../src/data/enemies.js';
import { SANDBOX } from '../src/data/waves.js';
import { CELL, isSolid } from '../src/sim/buildings.js';
import { triggerClash } from '../src/sim/clash.js';
import { spawnElite, spawnFodder } from '../src/sim/enemies.js';
import { block, check, count, placeMech, run, sandbox, solidCells, step } from './helpers.mjs';

// An elite next to the mech, forced into the given state.
function duel(eliteState, stateT = 0) {
  const s = sandbox();
  run(s, 40);
  spawnElite(s, s.mech.x + 100);
  Object.assign(s.enemies[0], { state: eliteState, stateT, cooldown: 99 });
  return s;
}

// --- Window and triggers ---
{
  const s = duel('telegraph');
  const events = run(s, 40);
  const attack = events.find(ev => ev.type === 'ELITE_ATTACK');
  check('the telegraph lasts 0.45 s', Math.abs((attack.step + 1) / 60 - 0.45) < 0.02);
  check('an unanswered telegraph ends in a hit', count(events, 'MECH_HIT') === 1);
}
for (const [name, state, stateT, clashes] of [
  ['during the telegraph', 'telegraph', 0, 1],
  ['in the early attack window', 'attack', 0.05, 1],
  ['late in the attack', 'attack', 0.2, 0],
  ['while the elite only hunts', 'hunt', 0, 0],
]) {
  const s = duel(state, stateT);
  s.input.dashPressed = true;
  check(`a dash ${name} ${clashes ? 'clashes' : 'does not clash'}`, count(step(s), 'CLASH') === clashes);
}
{
  const s = duel('telegraph');
  s.enemies[0].x += 30;
  Object.assign(s.input, { mouseWorldX: s.enemies[0].x, mouseWorldY: s.enemies[0].y - 40, fireRPressed: true });
  const hold = () => { if (s.enemies[0] && s.enemies[0].state === 'telegraph') s.enemies[0].stateT = 0; };
  check('a canClash weapon clashes', count(run(s, 110, hold), 'CLASH') === 1);
}
{
  const s = duel('telegraph');
  Object.assign(s.input, { mouseWorldX: s.enemies[0].x, mouseWorldY: s.enemies[0].y - 40 });
  run(s, 10, () => { s.enemies[0].stateT = 0; });
  s.input.fireLPressed = true;
  const events = run(s, 15);
  check('a cannon hit does not clash', count(events, 'HIT_ENEMY') > 0 && count(events, 'CLASH') === 0);
}
{
  const s = sandbox();
  spawnFodder(s, s.mech.x + 60);
  s.input.dashPressed = true;
  check('fodder never clashes', count(run(s, 10), 'CLASH') === 0);
}

// --- Launch impact ---
function launch(layout, x, y, dir) {
  const s = sandbox(layout);
  placeMech(s, 64);
  spawnElite(s, x);
  const e = s.enemies[0];
  e.y = y;
  triggerClash(s, e, dir, 720);
  const before = solidCells(s);
  const events = [];
  for (let i = 0; i < 120 && e.state === 'launched'; i++) events.push(...step(s));
  return { s, e, events, destroyed: before - solidCells(s) };
}
const ground = SANDBOX.groundY;
for (const [side, col, dir] of [['right', 40, 1], ['left', 20, -1]]) {
  const r = launch([block(col, 6, 8)], 900, ground, dir);
  check(`a launch into a ${side} wall breaks a 2x2 area`, r.destroyed === 4);
  check(`the ${side} wall impact hurts the elite`,
    r.e.hp === ENEMIES.mauler.hp - ENEMIES.mauler.clashPartDamage - ENEMIES.mauler.launchedImpactDamage);
}
{
  const r = launch([block(37, 6, 1)], 960, ground, 1);
  check('a launch into a one-cell wall breaks it', !isSolid(r.s.grid, 37, 0) && !isSolid(r.s.grid, 38, 0));
}
{
  const r = launch([block(37, 6, 2)], 960, ground, 1);
  check('a launch into a two-cell wall breaks a 2x2 area', r.destroyed === 4);
}
{
  const r = launch([block(20, 30, 4)], 700, ground - 4 * CELL, 1);
  check('a launch that lands on a roof breaks a 2x2 area', r.destroyed === 4);
}
{
  const r = launch([block(20, 30, 1)], 700, ground - CELL, 1);
  check('a one-row roof loses both cells under the impact', r.destroyed === 2);
}
{ // The wall is more than 0.6 s of flight away: the launch is over before contact.
  const r = launch([block(70, 6, 8)], 900, ground, 1);
  check('no impact after the 0.6 s launch window', count(r.events, 'IMPACT') === 0 && r.destroyed === 0);
}
