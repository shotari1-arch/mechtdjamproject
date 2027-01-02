// tests/cores.test.mjs - the seven Cores: passive, weapons, active skill (head), automatic skill (chest).
import { CORES } from '../src/data/cores.js';
import { ENEMIES } from '../src/data/enemies.js';
import { PARTS, partById } from '../src/data/parts.js';
import { PROJECTILES } from '../src/data/projectiles.js';
import { DAMAGE } from '../src/data/damage.js';
import { energyMax } from '../src/sim/body/drive.js';
import { TRIGGERS, useSkill } from '../src/sim/cores.js';
import { EFFECTS } from '../src/sim/skills.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { hurtEnemy } from '../src/sim/hurt.js';
import { SLOT_KEYS, damageMechSlot } from '../src/sim/mechHurt.js';
import { breakPart, breakSlot, check, count, partOf, placeMech, run, sandbox, seedRandom, total } from './helpers.mjs';

// The mech with this Core and the weapon that comes with it; the arm is up.
function arena(core, { d = 0, id = 'mauler', weapon } = {}) {
  const s = sandbox([], 'medium', { core, leftArm: weapon });
  if (d) { spawnElite(s, s.mech.x + d, undefined, id); aimAt(s, s.enemies[0]); }
  hold(s, 45);
  return s;
}
const aimAt = (s, e, up = 0.5) => { s.input.mouseWorldX = e.x; s.input.mouseWorldY = e.y - e.h * up; };
// Steps in which the elites only stand there.
const calm = s => s.enemies.forEach(e => { e.cooldown = 99; if (e.gear) e.gear.cooldown = 99; if (e.kind === 'elite' && e.state !== 'launched') { e.state = 'recover'; e.stateT = 0; } });
const hold = (s, n, each) => { calm(s); return run(s, n, i => { calm(s); if (each) each(i); }); };
const press = (s, n = 30) => { s.input.skillPressed = true; return hold(s, n); };
const sturdy = s => s.enemies.forEach(e => e.parts.forEach(p => Object.assign(p, { shield: 1e5, maxShield: 1e5 })));
const lossOf = (s, act) => { const before = s.enemies.reduce((n, e) => n + total(e), 0); act(); return before - s.enemies.reduce((n, e) => n + total(e), 0); };

// --- Data ---
check('there are seven Cores', Object.keys(CORES).join() === 'duelist,gunslinger,turbine,incendiary,grasshopper,carrier,jump');
for (const [id, c] of Object.entries(CORES)) {
  const weapon = partById(c.weapon);
  check(`${id}: passive, weapon, active and automatic skill are data`, !!c.passive.text && weapon.slot === 'weapon' && !!EFFECTS[c.active.kind] && !!EFFECTS[c.auto.kind] && c.active.cooldown > 0 && !!c.active.text && !!c.auto.text);
  check(`${id}: the automatic skill has an event of its own, not a cooldown`, TRIGGERS.includes(c.auto.on.event) && !('cooldown' in c.auto));
  check(`${id}: no part is called Core`, !PARTS.some(p => p.slot === 'core' || p.id === id));
}
check('every archetype of the elites has a Core', ['mauler', 'gunner'].every(id => CORES[ENEMIES[id].core]));
for (const core in CORES) { const s = arena(core); check(`${core}: the Core is no target of its own`, Object.keys(s.mech.slots).sort().join() === [...SLOT_KEYS].sort().join() && !('hp' in s.mech.gear)); }
{
  const s = arena('duelist', { d: 300 });
  check('nor is the one of an elite', s.enemies[0].parts.every(p => SLOT_KEYS.includes(p.id)) && s.enemies[0].gear.core === ENEMIES.mauler.core);
  breakSlot(s, 'chest');
  check('the chest guards it: without the chest the mech is down', s.defeat);
}

// --- What a lost part takes along ---
for (const core in CORES) {
  const s = arena(core, { d: 90 }), fires = q => { q.input.fireL = true; const all = hold(q, 60); q.input.fireL = false; return all.filter(e => (e.type === 'SHOT' && e.kind !== 'dart') || e.type === 'SWING' || e.type === 'DRONE_OUT').length; };
  check(`${core}: the left button works the left arm`, fires(s) > 0);
  breakSlot(s, 'leftArm'); hold(s, 60);
  check(`${core}: a lost left arm takes only its weapon`, fires(s) === 0 && (s.input.fireR = true, hold(s, 60).some(e => e.type === 'SHOT' || e.type === 'BEAM')));
}
for (const core in CORES) {
  const ready = () => { const s = arena(core, { d: 200 }); if (core === 'carrier') { s.input.fireLPressed = true; hold(s, 30); } return s; };
  check(`${core}: the active skill works with a head`, count(press(ready(), 4), 'SKILL') === 1);
  const s = ready(); breakSlot(s, 'head'); hold(s, 2);
  check(`${core}: and not without`, count(press(s, 4), 'SKILL') === 0);
}
{
  const s = arena('grasshopper'); breakSlot(s, 'leftLeg'); breakSlot(s, 'rightLeg'); hold(s, 30);
  check('a skill that moves the mech needs a leg', count(press(s, 4), 'SKILL') === 0);
  const q = arena('gunslinger'); breakSlot(q, 'leftLeg'); breakSlot(q, 'rightLeg'); hold(q, 30);
  check('one that does not works without', count(press(q, 4), 'SKILL') === 1);
}
{
  const s = arena('turbine');
  check('the active skill has to recharge', count(press(s, 4), 'SKILL') === 1 && count(press(s, 4), 'SKILL') === 0);
  hold(s, CORES.turbine.active.cooldown * 60);
  check('then it is back', count(press(s, 4), 'SKILL') === 1);
}

// --- The automatic skill fires on its event and on nothing else ---
const AUTO = { // core: [what sets it off, what does not]
  duelist: [s => damageMechSlot(s, 'rightArm', 999), s => damageMechSlot(s, 'rightArm', 1)],
  gunslinger: [s => breakSlot(s, 'rightArm'), s => damageMechSlot(s, 'rightArm', 999)],
  turbine: [s => damageMechSlot(s, 'leftLeg', 999), s => breakSlot(s, 'rightArm')],
  incendiary: [s => damageMechSlot(s, 'chest', 999), s => breakSlot(s, 'leftLeg')],
  grasshopper: [s => damageMechSlot(s, 'leftLeg', CORES.grasshopper.auto.on.least), s => { damageMechSlot(s, 'leftLeg', CORES.grasshopper.auto.on.least - 1); damageMechSlot(s, 'rightArm', 999); }],
  carrier: [s => { s.drones[0].hp = 0; }, s => breakSlot(s, 'rightArm')],
  jump: [s => placeMech(s, s.mech.x, 200), s => breakSlot(s, 'rightArm')],
};
for (const core in AUTO) {
  const [cause, other] = AUTO[core], autos = (prepare, n) => { const s = arena(core, { d: 160 }); if (core === 'carrier') { s.input.fireLPressed = true; hold(s, 20); } prepare(s); return hold(s, n).filter(e => e.type === 'AUTO' && e.who === s.mech).length; };
  check(`${core}: time alone never sets off the automatic skill`, autos(() => {}, 600) === 0);
  check(`${core}: ${JSON.stringify(CORES[core].auto.on)} does, once`, autos(cause, 100) === 1);
  check(`${core}: another event does not`, autos(other, 100) === 0);
}

// --- Duelist ---
{
  const s = arena('duelist', { d: 85 }), { passive } = CORES.duelist, blow = () => lossOf(s, () => { s.input.fireLPressed = true; hold(s, 40); });
  sturdy(s);
  const plain = blow(); let ready = 0, big = 0;
  for (let i = 0; i < 6 && !ready; i++) { blow(); if (s.mech.gear.ready) ready = 1; }
  big = blow();
  check('duelist: blade hits build a riposte, the next one is stronger', plain > 0 && ready === 1 && Math.abs(big / plain - passive.damage) < 1e-6 && !s.mech.gear.ready);
  const clash = edge => { const back = seedRandom(4), q = arena('duelist', { d: 85 }); sturdy(q); q.mech.gear.ready = edge; const e = q.enemies[0]; e.state = 'telegraph'; e.stateT = 0; const c = partOf(e, 'chest'), had = c.shield; q.input.fireLPressed = true; const all = run(q, 30); back(); return [count(all, 'CLASH'), had - c.shield]; };
  const [a, lo] = clash(false), [b, hi] = clash(true);
  check('duelist: a blade answers a telegraph, and a riposte makes the clash worse', a === 1 && b === 1 && hi > lo);
}
{
  const s = arena('duelist', { d: 150 }), x = s.mech.x; sturdy(s);
  const lost = lossOf(s, () => press(s, 30));
  check('duelist: the lunge cuts through what is ahead', s.mech.x > x + 90 && lost >= CORES.duelist.active.damage);
  const q = arena('duelist', { d: 90 }), e = q.enemies[0], was = e.x; damageMechSlot(q, 'head', 999); hold(q, 20);
  check('duelist: the pulse throws enemies back', e.x > was + 40);
}
// --- Gunslinger ---
{
  const s = arena('gunslinger', { d: 260 }), e = s.enemies[0]; sturdy(s);
  const back = seedRandom(5); s.input.fireL = true; hold(s, 150, () => aimAt(s, e, 0.6)); back();
  check('gunslinger: a series of hits on one part speeds up the gun', s.mech.body.gain.fireRate > 1 && s.mech.body.gain.reload > 1);
  const q = arena('gunslinger'), size = partById('minigun').weapon.magazine;
  q.input.fireL = true;
  const shots = hold(q, 600).filter(v => v.type === 'SHOT').map(v => v.step), gaps = shots.slice(1).map((n, i) => n - shots[i]);
  check('gunslinger: a magazine, then a reload', gaps.findIndex(n => n > 60) === size - 1);
  q.input.fireL = false; hold(q, 120);
  check('gunslinger: the active skill is a storm from both guns', (v => v.length === CORES.gunslinger.active.shots && new Set(v.map(e => e.arm)).size === 2)(press(q, 90).filter(v => v.type === 'SHOT')));
  const k = arena('gunslinger', { d: 200 }); breakSlot(k, 'head');
  check('gunslinger: a lost part answers with one shot at the nearest enemy', hold(k, 60).filter(v => v.type === 'SHOT').length === 1 && k.enemies[0].parts.some(p => p.shield < p.maxShield));
}
// --- Turbine ---
{
  const refill = (core, go) => { const s = arena(core); s.mech.body.drive.energy = 10; s.input.right = go; hold(s, 30); return s.mech.body.drive.energy; };
  check('turbine: walking charges the energy faster', refill('turbine', true) > refill('duelist', true) * 1.3 && refill('turbine', false) === refill('duelist', false));
  const s = arena('turbine'); spawnFodder(s, s.mech.x + 500); s.mech.body.drive.energy = 10; s.mech.body.drive.regenDelay = 9; hurtEnemy(s, s.enemies[0], 9999, { by: 'shell' }); hold(s, 2);
  check('turbine: so does a kill', s.mech.body.drive.energy > 20);
  const rate = on => { const q = arena('turbine'); if (on) press(q, 2); q.input.fireL = true; return hold(q, 60).filter(v => v.type === 'SHOT').length; };
  check('turbine: overdrive fires faster', rate(true) > rate(false) * 1.4);
  const walk = hit => { const q = arena('turbine'); if (hit) damageMechSlot(q, 'leftLeg', 999); q.input.right = true; const x = q.mech.x; hold(q, 80); return q.mech.x - x; };
  check('turbine: a broken shield of a leg makes it run', walk(true) > walk(false) * 1.2);
}
// --- Incendiary ---
{
  check('incendiary: a kind of damage of its own', !!DAMAGE.incendiary && PROJECTILES.flame.by === 'incendiary' && PROJECTILES.flame.burn.dps > 0);
  const s = arena('incendiary', { d: 90 }), e = s.enemies[0]; sturdy(s);
  s.input.fireL = true; hold(s, 30, () => aimAt(s, e)); s.input.fireL = false; hold(s, 30);
  check('incendiary: the flamer sets enemies on fire', !!e.burn && e.burn.by === 'incendiary' && lossOf(s, () => hold(s, 30)) > 0);
  let lit = 0;
  for (let i = 0; i < 20; i++) { const q = arena('incendiary'); spawnFodder(q, q.mech.x + 300); spawnFodder(q, q.mech.x + 330); const [a, b] = q.enemies; a.burn = { t: 1, dps: 1, by: 'incendiary', part: null }; hurtEnemy(q, a, 9999, { by: 'incendiary', part: a.parts.find(p => p.vital) }); hold(q, 2); if (b.burn) lit++; }
  check('incendiary: a burning enemy that dies can light its neighbors', lit > 3 && lit < 20);
  const q = arena('incendiary', { d: 90 }); sturdy(q); const hurt = lossOf(q, () => press(q, 2));
  check('incendiary: the fuel burst hurts and burns', hurt > 0 && !!q.enemies[0].burn);
  const t = arena('incendiary'); damageMechSlot(t, 'chest', 999); t.input.right = true; hold(t, 60);
  check('incendiary: a broken chest shield leaves a burning trail', t.hazards.length > 3 && t.hazards.some(z => z.x < t.mech.x - 30));
}
// --- Grasshopper ---
{
  const dash = core => { const s = arena(core), had = s.mech.body.drive.energy; s.input.dashPressed = true; hold(s, 2); return had - s.mech.body.drive.energy; };
  check('grasshopper: dashes cost less', dash('grasshopper') > 0 && dash('grasshopper') < dash('duelist') * 0.7);
  const s = arena('grasshopper'); spawnFodder(s, s.mech.x + 500); s.input.dashPressed = true; hold(s, 4); hurtEnemy(s, s.enemies[0], 9999, { by: 'shell' }); hold(s, 2);
  check('grasshopper: a kill gives the dash back', s.mech.body.drive.dashCd === 0);
  const q = arena('grasshopper'), x = q.mech.x; q.input.left = true; press(q, 110);
  check('grasshopper: the leap goes far where it is heading', q.mech.x < x - 220);
  const k = arena('grasshopper'), from = k.mech.x; damageMechSlot(k, 'leftLeg', 40, null, { by: 'crush', dx: -1, dy: 0 }); hold(k, 60);
  check('grasshopper: a heavy blow to a leg makes it hop away from it', k.mech.x < from - 40);
}
// --- Drone Carrier ---
{
  const s = arena('carrier'), { weapon } = partById('drone-pod'), limit = weapon.limit + CORES.carrier.passive.limit;
  s.input.fireL = true; hold(s, 400);
  check('carrier: a click releases drones up to the limit of the Core', s.drones.length === limit && limit > weapon.limit);
  s.input.fireL = false; spawnElite(s, s.mech.x + 320); spawnElite(s, s.mech.x - 200); sturdy(s);
  const powers = new Set(); hold(s, 120, () => s.projectiles.forEach(p => { if (p.active && p.kind === 'dart') powers.add(p.power); }));
  check('carrier: drones shoot on their own', powers.size === 1 && s.enemies.some(e => e.parts.some(p => p.shield < 1e5)));
  breakSlot(s, 'rightArm'); powers.clear(); hold(s, 180, i => { if (i > 120) s.projectiles.forEach(p => { if (p.active && p.kind === 'dart') powers.add(p.power); }); });
  check('carrier: they inherit part of the weapons the mech still has', [...powers].every(n => n === weapon.drone.power));
  const far = s.enemies[0]; aimAt(s, far); hold(s, 2); press(s, 4);
  check('carrier: the active skill turns all of them on one target', s.focus.enemy === far && s.drones.every(d => d.target === far));
  const energy = s.mech.body.drive.energy; s.drones[0].hp = 0; hold(s, 2); const gone = s.drones.length; let spent = 0; hold(s, 120, () => { spent = Math.max(spent, energy - s.mech.body.drive.energy); });
  check('carrier: a lost drone is replaced for energy', gone === limit - 1 && s.drones.length === limit && spent >= CORES.carrier.auto.energy - 1);
  s.mech.body.drive.energy = 0; s.drones[0].hp = 0; hold(s, 120, () => { s.mech.body.drive.energy = 0; });
  check('carrier: not without energy', s.drones.length === limit - 1);
}
// --- Jump ---
{
  const s = arena('jump', { d: 70 }); sturdy(s); s.input.dashPressed = s.input.right = true;
  const hurt = lossOf(s, () => hold(s, 30));
  check('jump: a dash leaves a wake that hurts', hurt > 0);
  const q = arena('jump'); spawnElite(q, q.mech.x + 60); sturdy(q); q.input.up = true; hold(q, 30); q.input.up = false; const y = q.mech.y; let got = 0;
  const wave = lossOf(q, () => { got = press(q, 120); });
  check('jump: in the air the active skill dashes again and strikes on landing', y < q.grid.groundY - 20 && got.some(e => e.type === 'WAVE') && wave >= 0 && count(got, 'LAND') >= 1);
  const k = arena('jump'); spawnElite(k, k.mech.x + 70); sturdy(k); placeMech(k, k.mech.x, 200);
  check('jump: a landing sends out a shock wave', lossOf(k, () => hold(k, 60)) > 0);
}
// --- Elites live by the same rules ---
{
  const s = arena('duelist', { d: 60 }), e = s.enemies[0], x = s.mech.x; hurtEnemy(s, e, 999, { by: 'shell', part: partOf(e, 'head') });
  const all = hold(s, 40);
  check('a broken shield of a mauler throws the mech back', all.filter(v => v.type === 'AUTO' && v.who === e).length === 1 && Math.abs(s.mech.x - x) > 10);
  const g = arena('duelist', { d: 300, id: 'gunner' }); breakPart(g, g.enemies[0], 'head');
  check('a gunner that loses a part shoots back at once', hold(g, 20).filter(v => v.type === 'SHOT').length === 1);
  const skill = head => { const q = arena('duelist', { d: 250 }), m = q.enemies[0]; if (!head) breakPart(q, m, 'head'); m.gear.cooldown = 0; m.state = 'hunt'; m.cooldown = 0; return count(run(q, 90), 'SKILL'); };
  check('a mauler lunges from afar, and not without its head', skill(true) === 1 && skill(false) === 0);
  const fan = head => { const q = arena('duelist', { d: 350, id: 'gunner' }), m = q.enemies[0]; if (!head) breakPart(q, m, 'head'); hold(q, 30); m.gear.cooldown = 0; m.state = 'hunt'; m.cooldown = 0; return run(q, 110).filter(v => v.type === 'SHOT').length; };
  check('a gunner empties its chamber, and not without its head', fan(true) >= 4 && fan(false) <= 2);
  check('a skill is announced like a blow', (() => { const q = arena('duelist', { d: 250 }), m = q.enemies[0]; Object.assign(m, { state: 'hunt', cooldown: 0 }); m.gear.cooldown = 0; const all = run(q, 90), a = all.find(v => v.type === 'TELEGRAPH'), b = all.find(v => v.type === 'SKILL'); return a && b && b.step - a.step > 20; })());
}
// --- The pool of a mech on fewer legs, whatever the Core ---
for (const core in CORES) { const s = arena(core), all = energyMax(s.mech.body); breakSlot(s, 'leftLeg'); hold(s, 2); check(`${core}: half of the pool on one leg`, energyMax(s.mech.body) === all / 2 && s.mech.body.drive.energy <= all / 2); }
check('skills are used through one door', typeof useSkill === 'function');
