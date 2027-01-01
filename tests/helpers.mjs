// tests/helpers.mjs - shared assertions and headless sandbox setup for the smoke suites.
import { createState, PHASES } from '../src/state.js';
import { FIXED_DT, stepSim } from '../src/loop.js';
import { SANDBOX } from '../src/data/waves.js';
import { buildStreet, createGrid } from '../src/sim/buildings.js';
import { spawnMech } from '../src/sim/mech.js';
import { initProjectiles } from '../src/sim/projectiles.js';
import { PRESETS, UNIT } from '../src/data/kits.js';
import { teleport } from '../src/sim/body/body.js';
import { stepOff } from '../src/sim/body/ground.js';

export const DT = FIXED_DT;
export const counter = { passed: 0 };
export function check(name, cond) {
  if (!cond) throw new Error('FAILED: ' + name);
  counter.passed++;
  console.log('ok -', name);
}

export const block = (col, w, h, row = 0, explosiveCells = []) => ({ col, row, w, h, hp: 60, explosiveCells });

// A combat-ready state on a custom street. The director is silenced so that
// only the enemies a test spawns are present; the mech aims level to the right.
export function sandbox(layout = [], preset = 'medium') {
  const s = createState();
  buildStreet(s);
  s.grid = createGrid(SANDBOX.worldWidth, SANDBOX.groundY, layout);
  spawnMech(s, PRESETS[preset]);
  initProjectiles(s);
  s.phase = PHASES.COMBAT;
  s.director.fodderTimer = s.director.eliteTimer = 1e9;
  s.input.mouseWorldX = 1e5;
  s.input.mouseWorldY = s.mech.y - 80;
  return s;
}

// Puts the mech at street x, standing on whatever is highest there, or `height` pixels above it.
export function placeMech(s, x, height = 0) {
  const body = s.mech.body;
  teleport(body, x / UNIT, body.world.surface(x / UNIT, -1e6));
  if (height > 0) { body.drive.feetY -= height / UNIT; body.airY = height / UNIT; stepOff(body); body.events.length = 0; }
  s.mech.x = x; s.mech.y = s.grid.groundY + body.drive.feetY * UNIT; s.mech.grounded = height === 0;
}

// One fixed step; returns the events it produced.
export function step(s) {
  stepSim(s, DT);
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
