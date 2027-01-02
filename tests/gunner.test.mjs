// tests/gunner.test.mjs - the elite that shoots: it keeps its distance, announces where it will hit, and what flies
// at the mech hits the part it reaches.
import { ENEMIES } from '../src/data/enemies.js';
import { PROJECTILES } from '../src/data/projectiles.js';
import { DIRECTOR } from '../src/data/tuning.js';
import { spawnElite } from '../src/sim/elites.js';
import { choosePrey } from '../src/sim/mechHurt.js';
import { SLOT_KEYS } from '../src/sim/mechHurt.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { spawnProjectile } from '../src/sim/projectiles.js';
import { block, breakSlot, check, count, placeMech, run, sandbox, seedRandom, solidCells } from './helpers.mjs';

const G = ENEMIES.gunner, sturdy = s => { for (const k in s.mech.slots) s.mech.slots[k].shield = s.mech.slots[k].maxShield = 1e6; };
function duel(distance = 320, layout = [], lost = []) {
  const s = sandbox(layout);
  sturdy(s); spawnElite(s, s.mech.x + distance, undefined, 'gunner');
  s.enemies[0].gear.cooldown = 1e9; // its skill: cores.test.mjs
  for (const p of s.enemies[0].parts) if (lost.includes(p.id)) p.broken = true;
  return { s, e: s.enemies[0] };
}
const harm = s => Object.values(s.mech.slots).reduce((n, q) => n + q.maxShield - q.shield, 0);

// --- The attack ---
{
  const { s } = duel(), events = run(s, 900, () => { for (const k of SLOT_KEYS) s.mech.slots[k].calm = 0; }), hits = events.filter(e => e.type === 'MECH_HIT'), shots = events.filter(e => e.type === 'SHOT'), warn = events.find(e => e.type === 'TELEGRAPH');
  check('the gunner announces a shot before it fires', warn && shots[0].step - warn.step >= G.telegraphTime * 60 - 1);
  check('it fires shells and plasma in turn', shots.length >= 4 && shots.every((e, i) => e.kind === G.shots[i % 2].kind));
  check('a mech that stands still is hit by both kinds', hits.some(e => e.by === 'shell') && hits.some(e => e.by === 'plasma') && hits.every(e => e.dx < 0));
  const power = hits.reduce((n, e) => n + (e.by === 'shell' ? PROJECTILES.slug : PROJECTILES.bolt).harm, 0);
  check('every hit does the harm of its projectile', Math.abs(harm(s) - power) < 1e-6);
  check('the hits tell which part they reached', hits.every(e => SLOT_KEYS.includes(e.slot)));
}
{
  const { s, e } = duel();
  let moved = false;
  const events = run(s, 400, () => { if (!moved && e.state === 'telegraph' && e.stateT > G.telegraphTime - G.lockTime + 0.02) { moved = true; placeMech(s, s.mech.x, 300); } if (moved) e.cooldown = 99; });
  check('the aim is locked before the shot: whoever moves is missed', moved && count(events, 'SHOT') === 1 && count(events, 'MECH_HIT') === 0);
}
{
  const { s } = duel();
  placeMech(s, s.mech.x, 260); s.input.hoverPressed = true;
  const warn = run(s, 150).find(e => e.type === 'TELEGRAPH');
  check('it shoots at a flying mech too', warn && s.mech.y < s.grid.groundY - 100);
}

{ // it finishes what has lost its shield before it turns to another part
  const { s, e } = duel(), { slots } = s.mech, goes = new Set();
  slots.head.shield = 0;
  for (let i = 0; i < 40; i++) goes.add(choosePrey(s, e));
  check('it goes for the part without a shield, or for the chest', [...goes].sort().join() === 'chest,head');
  slots.head.broken = true; goes.clear();
  for (let i = 0; i < 40; i++) goes.add(choosePrey(s, e));
  check('and stays with the next one', goes.size === 2 && !goes.has('head'));
}

// --- Where it stands ---
{
  const near = duel(70), far = duel(900);
  run(near.s, 240, () => { near.e.cooldown = 99; }); run(far.s, 600, () => { far.e.cooldown = 99; });
  const gap = ({ s, e }) => Math.abs(e.x - s.mech.x);
  check('it backs off from a mech that is too close', gap(near) > G.hold * 0.7);
  check('and comes closer when it is too far', gap(far) < G.range + G.w);
}
{
  const { s } = duel(320, [block(17, 2, 9)]), before = solidCells(s);
  const early = run(s, 90);
  check('it does not shoot at once at a mech behind a wall', count(early, 'SHOT') === 0);
  const later = run(s, 480), first = later.find(e => e.type === 'BLAST');
  check('after a while it shoots the wall down', first && solidCells(s) < before);
}

// --- Its guns are its arms ---
{
  const kinds = lost => { const { s } = duel(320, [], lost), ev = run(s, 700); return [[...new Set(ev.filter(e => e.type === 'SHOT').map(e => e.kind))].join(), ev.filter(e => e.type === 'MECH_HIT')]; };
  check('without the gun arm only plasma is left', kinds(['leftArm'])[0] === 'bolt');
  check('without the coil only shells are left', kinds(['rightArm'])[0] === 'slug');
  const [none, hits] = kinds(['leftArm', 'rightArm']);
  check('without both it walks up and strikes', none === '' && hits.length > 0 && hits.every(e => e.by === 'crush'));
}
{
  const { s, e } = duel(120); s.dashStyle = 'boost';
  run(s, 400, () => { if (e.state === 'telegraph' && !s.input.dashPressed && e.stateT > 0.1) s.input.dashPressed = true; });
  check('a boost into its telegraph clashes it', e.parts.filter(p => p.broken).length >= 1);
}
{ // slow time does not carry the mech that far; what it gives is the time to jump over a shot that is already in the air
  const hits = dashes => {
    let shots = 0, n = 0;
    for (let seed = 1; seed <= 12; seed++) { // one fight says little: where the gun aims is drawn by lot
      const back = seedRandom(seed), { s } = duel(320); let left = 0;
      for (let i = 0; i < 900; i++) {
        s.hitStop = 0; s.input.up = --left > 0;
        const got = run(s, 1); n += count(got, 'MECH_HIT');
        if (count(got, 'SHOT')) { shots++; left = 24; s.input.dashPressed = dashes; }
      }
      back();
    }
    return { n, shots };
  };
  const jump = hits(false), slow = hits(true);
  if (process.env.SHOW) console.log('hits of its shots: jump', jump, 'with slow time', slow);
  check('slow time lets the mech jump over shots that would have hit', jump.n >= 8 && slow.n / slow.shots < jump.n / jump.shots * 0.4);
}

// --- What flies at the mech ---
function shotAt(height, { side = 1, before = () => {} } = {}) {
  const s = sandbox();
  run(s, 30); before(s); s.events.length = 0;
  spawnProjectile(s, 'slug', s.mech.x + side * 120, s.grid.groundY - height, side > 0 ? Math.PI : 0, {}, { hostile: true });
  return { s, hit: run(s, 40).find(e => e.type === 'MECH_HIT') };
}
check('a low shot hits a leg', shotAt(25).hit.slot.endsWith('Leg'));
check('one at the height of the gun hits the arm that holds it', shotAt(90).hit.slot === 'leftArm');
check('a high shot hits the head', shotAt(112).hit.slot === 'head');
check('a shot in the back hits the chest', shotAt(85, { side: -1 }).hit.slot === 'chest');
check('a part that is already broken does not stop the shot', shotAt(25, { before: s => { breakSlot(s, 'leftLeg'); breakSlot(s, 'rightLeg'); } }).hit.slot !== 'rightLeg');
check('the hit shoves the mech', shotAt(95).s.mech.x < sandbox().mech.x - 0.5);
{
  const s = sandbox();
  spawnFodder(s, s.mech.x + 80);
  spawnProjectile(s, 'slug', s.mech.x + 160, s.grid.groundY - 30, Math.PI, {}, { hostile: true });
  const events = run(s, 30);
  check('it flies through its own horde', count(events, 'HIT_ENEMY') === 0 && count(events, 'MECH_HIT') === 1 && s.enemies[0].parts.every(p => p.hp === p.maxHp));
  s.enemies.length = 0;
  spawnProjectile(s, 'shell', s.mech.x, s.grid.groundY - 60, 0);
  check('the shots of the mech do not hit itself', count(run(s, 20), 'MECH_HIT') === 0);
}

// --- The director ---
{
  const s = sandbox(), seen = [];
  sturdy(s); s.director.eliteTimer = 0;
  run(s, Math.ceil(DIRECTOR.eliteInterval * 60) + 2, () => { for (const e of s.enemies) if (e.kind === 'elite' && !seen.includes(e.id)) seen.push(e.id); });
  check('a mauler comes first, a gunner follows', seen.join() === 'mauler,gunner');
}
