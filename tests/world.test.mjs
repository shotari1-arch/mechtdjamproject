// tests/world.test.mjs - explosions, falling debris and enemy behavior.
import { ENEMIES } from '../src/data/enemies.js';
import { SANDBOX } from '../src/data/waves.js';
import { createState } from '../src/state.js';
import { PRESETS } from '../src/data/kits.js';
import { spawnMech } from '../src/sim/mech.js';
import { initProjectiles } from '../src/sim/projectiles.js';
import { CELL, MAT_EXPLOSIVE, buildStreet, damageCell, debrisDamage, isSolid } from '../src/sim/buildings.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnFodder, spawnInitial } from '../src/sim/enemies.js';
import { block, check, count, placeMech, run, sandbox, solidCells, step } from './helpers.mjs';

const totalHp = s => Object.values(s.mech.slots).reduce((sum, slot) => sum + slot.hp + slot.shield, 0);

// --- Explosions ---
{
  const s = sandbox([block(40, 8, 1, 0, [[0, 0], [1, 0], [2, 0]])]);
  damageCell(s, 40, 0, 999);
  const booms = run(s, 60).filter(ev => ev.type === 'EXPLOSION').map(ev => (ev.step + 1) / 60);
  check('explosive cells chain', booms.length === 3);
  check('each link of the chain waits 0.08 s',
    booms.every((t, i) => Math.abs(t - (i ? booms[i - 1] : 0) - 0.08) < 1 / 60));
  check('a blast breaks the cells around it', !isSolid(s.grid, 43, 0) && isSolid(s.grid, 44, 0));
}
{
  const s = sandbox([block(40, 1, 1, 0, [[0, 0]])]);
  spawnFodder(s, 40 * CELL + 20);
  spawnFodder(s, 40 * CELL + 400);
  damageCell(s, 40, 0, 999);
  run(s, 8);
  check('a blast kills nearby fodder only', s.kills === 1 && s.enemies.length === 1);
}

{
  const s = sandbox();
  s.debris.push({ x: 40 * CELL, y: SANDBOX.groundY - CELL - 30, vy: 0, mat: MAT_EXPLOSIVE, height: 2, hits: new Set() });
  let landed = -1;
  const events = run(s, 40, i => { if (landed < 0 && s.pendingBooms.length) landed = i; });
  const boom = events.find(ev => ev.type === 'EXPLOSION');
  check('fallen explosives wait 0.08 s on the ground before they go off',
    landed >= 0 && Math.abs((boom.step - landed) / 60 - 0.08) < 1 / 60);
}

// --- Falling debris ---
{
  const s = sandbox();
  spawnElite(s, 40.5 * CELL);
  const e = s.enemies[0];
  s.defeat = true; // the elite stands still without a target
  s.debris.push({ x: 40 * CELL, y: SANDBOX.groundY - 6 * CELL, vy: 0, mat: 1, height: 5, hits: new Set() });
  const events = run(s, 60);
  const hit = events.filter(v => v.type === 'PART_HIT');
  check('one debris piece hits an enemy once for 35 + height * 6', debrisDamage(5) === 65 && count(events, 'DEBRIS_HIT') === 1 && hit.length === 1 && hit[0].part === 'head' && e.parts.every(p => p.id === 'head' || p.shield === p.maxShield));
}

// --- Fodder ---
{
  const s = sandbox([block(40, 1, 3)]);
  spawnFodder(s, 41 * CELL + 40);
  const events = run(s, 600);
  check('fodder gnaws through a wall and brings it down',
    count(events, 'GNAW') > 3 && !isSolid(s.grid, 40, 0));
}
{
  const s = sandbox();
  placeMech(s, 1500);
  spawnFodder(s, 320);
  const events = run(s, 180);
  check('fodder that reaches the hangar is not a kill', count(events, 'REACH_BASE') === 1 && s.kills === 0);
}
{
  const s = sandbox();
  spawnFodder(s, s.mech.x + 20);
  const before = totalHp(s);
  const events = run(s, 240);
  check('fodder never harms the mech, not even standing in it', totalHp(s) === before && count(events, 'MECH_HIT') === 0);
}

// --- Elite ---
{
  const s = sandbox();
  spawnElite(s, s.mech.x + 400);
  const before = totalHp(s);
  const events = run(s, 240);
  check('an elite hunts the mech down and telegraphs first',
    events.find(ev => ev.type === 'TELEGRAPH').step < events.find(ev => ev.type === 'MECH_HIT').step);
  check('an elite hit deals its melee damage',
    events.filter(ev => ev.type === 'MECH_HIT').every(ev => ENEMIES.mauler.melee.some(m => m.damage === ev.amount)) && totalHp(s) < before);
}
{
  const s = sandbox([block(25, 2, 3)]);
  placeMech(s, 500);
  spawnElite(s, 900);
  check('an elite climbs a low building to reach the mech', count(run(s, 300), 'TELEGRAPH') > 0);
}

// --- The street as cover ---
{ // Nobody fights: fodder may open the first buildings, but the cover outlasts the first two minutes.
  const s = createState();
  buildStreet(s); spawnMech(s, PRESETS.medium); initProjectiles(s); spawnInitial(s);
  s.director.eliteTimer = 1e9;
  const before = solidCells(s);
  for (let i = 0; i < 120 * 60; i++) { step(s); for (const k in s.mech.slots) s.mech.slots[k].shield = 999; }
  check('an undefended street keeps a third of its cells for two minutes', solidCells(s) > before / 3 && solidCells(s) < before);
}
