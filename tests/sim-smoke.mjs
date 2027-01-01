// tests/sim-smoke.mjs - headless Node smoke suite for the simulation.
// Run: node tests/sim-smoke.mjs
// Covers: state factory, the support grid (the heart of the collapse system), the debris
// damage formula, a headless sandbox run, the clash -> launch -> building impact chain and
// the mass model. The imported *.test.mjs suites cover one behavior area each.
import { createState, PHASES } from '../src/state.js';
import {
  createGrid, buildStreet, recomputeSupport, debrisDamage, isSolid, damageCell,
} from '../src/sim/buildings.js';
import {
  spawnMech, updateMech, gaitHzForMass, massClassForMass, dashCooldownForMass,
} from '../src/sim/mech.js';
import { spawnInitial, spawnElite, updateEnemies } from '../src/sim/enemies.js';
import { initProjectiles, updateCombat, triggerClash } from '../src/sim/combat.js';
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
  spawnMech(s);
  initProjectiles(s);
  spawnInitial(s);
  s.phase = PHASES.COMBAT;
  const startX = s.mech.x;
  let shots = 0;
  for (let i = 0; i < 240; i++) {
    s.input.left = i < 60;
    s.input.fireL = i >= 70 && i < 190;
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
  check('rifle fired during the run', shots > 8);
  check('mech still alive after 4 s of sandbox', !s.defeat && s.mech.slots.torso.hp > 0);
}

// --- Clash chain: telegraph -> clash -> launch -> building impact destroys cells. ---
{
  const s = createState();
  buildStreet(s);
  spawnMech(s);
  initProjectiles(s);
  s.phase = PHASES.COMBAT;
  spawnElite(s, 900);
  const elite = s.enemies[0];
  elite.state = 'telegraph';
  triggerClash(s, elite, 1, 720);
  check('clash sets hit-stop 0.30', Math.abs(s.hitStop - 0.30) < 1e-9);
  check('clash sets camera zoom timer', s.camera.zoomTimer > 0);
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

// --- Mass model anchors: one mass number steers gait/dash/recoil. ---
{
  check('gait anchors: light 1.05', Math.abs(gaitHzForMass(40) - 1.05) < 1e-9);
  check('gait anchors: medium 0.86', Math.abs(gaitHzForMass(59) - 0.86) < 1e-9);
  check('gait anchors: heavy 0.60', Math.abs(gaitHzForMass(80) - 0.60) < 1e-9);
  check('mass classes split at 50 / 70',
    massClassForMass(40) === 'light' && massClassForMass(59) === 'medium' && massClassForMass(80) === 'heavy');
  check('dash cooldown grows with mass',
    dashCooldownForMass(40) < dashCooldownForMass(59) && dashCooldownForMass(59) < dashCooldownForMass(80));

  const s = createState();
  buildStreet(s);
  spawnMech(s);
  initProjectiles(s);
  s.phase = PHASES.COMBAT;
  check('default loadout mass is 59 (medium)', s.mech.mass === 59 && s.mech.massClass === 'medium');
  check('default gait is the medium anchor', Math.abs(s.mech.gaitHz - 0.86) < 1e-9);

  // Dash: costs 24 energy, cooldown inside the 0.63-0.88 s band.
  s.input.mouseWorldX = s.mech.x + 300;
  s.input.mouseWorldY = s.mech.y - 74;
  s.input.dashPressed = true;
  updateMech(s, DT);
  s.input.dashPressed = false;
  check('dash costs 24 energy', s.mech.energy > 75.5 && s.mech.energy < 77.5); // + grounded regen in the same step
  check('dash cooldown in 0.63-0.88 s band', s.mech.dashCd >= 0.63 && s.mech.dashCd <= 0.88);

  // Maul recoil: fixed momentum 11800 / mass 59 = 200 px/s against the aim.
  s.mech.vx = 0; s.mech.vy = 0;
  s.mech.slots.leftArm.cd = 0;
  s.input.fireR = true;
  updateCombat(s, DT);
  s.input.fireR = false;
  check('maul recoil is momentum / mass (~200 px/s)', s.mech.vx < -180 && s.mech.vx > -220);

  // Overheat: a dash that empties the tank locks the booster until 35 energy.
  const s2 = createState();
  buildStreet(s2);
  spawnMech(s2);
  s2.phase = PHASES.COMBAT;
  s2.input.mouseWorldX = s2.mech.x + 300;
  s2.input.mouseWorldY = s2.mech.y - 74;
  s2.mech.energy = 24;
  s2.input.dashPressed = true;
  updateMech(s2, DT);
  s2.input.dashPressed = false;
  check('emptying the tank overheats the booster', s2.mech.energy < 1 && s2.mech.overheated === true);
  // With energy above the dash cost but below the reset threshold, only the
  // overheat flag can be blocking the dash.
  s2.mech.energy = 30;
  s2.mech.dashCd = 0;
  s2.mech.dashTimer = 0;
  s2.input.dashPressed = true;
  updateMech(s2, DT);
  s2.input.dashPressed = false;
  check('dash is locked while overheated', s2.mech.dashTimer <= 0 && s2.mech.energy > 29 && s2.mech.energy < 31);
  for (let i = 0; i < 90; i++) updateMech(s2, DT); // grounded regen: 46/s
  check('overheat clears after recharge', s2.mech.overheated === false && s2.mech.energy >= 35);
}

function countCells(s) {
  let n = 0;
  for (let i = 0; i < s.grid.mat.length; i++) if (s.grid.mat[i] > 0) n++;
  return n;
}

await import('./buildings.test.mjs');
await import('./loss-of-function.test.mjs');
await import('./clash.test.mjs');
await import('./gait.test.mjs');
await import('./surface.test.mjs');
await import('./landing.test.mjs');
await import('./camera.test.mjs');
await import('./loop.test.mjs');
await import('./world.test.mjs');
await import('./data-contract.test.mjs');

console.log(`smoke ok (${counter.passed} checks)`);
