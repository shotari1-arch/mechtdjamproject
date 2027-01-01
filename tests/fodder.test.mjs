// tests/fodder.test.mjs - fodder as small frames: a hit reaches one part, each lost part costs its function,
// only the torso kills, and the dead stay on the field as wrecks.
import { ENEMIES } from '../src/data/enemies.js';
import { WRECKS } from '../src/data/tuning.js';
import { SANDBOX } from '../src/data/waves.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { hurtEnemy } from '../src/sim/hurt.js';
import { createParts, partAt } from '../src/sim/parts.js';
import { spawnProjectile } from '../src/sim/projectiles.js';
import { addWreck, countWrecks } from '../src/sim/wrecks.js';
import { block, check, count, placeMech, run, sandbox, solidCells } from './helpers.mjs';

const F = ENEMIES.fodder, GROUND = SANDBOX.groundY;
const field = (x = 1200, layout = []) => { const s = sandbox(layout); placeMech(s, 400); spawnFodder(s, x); return { s, e: s.enemies[0] }; };
const part = (e, id) => e.parts.find(p => p.id === id);
const lose = (s, e, id, by = 'shell') => hurtEnemy(s, e, 999, { by, dx: 1, dy: 0, part: part(e, id) });
const untouched = (e, ...ids) => ids.every(id => part(e, id).hp === part(e, id).maxHp);

// --- Parts ---
{
  const { e } = field();
  check('fodder has three parts: arms, legs, torso', e.parts.map(p => p.id).sort().join() === 'arms,legs,torso');
  check('only the torso is vital', F.parts.filter(p => p.vital).map(p => p.id).join() === 'torso');
}
{ // The head is a zone of the torso. Data alone makes it a part of its own.
  const torso = F.parts.find(p => p.id === 'torso'), [hull, head] = torso.zones, split = [...F.parts.filter(p => p !== torso), { ...torso, zones: [hull] }, { id: 'head', name: 'Head', hp: 10, zones: [head] }];
  const at = parts => partAt({ x: 0, y: 0, facing: 1, sunk: 0, parts: createParts(parts) }, head[2], (head[1] + head[3]) / 2 - 4).id;
  check('a hit on the head reaches the torso', at(F.parts) === 'torso');
  check('a head split off in the data takes its own hits', at(split) === 'head');
}

// --- Routing: projectile -> kind of damage -> the part it meets ---
for (const [id, from, height] of [['legs', 'front', 7], ['arms', 'front', 22], ['torso', 'front', 38], ['torso', 'behind', 24], ['legs', 'behind', 7]]) {
  const { s, e } = field(), dir = from === 'front' ? 1 : -1; // fodder faces left
  spawnProjectile(s, 'rocket', e.x - dir * 60, GROUND - height, dir > 0 ? 0 : Math.PI);
  const events = []; // up to the hit: without legs the torso runs down afterwards
  for (let i = 0; i < 20 && !count(events, 'PART_HIT'); i++) events.push(...run(s, 1));
  const hit = events.filter(v => v.type === 'PART_HIT');
  check(`a rocket from ${from} at height ${height} reaches the ${id} alone`, hit.length === 1 && hit[0].part === id && part(e, id).hp < part(e, id).maxHp && untouched(e, ...F.parts.map(p => p.id).filter(k => k !== id)));
  check('with the kind of damage of its projectile', hit[0].by === 'blast' && hit[0].dx * dir > 0.9);
}
{
  const { s, e } = field();
  lose(s, e, 'arms');
  spawnProjectile(s, 'rocket', e.x - 60, GROUND - 22, 0);
  run(s, 20);
  check('a broken part no longer stops a shot, the torso takes it', part(e, 'torso').hp < part(e, 'torso').maxHp && untouched(e, 'legs'));
}
{
  const { s, e } = field();
  spawnProjectile(s, 'plasma', e.x - 60, GROUND - 7, 0);
  const events = run(s, 200), lost = events.filter(v => v.type === 'PART_LOST');
  check('plasma breaks a part as plasma', lost.length === 1 && lost[0].part === 'legs' && lost[0].by === 'plasma');
  const torso = part(e, 'torso'), alone = torso.maxHp / F.runDown * 200 / 60; // what it loses without the fire
  check('and what burns on goes to the torso', torso.hp < torso.maxHp - alone - 1 && untouched(e, 'arms'));
  check('burning alone is not a hit', count(events, 'PART_HIT') === 1);
}
{ // A blast next to it reaches every part, each by its own distance.
  const { s, e } = field();
  spawnProjectile(s, 'rocket', e.x - 50, GROUND - 1, 0, {}, { target: { x: e.x - 50, y: GROUND } });
  s.projectiles.find(p => p.active).vy = 900;
  run(s, 6);
  const taken = id => part(e, id).maxHp - part(e, id).hp;
  check('a blast on the ground costs the legs more than the torso', taken('legs') > taken('torso') && taken('torso') > 0);
}
{
  const s = sandbox(); spawnElite(s, 900);
  const e = s.enemies[0];
  hurtEnemy(s, e, 50, { by: 'shell', dx: 1, dy: 0, x: e.x, y: e.y - 10 });
  check('an elite still has one pool of health', e.hp === e.maxHp - 50 && e.parts.every(p => !p.broken) && count(s.events, 'PART_HIT') === 0);
}

// --- Loss of function ---
{
  const { s, e } = field(), h = e.h;
  run(s, 30);
  check('fodder walks', e.x < 1200 - 20);
  const events = (lose(s, e, 'legs'), run(s, 1)), x = e.x;
  check('a lost part is reported once', events.filter(v => v.type === 'PART_LOST' && v.part === 'legs' && v.enemy === e).length === 1);
  run(s, 180);
  check('without legs it stays where it is', e.x === x && e.hp > 0 && count(run(s, 10), 'DEATH') === 0);
  check('and lies lower', e.h < h && e.y === GROUND);
  spawnProjectile(s, 'rocket', e.x - 60, GROUND - 38, 0);
  check('a shot at its old height flies over it', count(run(s, 8), 'PART_HIT') === 0);
  const mech = Object.values(s.mech.slots), total = () => mech.reduce((n, q) => n + q.hp, 0), before = total();
  placeMech(s, e.x - 20); run(s, 5);
  check('its arms still strike whoever is close', total() === before - F.contactDamage);
}
{
  const { s, e } = field(1000, [block(30, 2, 3)]), cells = solidCells(s), hp = () => [...s.grid.hp].reduce((a, b) => a + b, 0), before = hp();
  lose(s, e, 'arms');
  const events = run(s, 400);
  check('without arms it walks up to the wall but leaves it alone', Math.abs(e.x - (32 * 28 + e.w / 2)) < 2 && solidCells(s) === cells && hp() === before && count(events, 'GNAW') === 0);
  placeMech(s, e.x); const hits = count(run(s, 120), 'MECH_HIT');
  check('and no longer strikes the mech', hits === 0);
}
{
  const { s, e } = field(30 * 28 + 56 + 15, [block(30, 2, 3)]);
  lose(s, e, 'legs');
  check('without legs it still gnaws at the wall in front of it', count(run(s, 120), 'GNAW') > 1);
}

// --- Death ---
{
  const { s, e } = field();
  lose(s, e, 'arms'); lose(s, e, 'legs');
  check('without arms and legs it is still alive', count(run(s, 120), 'DEATH') === 0 && s.enemies.length === 1 && s.kills === 0);
  lose(s, e, 'torso', 'crush');
  const death = run(s, 2).filter(v => v.type === 'DEATH');
  check('only the torso kills it', death.length === 1 && death[0].by === 'crush' && s.kills === 1 && !s.enemies.length);
}

{ // without legs it runs down by itself, so that it does not hold a place in the horde forever
  const { s, e } = field(), other = (spawnFodder(s, 1500), s.enemies[1]);
  lose(s, e, 'legs', 'plasma'); s.events.length = 0;
  const events = run(s, F.runDown * 60 - 30), torso = part(e, 'torso');
  check('without legs its torso runs down slowly', e.hp > 0 && torso.hp < torso.maxHp * 0.2 && count(events, 'PART_HIT') === 0);
  const death = run(s, 40).filter(v => v.type === 'DEATH');
  check('then it dies of the wound that took them and leaves its wreck', death.length === 1 && death[0].enemy === e && death[0].by === 'plasma' && s.wrecks.length === 1 && s.kills === 1);
  lose(s, other, 'arms');
  check('without arms it does not run down', (run(s, 120), other.hp === other.maxHp));
}

// --- Wrecks ---
{
  const { s, e } = field(), x = e.x;
  lose(s, e, 'torso');
  const death = run(s, 1).find(v => v.type === 'DEATH'), [w] = s.wrecks;
  check('the dead leave a wreck where they fell', s.wrecks.length === 1 && w.side === 'enemy' && w.kind === 'fodder' && Math.abs(w.x - x) < 3 && death.wreck === w);
  const still = JSON.stringify(w);
  run(s, 120);
  check('a wreck is not simulated', JSON.stringify(s.wrecks[0]) === still);
}
{
  const { s } = field(SANDBOX.hangarWidth - 20);
  run(s, 60);
  check('whoever reaches the hangar leaves no wreck', !s.enemies.length && !s.wrecks.length);
}
{
  const s = sandbox(), crumbled = [];
  const turret = addWreck(s, { side: 'player', kind: 'turret', x: 300, y: GROUND });
  check('wrecks of both sides are counted separately', countWrecks(s).player === 1 && countWrecks(s).enemy === 0);
  for (let i = 0; i < WRECKS.limit - 1; i++) { spawnFodder(s, 900 + i * 40); lose(s, s.enemies[0], 'torso'); crumbled.push(...run(s, 1).filter(v => v.type === 'WRECK_CRUMBLE')); }
  check('the field holds up to the limit', WRECKS.limit === 24 && s.wrecks.length === 24 && !crumbled.length && countWrecks(s).enemy === 23 && countWrecks(s).player === 1);
  for (let i = 0; i < 6; i++) { spawnFodder(s, 900 + i * 40); lose(s, s.enemies[0], 'torso'); crumbled.push(...run(s, 1).filter(v => v.type === 'WRECK_CRUMBLE')); }
  check('beyond it the oldest crumbles first', s.wrecks.length === 24 && crumbled.length === 6 && crumbled[0].wreck === turret && crumbled[1].wreck.x === 900);
  check('and leaves its own count', countWrecks(s).enemy === 24 && countWrecks(s).player === 0);
}
