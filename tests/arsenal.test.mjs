// tests/arsenal.test.mjs - every Core brings two weapons of its own, and no two of them work alike.
import { CORES } from '../src/data/cores.js';
import { ENEMIES } from '../src/data/enemies.js';
import { partById } from '../src/data/parts.js';
import { PROJECTILES } from '../src/data/projectiles.js';
import { REACH } from '../src/data/weaponFigures.js';
import { readiness } from '../src/sim/arsenal.js';
import { isSolid } from '../src/sim/buildings.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { block, breakSlot, check, count, run, sandbox, seedRandom, solidCells, total } from './helpers.mjs';

// The mech of a Core with its arms up. foes: distances of elites that only stand there and cannot be worn down.
function arena(core, { foes = [], layout = [] } = {}) {
  const s = sandbox(layout, 'medium', { core });
  for (const d of foes) spawnElite(s, s.mech.x + d);
  s.enemies.forEach(e => e.parts.forEach(p => Object.assign(p, { shield: 1e5, maxShield: 1e5 })));
  s.input.mouseWorldX = s.mech.x + 400; s.input.mouseWorldY = s.mech.y - 45;
  hold(s, 45);
  return s;
}
const hold = (s, n, each = () => {}) => run(s, n, i => { s.enemies.forEach(e => { if (e.kind === 'elite' && e.state !== 'launched') Object.assign(e, { cooldown: 99, state: 'recover', stateT: 0 }); }); each(i); });
const right = (s, n = 60, each) => { s.input.fireRPressed = true; return hold(s, n, each); };
const shots = all => all.filter(e => e.type === 'SHOT'), weaponOf = id => partById(id).weapon;

const all = Object.values(CORES).flatMap(c => [c.weapon, c.second]);
check('fourteen arms, and the seven machines share no weapon', all.length === 14 && all.every(id => partById(id).slot === 'weapon') && Object.values(CORES).every((c, i, list) => list.every((d, j) => i === j || ![d.weapon, d.second].some(id => id === c.weapon || id === c.second))));
check('only the Gunslinger has the same one twice', Object.entries(CORES).filter(([, c]) => c.weapon === c.second).map(([id]) => id).join() === 'gunslinger');

for (const core in CORES) {
  const s = arena(core), { slots } = s.mech;
  check(`${core}: both arms are ready`, readiness(s.mech, 'leftArm') === 1 && readiness(s.mech, 'rightArm') === 1);
  s.input.fireR = true; const used = hold(s, 40); s.input.fireR = false;
  check(`${core}: the right button works the right arm`, used.some(e => e.type === 'SHOT' || e.type === 'BEAM') && readiness(s.mech, 'rightArm') < 1);
  hold(s, 420); check(`${core}: it comes back`, readiness(s.mech, 'rightArm') === 1);
  breakSlot(s, 'rightArm'); s.input.fireR = true;
  check(`${core}: and is gone with the arm`, hold(s, 60).every(e => e.type !== 'SHOT' && e.type !== 'BEAM') && slots.leftArm.weapon === weaponOf(CORES[core].weapon));
}

// --- Gunslinger: two miniguns ---
{
  const s = arena('gunslinger'), gun = weaponOf('minigun');
  s.input.fireR = true;
  const first = shots(hold(s, 60)), at = first.map(e => e.step), gaps = at.slice(1).map((n, i) => n - at[i]);
  check('minigun: the barrels have to spin up', at[0] >= 5 && at[0] < 20 && gaps.slice(0, 3).reduce((a, b) => a + b) > gaps.slice(-3).reduce((a, b) => a + b) && s.mech.slots.rightArm.spin === 1);
  check('minigun: a stream of light rounds', first.length > 12 && first.every(e => e.kind === 'tracer') && gun.magazine >= 60 && PROJECTILES.tracer.power < 25);
  const more = hold(s, 360);
  check('minigun: an empty magazine reloads', count(more, 'RELOAD') === 1 && s.mech.slots.leftArm.left === gun.magazine);
  s.input.fireR = false; hold(s, 60); check('minigun: and run down', s.mech.slots.rightArm.spin === 0);
  const both = arena('gunslinger'); both.input.fireL = both.input.fireR = true; const two = shots(hold(both, 90));
  check('minigun: both guns fire at once, each from its own barrel', two.filter(e => e.arm === 0).length > 15 && two.filter(e => e.arm === 1).length > 15);
  const click = arena('gunslinger'); check('minigun: a short click fires a few rounds', (n => n > 0 && n < 6)(shots(right(click, 40)).length));
  const e = arena('duelist', {}), back = seedRandom(3); spawnElite(e, e.mech.x + 350, undefined, 'gunner'); const m = e.enemies[0]; m.gear.cooldown = 0; m.state = 'hunt'; m.cooldown = 0;
  check('an elite gunner keeps its short volley', (n => n >= 4 && n <= 8)(shots(run(e, 110)).length)); back();
}
// --- Duelist: feather blades ---
{
  const s = arena('duelist'), fan = shots(right(s, 20));
  check('feather blades: five at once in a fan', fan.length === 5 && new Set(fan.map(e => e.angle.toFixed(3))).size === 5 && new Set(fan.map(e => e.step)).size === 1);
}
// --- Turbine: vortex and core beam ---
{
  const s = arena('turbine', { foes: [120, 220] }), was = s.enemies.map(e => ({ x: e.x, n: total(e) }));
  s.input.fireLPressed = true; hold(s, 60);
  check('vortex: it passes through everyone and shoves them', s.enemies.every((e, i) => total(e) < was[i].n && e.x > was[i].x + 15));
  check('vortex: each is hit once', s.enemies.every((e, i) => was[i].n - total(e) < PROJECTILES.vortex.power));
  const b = arena('turbine', { foes: [150, 260] }), had = b.enemies.map(total), ticks = [];
  b.input.fireRPressed = true; const on = hold(b, 100, () => { if (b.mech.beam) ticks.push(b.mech.beam); });
  const { beam } = weaponOf('core-beam');
  check('beam: it burns for a while and ends', count(on, 'BEAM') === 1 && Math.abs(ticks.length / 60 - beam.time) < 0.1 && !b.mech.beam);
  check('beam: it goes through enemies', b.enemies.every((e, i) => had[i] - total(e) > 60));
  const w = arena('turbine', { layout: [block(22, 2, 6)] }), cells = solidCells(w); let past = 0;
  w.input.fireRPressed = true; hold(w, 12, () => { if (w.mech.beam) past = Math.max(past, w.mech.beam.x1); });
  check('beam: a wall stops it until it has burned through', past < 24 * 28 + 8 && solidCells(w) <= cells && hold(w, 50) && solidCells(w) < cells);
  const lost = arena('turbine'); lost.input.fireRPressed = true; hold(lost, 10); breakSlot(lost, 'rightArm'); hold(lost, 2);
  check('beam: it dies with the arm', !lost.mech.beam);
}
// --- Incendiary: fuel mortar ---
{
  const s = arena('incendiary'); s.input.mouseWorldX = s.mech.x + 300; s.input.mouseWorldY = s.mech.y; let top = 1e9;
  const all = right(s, 120, () => s.projectiles.forEach(p => { if (p.active) top = Math.min(top, p.y); })), hits = all.filter(e => e.type === 'BLAST');
  check('mortar: three canisters in an arc', shots(all).length === 3 && top < s.mech.y - 150);
  check('mortar: they come down around the cursor', hits.length === 3 && hits.every(e => Math.abs(e.x - s.mech.x - 300) < 90));
  check('mortar: and leave the ground burning', s.hazards.length === 3 && s.hazards.every(h => h.spec.burn));
}
// --- Grasshopper: javelins ---
{
  const s = arena('grasshopper', { foes: [110, 200, 290] }), was = s.enemies.map(total), thrown = shots(right(s, 60));
  check('javelins: one goes through a whole row', thrown.length === 2 && s.enemies.every((e, i) => was[i] - total(e) > 20));
}
// --- Jump: scatter blast ---
{
  const near = arena('jump', { foes: [70] }), far = arena('jump', { foes: [420] }), loss = s => { const n = total(s.enemies[0]); right(s, 60); return n - total(s.enemies[0]); }, x = near.mech.x;
  check('scatter: a wall of pellets up close, nothing far away', loss(near) > 60 && loss(far) === 0);
  check('scatter: it throws the mech back', near.mech.x < x - 8);
}
// --- Drone Carrier: rockets ---
check('carrier: the shoulder rockets', shots(right(arena('carrier'), 60)).filter(e => e.kind === 'rocket').length === 6);

// --- Answers to a telegraph ---
for (const core in CORES) {
  const s = arena(core); spawnElite(s, s.mech.x + 90); Object.assign(s.enemies[0], { state: 'telegraph', stateT: 0 }); s.input.fireRPressed = true;
  const clashes = count(run(s, 12), 'CLASH') > 0;
  check(`${core}: the right arm ${CORES[core].second === 'minigun' ? 'is no answer to' : 'answers'} a telegraph`, clashes === (CORES[core].second !== 'minigun'));
}
check('every weapon of an arm says how far its picture reaches', Object.values(REACH).every(n => n > 20) && !!ENEMIES.gunner && typeof isSolid === 'function');
