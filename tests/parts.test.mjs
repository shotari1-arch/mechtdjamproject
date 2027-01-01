// tests/parts.test.mjs - the parts of the mech and of the elites follow the same rules: a shield, the armor below it,
// then the part is off and what it did is gone (DESIGN.md section 5).
import { ENEMIES } from '../src/data/enemies.js';
import { ENERGY } from '../src/data/kits.js';
import { buildStreet } from '../src/sim/buildings.js';
import { triggerClash } from '../src/sim/clash.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnInitial } from '../src/sim/enemies.js';
import { hurtEnemy } from '../src/sim/hurt.js';
import { SLOT_KEYS, damageMechSlot } from '../src/sim/mechHurt.js';
import { spawnProjectile } from '../src/sim/projectiles.js';
import { botPlayer, breakPart, breakSlot, check, count, partOf, run, sandbox, seedRandom, step } from './helpers.mjs';

const SET = 'chest,head,leftArm,leftLeg,rightArm,rightLeg', types = s => s.events.splice(0).map(e => e.type).join();
const meet = (id = 'mauler', d = 300) => { const s = sandbox(); run(s, 40); spawnElite(s, s.mech.x + d, undefined, id); const e = s.enemies[0]; e.cooldown = 99; return { s, e }; };

// --- One set of parts ---
check('the mech has the full set of parts', [...SLOT_KEYS].sort().join() === SET && Object.keys(sandbox().mech.slots).sort().join() === SET);
for (const id of ['mauler', 'gunner']) check(`the ${id} has the same set`, ENEMIES[id].parts.map(p => p.id).sort().join() === SET && ENEMIES[id].parts.filter(p => p.vital).map(p => p.id).join() === 'chest');

// --- A shield, then armor, then nothing ---
{
  const s = sandbox(), arm = s.mech.slots.leftArm;
  damageMechSlot(s, 'leftArm', 1);
  check('a hit on a shield stays in the shield', arm.shield === arm.maxShield - 1 && arm.hp === arm.maxHp && types(s) === 'MECH_HIT');
  damageMechSlot(s, 'leftArm', 9999);
  check('the hit that breaks the shield stops there', arm.shield === 0 && arm.hp === arm.maxHp && !arm.broken && types(s) === 'MECH_HIT,SHIELD_BROKEN');
  damageMechSlot(s, 'leftArm', 1);
  check('the next one reaches the armor', arm.hp === arm.maxHp - 1 && s.events[0].layer === 'armor' && types(s) === 'MECH_HIT');
  damageMechSlot(s, 'leftArm', 9999);
  check('without armor the part is off', arm.broken && types(s) === 'MECH_HIT,PART_BROKEN');
  const chest = s.mech.slots.chest;
  damageMechSlot(s, 'leftArm', 7);
  check('a lost part no longer stops a hit, the chest takes it', chest.shield === chest.maxShield - 7);
}
{
  const { s, e } = meet(), arm = partOf(e, 'leftArm'), hit = n => hurtEnemy(s, e, n, { by: 'shell', dx: 1, part: arm });
  s.events.length = 0;
  hit(1); check('a hit on the shield of an elite lights that part', s.events[0].layer === 'shield' && s.events[0].part === 'leftArm' && types(s) === 'PART_HIT');
  hit(9999); check('it breaks like a shield of the mech', arm.hp === arm.maxHp && types(s) === 'PART_HIT,SHIELD_BROKEN');
  hit(9999); check('and then the part comes off', arm.broken && types(s) === 'PART_HIT,PART_LOST' && e.hp === e.maxHp);
}
{
  const { s, e } = meet();
  for (const p of e.parts) if (!p.vital) breakPart(s, e, p.id);
  check('an elite without arms, legs and head is alive', count(run(s, 30), 'DEATH') === 0);
  breakPart(s, e, 'chest');
  check('a broken chest kills it', count(run(s, 1), 'DEATH') === 1);
}
{ // the shots of the mech, not only a clash, take parts
  const { s, e } = meet('mauler', 260), lost = [];
  for (let i = 0; i < 12 && e.hp > 0; i++) {
    spawnProjectile(s, 'shell', e.x - 60, e.y - 40, 0);
    lost.push(...run(s, 12, () => { e.cooldown = 99; }).filter(v => v.type === 'PART_LOST'));
  }
  check('shells shoot parts off an elite before it dies', lost.length >= 1 && e.parts.some(p => p.broken));
}
{
  const { s, e } = meet();
  triggerClash(s, e, 1, 720);
  check('a clash takes one part at once, shield and all', e.parts.filter(p => p.broken).length === 1 && e.hp > 0);
  check('never the chest', Array.from({ length: 30 }, () => { const q = meet(); triggerClash(q.s, q.e, 1, 720); return partOf(q.e, 'chest').broken; }).every(b => !b));
}

// --- Legs ---
{
  const { s, e } = meet('mauler', 600), d = ENEMIES.mauler;
  run(s, 30); const full = Math.abs(e.vx);
  breakPart(s, e, 'leftLeg'); run(s, 10); const half = Math.abs(e.vx), { h } = e;
  breakPart(s, e, 'rightLeg'); run(s, 10);
  check('an elite walks at half speed on one leg', full === d.speed && Math.abs(half / full - 0.5) < 1e-9 && h === d.h);
  check('without legs it lies where it is', e.vx === 0 && e.h < d.h);
}
// --- Arms of an elite ---
{
  const { s, e } = meet('mauler', 90), hits = () => { e.cooldown = 0; return run(s, 260, () => { e.gear.ready = false; for (const k of SLOT_KEYS) Object.assign(s.mech.slots[k], { shield: 1e6, maxShield: 1e6 }); }).filter(v => v.type === 'MECH_HIT').map(v => v.amount); };
  const both = new Set(hits()), d = ENEMIES.mauler;
  check('a mauler strikes with both arms in turn', d.melee.every(m => both.has(m.damage)));
  breakPart(s, e, 'leftArm');
  check('a lost arm takes its weapon with it', new Set(hits()).size === 1 && hits()[0] === d.melee.find(m => m.part === 'rightArm').damage);
  breakPart(s, e, 'rightArm');
  check('without arms it can only ram', hits().every(n => n === d.ramDamage));
}

// --- An unscripted fight: inputs alone, the normal director ---
{
  const lost = { mech: 0, elites: 0, duels: 0, lit: 0, bare: 0 };
  for (let seed = 1; seed <= 6; seed++) {
    const back = seedRandom(seed), s = sandbox(), bot = botPlayer();
    buildStreet(s); spawnInitial(s);
    for (let i = 0; i < 90 * 60 && !s.defeat; i++) {
      bot(s);
      for (const e of step(s)) {
        if (e.type === 'PART_BROKEN') lost.mech++;
        if (e.type === 'PART_LOST' && e.enemy.kind === 'elite') lost.elites++;
        if (e.type === 'DEATH' && e.kind === 'elite') lost.duels++;
        if (e.type === 'MECH_HIT' || (e.type === 'PART_HIT' && e.enemy.kind === 'elite')) lost[e.layer === 'shield' ? 'lit' : 'bare']++;
      }
      s.hitStop = 0;
    }
    back();
  }
  console.log('   per duel:', Object.entries(lost).map(([k, n]) => `${k} ${(n / lost.duels).toFixed(2)}`).join(', '), '| duels', lost.duels);
  check('a duel costs an elite parts before it dies', lost.duels >= 12 && lost.elites / lost.duels >= 1.5);
  check('and it costs the mech parts too', lost.mech / lost.duels >= 0.6);
  check('shields take hits many times before', lost.lit / lost.duels >= 5 && lost.bare > 0);
}
