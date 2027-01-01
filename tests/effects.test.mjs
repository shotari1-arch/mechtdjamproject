// tests/effects.test.mjs - effects read the simulation and never change it; rubble and loose parts settle.
import { CELL, damageCell } from '../src/sim/buildings.js';
import { damageMechSlot } from '../src/sim/mech.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { Rubble } from '../src/render/fx/rubble.js';
import { Shake } from '../src/render/fx/shake.js';
import { DT, block, check, run, sandbox } from './helpers.mjs';

const setup = (layout = []) => { const s = sandbox(layout); return { s, fx: createEffects(s, () => 2) }; };
const play = (s, fx, steps) => { for (let i = 0; i < steps; i++) { const ev = run(s, 1); updateEffects(fx, s, ev, DT); } };
const livePuffs = fx => fx.clouds.t.reduce((n, t, i) => n + (t < fx.clouds.life[i] ? 1 : 0), 0);
const liveShards = fx => fx.rubble.alive.reduce((a, b) => a + b, 0);
{
  const a = setup([block(18, 4, 6)]), b = sandbox([block(18, 4, 6)]);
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
{
  const { s, fx } = setup();
  damageMechSlot(s, 'rightArm', 999);
  updateEffects(fx, s, s.events.splice(0), DT);
  const gun = ['arm0:barrel', 'arm0:cannon', 'arm0:forearm-standard'];
  check('a broken right arm drops its gun', gun.every(k => fx.figure.missing.has(k)) && fx.figure.loose.length === 3);
  play(s, fx, 240);
  check('the parts come to rest on the street', fx.figure.loose.every(l => l.vy === 0 && Math.abs(l.y + 7) < 2));
  damageMechSlot(s, 'legs', 999);
  play(s, fx, 1);
  check('broken legs stay on the mech', fx.figure.loose.length === 3);
}
{
  const shake = new Shake();
  for (let i = 0; i < 20; i++) shake.add(0.3);
  const most = Math.max(...Array.from({ length: 60 }, () => { const o = Math.hypot(shake.offset.x, shake.offset.y); shake.t += 0.05; return o; }));
  check('the shake is limited', shake.trauma === 1 && most < 29);
  for (let i = 0; i < 40; i++) shake.step(DT);
  check('and fades out', shake.trauma === 0 && Math.abs(shake.offset.x) === 0);
}
