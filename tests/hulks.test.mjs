// tests/hulks.test.mjs - a destroyed elite is still there while it falls: it stops shots and blades, loses pieces and bursts early under fire.
import { HULK } from '../src/data/tuning.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { kickPieces } from '../src/render/fx/pieces.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { spawnElite } from '../src/sim/elites.js';
import { finish } from '../src/sim/hurt.js';
import { boxOf } from '../src/sim/hulks.js';
import { spawnProjectile } from '../src/sim/projectiles.js';
import { DT, check, placeMech, run, sandbox, step } from './helpers.mjs';

await loadPartImages();
function dead({ far = 200, core = 'gunslinger', id = 'mauler', doomed = false, up = 0 } = {}) {
  const s = sandbox([], core, { core }); placeMech(s, 900); spawnElite(s, 900 + far, undefined, id); run(s, 2);
  const e = s.enemies[0]; e.doomed = doomed; e.y -= up; finish(s, e, { by: 'shell', dx: 1 });
  return { s, e, events: step(s) };
}
const shoot = (s, h, kind = 'round', more) => { const b = boxOf(h); return spawnProjectile(s, kind, b.x - b.w / 2 - 70, b.y - b.h / 2, 0, {}, more); };
const until = (s, type, seconds) => { for (let t = 0; t < seconds; t += DT) if (step(s).some(q => q.type === type)) return t; return null; };

{
  const { s, e, events } = dead(), [h] = s.hulks;
  check('the kill counts at once, the wreck stays', events.some(q => q.type === 'DEATH') && !s.enemies.length && s.kills === 1 && h && h.enemy === e);
  const a = boxOf(h); run(s, 66); const b = boxOf(h);
  check('it goes down: lower, longer, and the way it looked', b.h < a.h * 0.6 && b.w > a.w && (b.x - a.x) * e.facing > 10 && b.y === a.y);
  const t = until(s, 'HULK_BURST', 3);
  check('left alone it bursts after a while', t !== null && Math.abs(t + 67 * DT - HULK.time) < 0.05 && !s.hulks.length);
}
{
  const { s } = dead(), [h] = s.hulks, p = shoot(s, h), events = []; for (let i = 0; i < 8; i++) events.push(...step(s));
  const hit = events.find(q => q.type === 'HULK_HIT');
  check('a shot meets it on its way down', hit && !p.active && events.some(q => q.type === 'BLAST') && hit.enemy === h.enemy && hit.amount > 0 && h.hp < HULK.hp);
  let t = null; for (let i = 0; i < 40 && t === null; i++) { shoot(s, h); if (step(s).some(q => q.type === 'HULK_BURST')) t = h.t; }
  check('under fire it bursts early, and is no longer in the way', t !== null && t < HULK.time * 0.6 && !s.hulks.length);
}
{
  const { s } = dead(), [h] = s.hulks; shoot(s, h, 'slug', { hostile: true }); run(s, 12);
  check('the shots of the enemy fly through', h.hp === HULK.hp);
  const j = shoot(s, h, 'javelin'); run(s, 8); check('what goes through a crowd goes through it, and hits it once', h.hp < HULK.hp && j.active);
}
{
  const { s } = dead({ far: 300 }), [h] = s.hulks; spawnElite(s, 1120); const e = s.enemies[0], before = h.hp; Object.assign(e, { state: 'recover', stateT: 0 });
  spawnProjectile(s, 'round', 1000, 560, 0); run(s, 6);
  check('a living enemy in front of it is hit first', h.hp === before);
}
check('one that is smashed into a wall leaves none', !dead({ doomed: true }).s.hulks.length);
{ const { s } = dead({ up: 300 }), [h] = s.hulks; run(s, 60); check('one that dies in the air comes down', boxOf(h).y >= s.grid.groundY - 1); }
for (const [core, key, far] of [['duelist', 'fireL', 90], ['turbine', 'fireR', 200]]) {
  const s = sandbox([], core, { core }); placeMech(s, 900); const aim = () => { s.input.mouseWorldX = 900 + far; s.input.mouseWorldY = 575; }; run(s, 50, aim);
  spawnElite(s, s.mech.x + far); run(s, 1, aim); finish(s, s.enemies[0], { by: 'claw', dx: 1 }); run(s, 1, aim); const [h] = s.hulks; s.input[key] = true; s.input[key + 'Pressed'] = true;
  let hits = 0; for (let i = 0; i < 40; i++) { aim(); hits += step(s).filter(q => q.type === 'HULK_HIT').length; }
  check(`the ${core} can go on with its ${key === 'fireL' ? 'blade' : 'beam'}`, hits > 0);
}
{ // --- What is seen of it ---
  const s = sandbox([], 'gunslinger', { core: 'gunslinger' }), torn = [], fx = createEffects(s, () => 2, (enemy, part) => { torn.push(part); return null; }); placeMech(s, 900);
  spawnElite(s, 1100); const q = s.enemies[0]; updateEffects(fx, s, run(s, 1), DT); finish(s, q, { by: 'shell', dx: 1 }); updateEffects(fx, s, step(s), DT); const h = s.hulks.at(-1), f = fx.elites.get(q);
  check('it is drawn falling', fx.falls.some(k => k.enemy === q) && !s.enemies.length);
  for (let i = 0; i < 30 && s.hulks.includes(h); i++) { if (i % 4 === 0) shoot(s, h); updateEffects(fx, s, step(s), DT); }
  check('hits leave marks on it and tear parts off', f.damage.maps.size > 0 && torn.some(p => p !== undefined));
  for (let i = 0; i < 130; i++) updateEffects(fx, s, step(s), DT);
  check('in the end it bursts and nothing is kept', torn.includes(undefined) && !fx.falls.length && !fx.elites.has(q));
}
{
  const at = (x, rest = 0) => ({ x, y: 0, vx: 0, vy: 0, spin: 0, rest }), near = at(10), far = at(500), lying = at(-10, 1); kickPieces([near, far, lying], 0, 0, 60, 300);
  check('a blast kicks the pieces that are near', near.vx > 50 && near.vy < 0 && near.spin !== 0 && far.vx === 0);
  check('and wakes those that lie there', lying.vx < 0 && lying.rest === 0);
}
