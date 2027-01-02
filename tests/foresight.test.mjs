// tests/foresight.test.mjs - what is about to destroy an elite: shots in flight, a blow, a beam, fire, a tower, a crash. The kill cam starts on it.
import { KILL_CAM } from '../src/data/tuning.js';
import { spawnElite } from '../src/sim/elites.js';
import { comingKill } from '../src/sim/foresight.js';
import { vitalOf } from '../src/sim/parts.js';
import { spawnProjectile } from '../src/sim/projectiles.js';
import { DT, check, placeMech, sandbox, step } from './helpers.mjs';

const { lead } = KILL_CAM;
// An elite that stands still in front of the mech, its arms and head gone and its chest without a shield. hp: what is left of it.
function scene({ hp = 20, shield = 0, core = 'gunslinger', far = 200 } = {}) {
  const s = sandbox([], core, { core }); placeMech(s, 900); spawnElite(s, s.mech.x + far, undefined, 'mauler');
  const e = s.enemies[0], v = vitalOf(e);
  for (const p of e.parts) if (/Arm|head/.test(p.id)) Object.assign(p, { hp: 0, shield: 0, broken: true });
  Object.assign(v, { shield, hp }); e.hp = hp; e.cooldown = 99; e.gear.cooldown = 99;
  const hold = () => Object.assign(e, { state: 'recover', stateT: 0, vx: 0, x: s.mech.x + far });
  hold(); return { s, e, v, hold };
}
const shoot = ({ s, e }, kind = 'round', back = 60, up = 0.6, more) => spawnProjectile(s, kind, e.x - e.w / 2 - back, e.y - e.h * up, 0, {}, more);
// Steps until the elite is gone. Returns the time between the first warning and the end [s], null without a warning.
function warning({ s, e, hold }, each = () => {}, seconds = 3) {
  let first = null;
  for (let t = 0; t < seconds; t += DT) { if (first === null && comingKill(s, lead) === e) first = t; hold(); each(s); if (step(s).some(q => q.type === 'DEATH' && q.enemy === e)) return first === null ? null : t - first; }
  return undefined;
}

check('nothing is coming when nobody shoots', comingKill(scene().s, lead) === null);
{ const q = scene(); shoot(q); check('a shot that will destroy it is seen in flight', comingKill(q.s, lead) === q.e); const t = warning(q); check('and it does', t !== undefined && t !== null); }
{ const q = scene(); shoot(q, 'slug', 400); check('one that is still far away is not', comingKill(q.s, lead) === null); }
{ const q = scene({ hp: 500 }); shoot(q); check('nor one that is too weak', comingKill(q.s, lead) === null); }
{ const q = scene({ shield: 1 }); shoot(q); check('a shield stops the hit that breaks it', comingKill(q.s, lead) === null); }
{ const q = scene({ hp: 20 }); for (const p of q.e.parts) if (/Arm/.test(p.id)) Object.assign(p, { hp: 50, broken: false }); shoot(q); check('an arm in front of the chest catches it', comingKill(q.s, lead) === null); }
{ const q = scene(); shoot(q, 'round', 60, 2.2); check('a shot over its head does not count', comingKill(q.s, lead) === null); }
{ const q = scene(); shoot(q, 'slug', 60, 0.6, { hostile: true }); check('nor does one of the enemy', comingKill(q.s, lead) === null); }
{ const q = scene({ hp: 9 }), before = JSON.stringify([q.s.projectiles.map(p => [p.x, p.y, p.t, p.active]), q.v.hp]); shoot(q); const after = JSON.stringify([q.s.projectiles.map(p => [p.x, p.y, p.t, p.active]), q.v.hp]); comingKill(q.s, lead); check('looking ahead changes nothing', before !== after && after === JSON.stringify([q.s.projectiles.map(p => [p.x, p.y, p.t, p.active]), q.v.hp])); }

const aim = s => { s.input.mouseWorldX = s.enemies[0]?.x ?? s.mech.x + 200; s.input.mouseWorldY = s.mech.y - 55; };
function fight(options, key) { const q = scene(options); for (let i = 0; i < 40; i++) { aim(q.s); q.hold(); step(q.s); } return warning(q, s => { aim(s); s.input[key] = true; s.input[key + 'Pressed'] = s.time % 0.5 < DT; }); }
for (const [name, options, key] of [['the minigun', { hp: 60 }, 'fireL'], ['a saber', { core: 'duelist', far: 90, hp: 30 }, 'fireL'], ['a pike', { core: 'grasshopper', far: 110, hp: 40 }, 'fireL'], ['a beam', { core: 'turbine', hp: 90 }, 'fireR'], ['a flamer', { core: 'incendiary', far: 110, hp: 40 }, 'fireL']]) {
  const t = fight(options, key); if (process.env.SHOW) console.log(name, t); check(`${name}: the end is seen coming`, t > 0.03 && t < lead * 2.5);
}
{ const q = scene({ hp: 1 }); q.e.burn = { t: 2, dps: 20, by: 'incendiary', part: q.v }; check('so is the end of one that burns', comingKill(q.s, lead) === q.e); }
{ const q = scene({ hp: 200 }); Object.assign(q.e, { state: 'launched', doomed: true, launchedTimer: lead / 2, vx: 0, vy: 50, y: q.s.grid.groundY - 1 }); check('and the crash of one that has lost everything', comingKill(q.s, lead) === q.e); q.e.launchedTimer = 1; check('not yet while it flies', comingKill(q.s, lead) === null); }
