// tests/sim-smoke.mjs - headless Node smoke suite for the simulation.
// Run: node tests/sim-smoke.mjs
// Covers: state factory, the support grid (the heart of the collapse system), the debris
// damage formula, a headless sandbox run and the clash -> launch -> building impact chain. The imported *.test.mjs suites cover one behavior area each.
import { createState, PHASES } from '../src/state.js';
import {
  createGrid, buildStreet, recomputeSupport, debrisDamage, isSolid, damageCell,
} from '../src/sim/buildings.js';
import { spawnMech, updateMech } from '../src/sim/mech.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnInitial, updateEnemies } from '../src/sim/enemies.js';
import { updateCombat } from '../src/sim/combat.js';
import { triggerClash } from '../src/sim/clash.js';
import { initProjectiles } from '../src/sim/projectiles.js';
import { updateBuildings } from '../src/sim/buildings.js';
import { DT, check, counter } from './helpers.mjs';

// --- State factory (original skeleton check) ---
{
  const s = createState();
  check('state starts in TITLE phase', s.phase === PHASES.TITLE);
}

// --- Support grid ---
function bareState(layout) {
  const s = createState();
  s.grid = createGrid(600, 620, layout);
  return s;
}
const B = (col, w, h, row = 0) => ({ col, row, w, h, hp: 60, explosiveCells: [] });

{ // A vertical column stands.
  const s = bareState([B(5, 1, 5)]);
  recomputeSupport(s);
  let allSolid = true;
  for (let r = 0; r < 5; r++) if (!isSolid(s.grid, 5, r)) allSolid = false;
  check('vertical column stands', allSolid && s.debris.length === 0);
}
{ // An overhang of 2 cells stands (cantilever costs 1 and 2, limit is 2).
  const s = bareState([B(5, 1, 4), B(6, 2, 1, 3)]);
  recomputeSupport(s);
  check('overhang of 2 stands', isSolid(s.grid, 6, 3) && isSolid(s.grid, 7, 3) && s.debris.length === 0);
}
{ // An overhang of 3 falls: the third cell (cost 3) drops, the first two stay.
  const s = bareState([B(5, 1, 4), B(6, 3, 1, 3)]);
  recomputeSupport(s);
  check('overhang of 3 falls at the tip',
    isSolid(s.grid, 6, 3) && isSolid(s.grid, 7, 3) && !isSolid(s.grid, 8, 3) && s.debris.length === 1);
  check('falling debris remembers its height', s.debris[0].height === 3);
}
{ // Debris damage formula: 35 + height * 6.
  check('debrisDamage(0) = 35', debrisDamage(0) === 35);
  check('debrisDamage(10) = 95', debrisDamage(10) === 95);
}
{ // Shooting out a column's base drops everything above it.
  const s = bareState([B(5, 1, 5)]);
  damageCell(s, 5, 0, 999);
  check('destroyed base cell is gone', !isSolid(s.grid, 5, 0));
  check('unsupported column becomes debris', s.debris.length === 4 && !isSolid(s.grid, 5, 4));
  check('collapse event emitted', s.events.some(ev => ev.type === 'COLLAPSE'));
}

// --- Headless sandbox run: mech moves, fires, enemies update, nothing throws. ---
{
  const s = createState();
  buildStreet(s);
  spawnMech(s, { leftArm: 'arm-cannon' });
  initProjectiles(s);
  spawnInitial(s);
  s.phase = PHASES.COMBAT;
  const startX = s.mech.x;
  let shots = 0;
  for (let i = 0; i < 240; i++) {
    s.input.left = i < 60;
    s.input.fireL = i >= 70;
    s.input.mouseWorldX = 2000;
    s.input.mouseWorldY = 480;
    updateMech(s, DT);
    updateEnemies(s, DT);
    updateCombat(s, DT);
    updateBuildings(s, DT);
    for (const ev of s.events) if (ev.type === 'SHOT') shots++;
    s.events.length = 0;
    if (s.hitStop > 0) s.hitStop = 0; // main loop owns hit-stop timing; skip it here
  }
  check('mech walked left toward the hangar', s.mech.x < startX - 60);
  check('the cannon fired during the run', shots >= 2);
  check('mech still alive after 4 s of sandbox', !s.defeat && s.mech.slots.chest.hp > 0);
}

// --- Clash chain: telegraph -> clash -> launch -> building impact destroys cells. ---
{
  const s = createState();
  buildStreet(s);
  spawnMech(s, { leftArm: 'arm-cannon' });
  initProjectiles(s);
  s.phase = PHASES.COMBAT;
  spawnElite(s, 900);
  const elite = s.enemies[0];
  elite.state = 'telegraph';
  triggerClash(s, elite, 1, 720);
  check('clash sets hit-stop 0.30', Math.abs(s.hitStop - 0.30) < 1e-9);
  check('clash emits one CLASH event', s.events.filter(ev => ev.type === 'CLASH').length === 1);
  check('clash removes exactly one elite part', elite.parts.filter(p => p.broken).length === 1);
  check('clash launches the elite', elite.state === 'launched' && elite.launchedTimer > 0 && elite.vx > 0);
  const cellsBefore = countCells(s);
  for (let i = 0; i < 300 && elite.state === 'launched'; i++) {
    updateEnemies(s, DT);
    updateBuildings(s, DT);
    s.events.length = 0;
  }
  check('launched elite leaves the launched state', elite.state !== 'launched');
  check('building impact destroyed cells', countCells(s) < cellsBefore);
}

function countCells(s) {
  let n = 0;
  for (let i = 0; i < s.grid.mat.length; i++) if (s.grid.mat[i] > 0) n++;
  return n;
}

await import('./buildings.test.mjs');
await import('./parts.test.mjs');
await import('./cores.test.mjs');
await import('./paints.test.mjs');
await import('./loss-of-function.test.mjs');
await import('./clash.test.mjs');
await import('./surface.test.mjs');
await import('./landing.test.mjs');
await import('./camera.test.mjs');
await import('./loop.test.mjs');
await import('./mass.test.mjs');
await import('./flight.test.mjs');
await import('./dash.test.mjs');
await import('./weapons.test.mjs');
await import('./arsenal.test.mjs');
await import('./world.test.mjs');
await import('./effects.test.mjs');
await import('./director.test.mjs');
await import('./body.test.mjs');
await import('./gait.test.mjs');
await import('./legs.test.mjs');
await import('./stabilizers.test.mjs');
await import('./feel.test.mjs');
await import('./elite-figures.test.mjs');
await import('./combo.test.mjs');
await import('./strike.test.mjs');
await import('./training.test.mjs');
await import('./life.test.mjs');
await import('./balance.test.mjs');
await import('./weapon-figures.test.mjs');
await import('./projectiles.test.mjs');
await import('./gunner.test.mjs');
await import('./fodder.test.mjs');
await import('./fodder-damage.test.mjs');
await import('./shields.test.mjs');
await import('./mech-shields.test.mjs');
await import('./damage.test.mjs');
await import('./legs.test.mjs');
await import('./stabilizers.test.mjs');
await import('./feel.test.mjs');
await import('./elite-figures.test.mjs');
await import('./stances.test.mjs');
await import('./economy.test.mjs');
await import('./towers.test.mjs');
await import('./tower-figures.test.mjs');
await import('./kill-cam.test.mjs');
await import('./foresight.test.mjs');
await import('./hulks.test.mjs');
await import('./data-contract.test.mjs');

console.log(`smoke ok (${counter.passed} checks)`);
