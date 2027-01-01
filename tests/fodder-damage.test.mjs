// tests/fodder-damage.test.mjs - the look of damaged fodder: the damage engine of the mech works on its pieces, and what
// is left of the dead is drawn once and then only copied.
import { ENEMIES } from '../src/data/enemies.js';
import { FODDER_FIGURE } from '../src/data/fodderFigure.js';
import { WRECKS } from '../src/data/tuning.js';
import { damageCell } from '../src/sim/buildings.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { hurtEnemy } from '../src/sim/hurt.js';
import { placeFodder } from '../src/render/fodderPose.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { DamageMap } from '../src/render/pixel/damageMap.js';
import { MARKS } from '../src/render/pixel/damageMarks.js';
import { GLOW } from '../src/render/pixel/materials.js';
import { IMAGES, loadPartImages } from '../src/render/pixel/partImages.js';
import { DT, block, check, placeMech, run, sandbox } from './helpers.mjs';

await loadPartImages();
let baked = 0;
const bake = b => { baked++; return { pixels: new Uint32Array(4).fill(1), source: new Uint32Array(4).fill(1), glow: null, w: 2, h: 2, x: -1, y: -1, seed: 1, version: 0, from: b }; };
const setup = (x = 1200, layout = []) => { const s = sandbox(layout, 'duelist'); placeMech(s, 400); spawnFodder(s, x); return { s, e: s.enemies[0], fx: createEffects(s, () => 2, null, bake) }; };
const play = (s, fx, steps) => { for (let i = 0; i < steps; i++) updateEffects(fx, s, run(s, 1), DT); };
const flush = (s, fx) => updateEffects(fx, s, s.events.splice(0), DT);
const part = (e, id) => e.parts.find(p => p.id === id);
const hurt = (s, e, id, amount, by = 'shell') => hurtEnemy(s, e, amount, { by, dx: 1, dy: 0, part: part(e, id) });
const keys = id => FODDER_FIGURE.pieces.filter(q => q.part === id).map(q => q.key);
{
  check('every piece of the figure has an image and belongs to a part', FODDER_FIGURE.pieces.every(q => IMAGES[q.id] && ENEMIES.fodder.parts.some(p => p.id === q.part)));
  check('arms and legs are one image each, used twice', ['arms', 'legs'].every(id => keys(id).length === 2 && new Set(FODDER_FIGURE.pieces.filter(q => q.part === id).map(q => q.id)).size === 1));
  const { e } = setup(), feet = Math.max(...placeFodder(e, 0).filter(p => p.q.part === 'legs').map(p => p.y));
  check('the figure stands over its place', placeFodder(e, 0).length === FODDER_FIGURE.pieces.length && feet < 0 && feet > -30);
}
for (const by of ['shell', 'blast', 'plasma', 'crush', 'laser']) {
  for (const id of ['arms', 'legs']) {
    const { s, e, fx } = setup(), other = id === 'arms' ? 'legs' : 'arms';
    hurt(s, e, id, 1, by); flush(s, fx);
    const d = fx.fodder.get(e).damage;
    check(`${by}: a hit marks the ${id}, they hold`, keys(id).some(k => d.maps.has(k)) && !d.bodies.length && !d.missing.size);
    hurt(s, e, id, 999, by); flush(s, fx);
    check(`${by}: lost ${id} come off on both sides`, keys(id).every(k => d.missing.has(k) || d.maps.get(k).broken) && d.bodies.length >= 2);
    check('and nothing else does', [...keys(other), ...keys('torso')].every(k => !d.missing.has(k) && !(d.maps.get(k) || {}).broken));
  }
  const { s, e, fx } = setup();
  hurt(s, e, 'torso', 999, by); play(s, fx, 2);
  const husk = fx.fodder.get(e), w = s.wrecks[0];
  check(`${by}: the dead come apart completely`, FODDER_FIGURE.pieces.every(q => husk.damage.missing.has(q.key)) && husk.damage.bodies.length >= 1);
  const before = baked; play(s, fx, 900);
  const left = fx.wreckPieces.get(w), drawn = baked;
  check(`${by}: the pieces settle and are drawn once`, left && left.length > 0 && drawn - before === left.length && !fx.fodder.has(e));
  play(s, fx, 1200);
  check('and stay as they are', baked === drawn && fx.wreckPieces.get(w).length === left.length && left.every(b => b.rest > 0.4));
}
{ // the eye tells the living from the dead
  const m = new DamageMap('torso-husk'), eye = c => { let n = 0; for (let k = 0; k < c.burn.length; k++) if (c.px[k * 6 + 2] === GLOW + 1 && !c.burn[k]) n++; return n; }, before = eye(m.cellAt(0, 1, 0));
  MARKS.scorch(m, { u: 0, v: 0, rng: () => 0.5 });
  check('a light shines through the soot of a blast next door', before > 5 && eye(m.cellAt(0, 1, 0)) === before);
}
{
  const a = setup(), b = setup(); b.e.seed = a.e.seed;
  for (const { s, e } of [a, b]) hurt(s, e, 'legs', 999);
  for (let i = 0; i < 60; i++) { updateEffects(a.fx, a.s, run(a.s, 1), DT); run(b.s, 1); }
  check('the damage never changes the simulation', JSON.stringify(a.e) === JSON.stringify(b.e));
}
{
  const { s, fx } = setup(); s.enemies.length = 0;
  for (let i = 0; i < WRECKS.limit + 5; i++) { spawnFodder(s, 700 + i * 50); hurt(s, s.enemies[0], 'torso', 999); play(s, fx, 4); }
  play(s, fx, 900);
  check('only the wrecks on the field keep a picture', fx.wreckPieces.size === WRECKS.limit && s.wrecks.every(w => fx.wreckPieces.has(w)));
}
{ // pieces on a roof come down with it
  const { s, e, fx } = setup(1200, [block(34, 20, 2)]);
  e.x = 44 * 28; e.y = s.grid.groundY - 56; hurt(s, e, 'torso', 999, 'crush'); play(s, fx, 600);
  const all = fx.wreckPieces.get(s.wrecks[0]), high = Math.min(...all.map(b => b.y));
  for (let c = 34; c < 54; c++) { damageCell(s, c, 0, 999); }
  play(s, fx, 300);
  check('a wreck falls when the roof under it goes', high < -60 && Math.min(...all.map(b => b.y)) > high + 30);
}
