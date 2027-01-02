// tests/strike.test.mjs - the plain blow every Core has on a key of its own (STRIKE in data/combos.js).
import { STRIKE } from '../src/data/combos.js';
import { CORES } from '../src/data/cores.js';
import { PARTS } from '../src/data/parts.js';
import { PROJECTILES } from '../src/data/projectiles.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { DT, breakSlot, check, count, run, sandbox, total } from './helpers.mjs';

await loadPartImages();
const ready = (core, lost = []) => { const s = sandbox([], core, { core }); lost.forEach(k => breakSlot(s, k)); s.input.mouseWorldX = s.mech.x + 300; s.input.mouseWorldY = s.mech.y - 55; run(s, 50); return s; };
const numb = e => { Object.assign(e, { state: 'recover', stateT: 0, cooldown: 99, vx: 0 }); e.gear.cooldown = 99; };
const foe = (s, d) => { spawnElite(s, s.mech.x + d); numb(s.enemies[0]); return s.enemies[0]; };
// Strikes `n` times at an elite that only stands there, at a distance, and returns what it has lost.
function hurt(s, d, n = 1) {
  const e = foe(s, d); e.parts.forEach(p => Object.assign(p, { shield: 1e5, maxShield: 1e5 }));
  const before = total(e), events = [];
  for (let i = 0; i < n; i++) { s.input.strikePressed = true; events.push(...run(s, 50, () => numb(e))); }
  return { lost: before - total(e), events, e };
}

for (const core in CORES) {
  const s = ready(core), { lost, events, e } = hurt(s, 75), hits = events.filter(q => q.type === 'HIT_ENEMY');
  check(`${core}: one press, one blow, one hit`, count(events, 'SWING') === 1 && hits.length === 1 && Math.abs(lost - STRIKE.damage) < 1e-6);
  check(`${core}: the hit is marked as a strike and says where it landed`, hits[0].strike && !hits[0].blade && Math.abs(hits[0].x - s.mech.x - 75) < e.w / 2 && hits[0].y > e.y - e.h && hits[0].y < e.y);
  check(`${core}: it does not reach far`, hurt(ready(core), 205).lost === 0);
  const t = ready(core), full = s2 => Object.values(s2.mech.slots).every(q => !(q.reload > 0));
  t.mech.slots.leftArm.reload = t.mech.slots.rightArm.reload = 3; t.mech.slots.rightArm.cd = 3; t.mech.body.drive.energy = 0;
  check(`${core}: with empty guns and no energy it still strikes`, !full(t) && hurt(t, 75).lost > 0);
  check(`${core}: with one arm left`, hurt(ready(core, ['leftArm']), 75).lost > 0 && hurt(ready(core, ['rightArm']), 75).lost > 0);
  check(`${core}: and with its shoulder when both are gone`, hurt(ready(core, ['leftArm', 'rightArm']), 75).lost > 0);
}
{ // weaker than anything that shoots, in reach and in damage over time
  const s = ready('duelist'), perSecond = hurt(s, 75, 6).lost / 5;
  const e = foe(ready('duelist'), 400); e.parts.forEach(p => Object.assign(p, { shield: 1e5, maxShield: 1e5 }));
  const guns = PARTS.filter(p => p.weapon && p.weapon.archetype === 'gun').map(({ weapon: w }) => { const q = PROJECTILES[w.rounds[0]]; return q.power / (w.interval || q.reload); });
  check('guns do at least twice as much', perSecond > 10 && perSecond * 2 < Math.min(...guns));
  check('the arms with a blade reach farther', PARTS.filter(p => p.weapon?.archetype === 'melee').every(p => p.weapon.reach > STRIKE.reach && p.weapon.damage > STRIKE.damage));
}
{ // a light knock
  const s = ready('gunslinger'), e = foe(s, 75), x = e.x; s.input.strikePressed = true; run(s, 60, () => { e.cooldown = 99; e.state = 'recover'; e.stateT = 0; });
  check('it pushes an elite back a little', e.x - x > 6 && e.x - x < 60);
  const q = ready('gunslinger'); spawnFodder(q, q.mech.x + 60); const f = q.enemies[0]; let kills = 0;
  for (let i = 0; i < 4; i++) { q.input.strikePressed = true; kills += count(run(q, 50), 'DEATH'); }
  check('a few blows finish fodder', kills === 1 || f.hp <= 0);
}
{ // it lands where the mech aims
  const at = dy => { const s = ready('gunslinger'), e = foe(s, 75); e.parts.forEach(p => Object.assign(p, { shield: 1e5, maxShield: 1e5 })); s.input.mouseWorldX = e.x; s.input.mouseWorldY = s.mech.y + dy; run(s, 30, () => numb(e)); s.input.strikePressed = true; const hit = run(s, 50, () => numb(e)).find(q => q.type === 'HIT_ENEMY'); return s.mech.y - hit.y; };
  check('aimed low it hits lower than aimed high', at(-20) < at(-90) - 8);
  check('aimed level it does not land over the head', at(-50) < 80);
}
{ // the other weapons
  const s = ready('gunslinger'); s.input.fireL = true; run(s, 60); s.input.strikePressed = true; run(s, 2);
  const during = run(s, 16); s.input.fireL = false;
  check('the arm that strikes does not shoot', during.filter(e => e.type === 'SHOT' && e.arm === 0).length === 0);
  const d = ready('duelist'); d.input.fireLPressed = true; run(d, 3); d.input.strikePressed = true; const both = run(d, 50).filter(e => e.type === 'SWING');
  check('a press during another blow waits for its turn', both.length === 0 || both.every(e => e.strike) && both.length === 1);
  const r = ready('duelist'); r.mech.gear.ready = true; hurt(r, 75);
  check('it does not spend a readied riposte', r.mech.gear.ready === true);
}
{ // the picture: a burst of sparks where it lands, more than a bullet makes
  const burst = strike => {
    const s = ready('duelist'), fx = createEffects(s, () => 2), at = { x: s.mech.x + 70, y: s.mech.y - 60 }, e = foe(s, 75); s.events.length = 0;
    updateEffects(fx, s, [{ type: 'HIT_ENEMY', ...at, kind: 'elite', enemy: e, part: 'chest', by: 'crush', dx: 1, dy: 0, blade: false, heavy: false, strike }], DT);
    return { n: fx.particles.list.length, flash: fx.flashes.length };
  };
  check('a strike throws sparks and a flash', burst(true).n >= burst(false).n + 12 && burst(true).flash >= 1);
}
