// tests/effects.test.mjs - effects read the simulation and never change it; rubble and loose parts settle.
import { CELL, damageCell } from '../src/sim/buildings.js';
import { spawnElite } from '../src/sim/elites.js';
import { hurtEnemy } from '../src/sim/hurt.js';
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { Rubble } from '../src/render/fx/rubble.js';
import { Shake } from '../src/render/fx/shake.js';
import { DT, block, breakSlot, check, run, sandbox } from './helpers.mjs';

await loadPartImages();
const setup = (layout = []) => { const s = sandbox(layout, 'duelist'); return { s, fx: createEffects(s, () => 2) }; };
const play = (s, fx, steps) => { for (let i = 0; i < steps; i++) { const ev = run(s, 1); updateEffects(fx, s, ev, DT); } };
const livePuffs = fx => fx.clouds.t.reduce((n, t, i) => n + (t < fx.clouds.life[i] ? 1 : 0), 0);
const liveShards = fx => fx.rubble.alive.reduce((a, b) => a + b, 0);
{
  const a = setup([block(18, 4, 6)]), b = sandbox([block(18, 4, 6)], 'duelist');
  for (const s of [a.s, b]) { s.input.right = true; s.input.fireL = s.input.fireR = true; }
  for (let i = 0; i < 200; i++) { updateEffects(a.fx, a.s, run(a.s, 1), DT); run(b, 1); }
  const key = s => JSON.stringify([s.mech.x, s.mech.y, s.mech.energy, [...s.grid.hp]]);
  check('effects never change the simulation', key(a.s) === key(b));
  check('a fight leaves smoke, rubble and fires', livePuffs(a.fx) > 5 && a.fx.fires.length > 0 && a.fx.fires.length <= 9);
}
{
  const { s, fx } = setup([block(40, 1, 1)]);
  damageCell(s, 40, 0, 999);
  updateEffects(fx, s, s.events.splice(0), DT);
  check('a broken cell bursts into six shards', liveShards(fx) === 6);
  play(s, fx, 240);
  check('shards settle into a heap on the street', liveShards(fx) === 0 && fx.rubble.settled.length === 6 && fx.rubble.heightAt((40 * CELL + 14) / 0.7) > 0.2);
}
{
  const r = new Rubble(2000, () => null);
  for (let i = 0; i < 60; i++) r.shard(1000, -5, 0, 0, 10, 2);
  for (let i = 0; i < 400; i++) r.update(DT);
  let steep = 0;
  for (let i = 1; i < r.heap.length; i++) steep = Math.max(steep, Math.abs(r.heap[i] - r.heap[i - 1]) / r.step);
  const volume = r.heap.reduce((a, b) => a + b, 0);
  check('heaps slide down to their talus angle', r.heightAt(1000) > 10 && steep < 0.63 && Math.abs(volume - 712.5) < 1);
}
const partsOf = fx => fx.figure.damage.bodies.flatMap(b => b.items.map(i => i.q.key));
for (const by of ['shell', 'blast', 'plasma', 'crush', 'claw', 'laser', 'bullet']) {
  const { s, fx } = setup(), d = fx.figure.damage, wound = { by, dx: -1, dy: 0 };
  const keysOf = group => fx.figure.list.filter(q => q.group === group).map(q => q.key), gone = group => keysOf(group).every(k => d.missing.has(k) && partsOf(fx).includes(k));
  damageMechSlot(s, 'leftArm', 1, null, wound);
  updateEffects(fx, s, s.events.splice(0), DT);
  check(`${by}: a shield that holds takes the hit, the part stays clean`, d.maps.size === 0 && fx.figure.shields.leftArm.left > 0);
  damageMechSlot(s, 'leftArm', 999, null, wound);
  updateEffects(fx, s, s.events.splice(0), DT);
  check(`${by}: the hit that breaks the shield bursts it, the part is still clean`, d.maps.size === 0 && fx.figure.shields.leftArm.left === 0);
  damageMechSlot(s, 'leftArm', 1, null, wound);
  updateEffects(fx, s, s.events.splice(0), DT);
  check(`${by}: then a hit marks the armor`, [...d.maps.keys()].some(k => k.startsWith('arm0')) && d.missing.size === 0);
  damageMechSlot(s, 'leftArm', 999, null, wound);
  updateEffects(fx, s, s.events.splice(0), DT);
  check(`${by}: the last one tears the arm off`, gone('arm0') && !gone('arm1'));
  play(s, fx, 480);
  check(`${by}: the pieces come to rest on the street`, d.bodies.every(b => b.rest > 0.4 && b.y < 6 && b.y > -60));
  for (const [slot, groups] of [['rightLeg', ['leg1']], ['head', ['head']], ['leftLeg', ['leg0']]]) {
    breakSlot(s, slot, wound); play(s, fx, 1);
    check(`${by}: a lost ${slot} falls off`, groups.every(gone));
  }
  breakSlot(s, 'chest', wound);
  updateEffects(fx, s, s.events.splice(0), DT); play(s, fx, 60);
  check(`${by}: a broken chest brings it down in one piece`, !gone('arm1'));
  play(s, fx, 50);
  check(`${by}: then it costs the whole top`, gone('arm1') && gone('launcher') && !d.missing.has('torso:torso'));
}
// --- Elites: every part has its own shield, which lights, bursts and is gone; then the part flies off ---
for (const id of ['mauler', 'gunner']) {
  const s = sandbox([], 'duelist'); run(s, 30); spawnElite(s, s.mech.x + 300, undefined, id);
  const e = s.enemies[0], pictures = [], fx = createEffects(s, () => 2, (enemy, part) => { pictures.push(part); return null; }), shields = () => fx.enemyShields.get(e) || {};
  hurtEnemy(s, e, 5, { by: 'shell', dx: 1, part: e.parts[1] });
  updateEffects(fx, s, s.events.splice(0), DT);
  check(`${id}: only the shield of the part that was hit lights up`, Object.keys(shields()).join() === e.parts[1].id && shields()[e.parts[1].id].left > 0.8);
  hurtEnemy(s, e, 999, { by: 'shell', dx: 1, part: e.parts[1] });
  updateEffects(fx, s, s.events.splice(0), DT);
  check(`${id}: it bursts`, shields()[e.parts[1].id].left === 0);
  hurtEnemy(s, e, 999, { by: 'shell', dx: 1, part: e.parts[1] });
  updateEffects(fx, s, s.events.splice(0), DT);
  check(`${id}: and the part comes off`, pictures.join() === e.parts[1].id);
  play(s, fx, 40);
  check(`${id}: a shield goes out`, Object.keys(shields()).length === 0);
}
{
  const shake = new Shake();
  for (let i = 0; i < 20; i++) shake.add(0.3);
  const most = Math.max(...Array.from({ length: 60 }, () => { const o = Math.hypot(shake.offset.x, shake.offset.y); shake.t += 0.05; return o; }));
  check('the shake is limited', shake.trauma === 1 && most < 29);
  for (let i = 0; i < 40; i++) shake.step(DT);
  check('and fades out', shake.trauma === 0 && Math.abs(shake.offset.x) === 0);
}
{ // --- A stream of fire or a beam must not hide what it does under a lasting white flash ---
  for (const [by, want] of [['incendiary', false], ['laser', false], ['shell', true]]) {
    const s = sandbox([], 'duelist'); run(s, 30); s.enemies = []; spawnElite(s, s.mech.x + 300); const e = s.enemies[0], fx = createEffects(s, () => 2, () => null);
    for (const p of e.parts) { p.shield = 0; p.hp = p.maxHp = 1e5; }
    hurtEnemy(s, e, 5, { by, dx: 1, dy: 0, part: e.parts[0] }); updateEffects(fx, s, s.events.splice(0), DT);
    check(`${by}: ${want ? 'the elite flashes' : 'no flash over the elite'}`, (fx.enemyFlash.get(e) > 0) === want);
    s.mech.slots.chest.shield = 0; damageMechSlot(s, 'chest', 1, null, { by, dx: 1, dy: 0 }); updateEffects(fx, s, s.events.splice(0), DT);
    check(`${by}: ${want ? 'the mech flashes' : 'no flash over the mech'}`, (fx.figure.flash > 0) === want);
  }
}
{ // --- An arm that burns out falls charred but in one piece ---
  const s = sandbox([], 'duelist'), fx = createEffects(s, () => 2, () => null), d = () => fx.figure.damage; run(s, 30); s.enemies = []; updateEffects(fx, s, s.events.splice(0), DT);
  const wound = { by: 'incendiary', dx: 1, dy: 0 }; s.mech.slots.leftArm.shield = 0; s.mech.slots.leftArm.hp = 20; const maps = new Set();
  for (let i = 0; i < 12 && !s.mech.slots.leftArm.broken; i++) { damageMechSlot(s, 'leftArm', 2, null, wound); updateEffects(fx, s, s.events.splice(0), DT); for (const [k, m] of d().maps) if (k.startsWith('arm0')) maps.add(m); }
  check('a burnt-out arm comes off', s.mech.slots.leftArm.hp <= 0 && [...d().missing].some(k => k.startsWith('arm0')));
  check('fire has charred it and cut nothing', maps.size > 0 && [...maps].every(m => m.removed === 0) && [...maps].some(m => m.soot.some(v => v > 120)));
}
