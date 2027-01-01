// tests/helpers.mjs - shared assertions and headless sandbox setup for the smoke suites.
import { createState, PHASES } from '../src/state.js';
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { hurtEnemy } from '../src/sim/hurt.js';
import { FIXED_DT, stepSim } from '../src/loop.js';
import { SANDBOX } from '../src/data/waves.js';
import { buildStreet, createGrid } from '../src/sim/buildings.js';
import { spawnMech } from '../src/sim/mech.js';
import { initProjectiles } from '../src/sim/projectiles.js';
import { UNIT } from '../src/data/kits.js';
import { PRESETS } from './frames.mjs';
import { FRAMES } from '../src/data/kits.js';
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
// preset: a build of frames.mjs, or one of the machines of the game (FRAMES) where the picture matters.
// loadout: the arm cannon and the rockets unless a test asks for a Core and the weapons it brings.
export function sandbox(layout = [], preset = 'medium', loadout = { core: 'duelist', leftArm: 'arm-cannon', rightArm: 'shoulder-launcher' }) {
  const s = createState();
  buildStreet(s);
  s.grid = createGrid(SANDBOX.worldWidth, SANDBOX.groundY, layout);
  spawnMech(s, { ...loadout, frame: PRESETS[preset] || FRAMES[preset] });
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

const WOUND = { by: 'crush', dx: 1, dy: 0 };
// A part falls to two hits at least: the one that breaks its shield stops there.
export function breakSlot(s, slot, wound = WOUND) { damageMechSlot(s, slot, 9999, null, wound); damageMechSlot(s, slot, 9999, null, wound); }
// Everything that is left of an enemy or of the mech: shields and armor.
export const total = ({ parts, slots }) => (parts || Object.values(slots)).reduce((n, p) => n + p.shield + p.hp, 0);
export const partOf = (e, id) => e.parts.find(p => p.id === id);
export function breakPart(s, e, id, wound = WOUND) { for (let i = 0; i < 2 && !partOf(e, id).broken; i++) hurtEnemy(s, e, 9999, { ...wound, part: partOf(e, id) }); }

// Seeds Math.random, so that a whole fight can be repeated. Returns the function that puts the real one back.
export function seedRandom(seed) {
  const real = Math.random; let a = seed * 7919 + 17;
  Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  return () => { Math.random = real; };
}

// A player made of inputs alone: it walks, jumps and dashes about, aims at the nearest elite and holds the triggers.
export function botPlayer() {
  let turn = 0, dir = 1, t = 0;
  return s => {
    const { mech: m, input } = s, far = e => Math.abs(e.x - m.x) + (e.kind === 'elite' ? 0 : 1e5), e = s.enemies.reduce((a, b) => (!a || far(b) < far(a) ? b : a), null);
    const { weapon } = m.slots.leftArm, melee = weapon.archetype === 'melee' || weapon.rounds?.[0] === 'flame'; // those have to come close
    t++;
    input.mouseWorldX = e ? e.x : m.x + 300; input.mouseWorldY = e ? e.y - e.h * (0.15 + 0.7 * Math.abs(Math.sin(t / 50))) : m.y - 60;
    input.fireL = weapon.archetype !== 'drones' || t % 40 < 20; input.fireR = m.slots.rightArm.weapon.archetype === 'gun' || t % 150 < 20;
    if (--turn < 0) {
      turn = 40 + Math.random() * 90; dir = m.x < 600 ? 1 : m.x > 1700 ? -1 : melee && e ? Math.sign(e.x - m.x) : Math.random() < 0.4 ? 0 : Math.random() < 0.5 ? 1 : -1;
      if (Math.random() < 0.25) input.dashPressed = true;
      if (Math.random() < 0.3) input.skillPressed = true;
    }
    input.right = dir > 0; input.left = dir < 0; input.up = Math.random() < 0.01;
  };
}
