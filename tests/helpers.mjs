// tests/helpers.mjs - shared assertions and headless sandbox setup for the smoke suites.
import { createState, PHASES } from '../src/state.js';
import { SANDBOX } from '../src/data/waves.js';
import { buildStreet, createGrid, updateBuildings } from '../src/sim/buildings.js';
import { spawnMech, updateMech } from '../src/sim/mech.js';
import { initProjectiles, updateCombat } from '../src/sim/combat.js';
import { updateEnemies } from '../src/sim/enemies.js';

export const DT = 1 / 60;
export const counter = { passed: 0 };
export function check(name, cond) {
  if (!cond) throw new Error('FAILED: ' + name);
  counter.passed++;
  console.log('ok -', name);
}

export const block = (col, w, h, row = 0, explosiveCells = []) => ({ col, row, w, h, hp: 60, explosiveCells });

// A combat-ready state on a custom street. The director is silenced so that
// only the enemies a test spawns are present; the mech aims level to the right.
export function sandbox(layout = []) {
  const s = createState();
  buildStreet(s);
  s.grid = createGrid(SANDBOX.worldWidth, SANDBOX.groundY, layout);
  spawnMech(s);
  initProjectiles(s);
  s.phase = PHASES.COMBAT;
  s.director.fodderTimer = s.director.eliteTimer = 1e9;
  s.input.mouseWorldX = 1e5;
  s.input.mouseWorldY = s.mech.y - 74;
  return s;
}

// One fixed step in the main-loop order; returns the events it produced.
export function step(s) {
  updateMech(s, DT);
  updateEnemies(s, DT);
  updateCombat(s, DT);
  updateBuildings(s, DT);
  s.input.jumpPressed = s.input.dashPressed = false;
  return s.events.splice(0);
}

// Runs n steps and returns every event, each stamped with its step index.
export function run(s, n, onStep) {
  const all = [];
  for (let i = 0; i < n; i++) {
    for (const ev of step(s)) all.push({ ...ev, step: i });
    if (onStep) onStep(i);
  }
  return all;
}

export const count = (events, type) => events.filter(ev => ev.type === type).length;

export function solidCells(s) {
  let n = 0;
  for (const m of s.grid.mat) if (m > 0) n++;
  return n;
}
