// tests/economy.test.mjs - scrap: what brings it in, what towers and repairs cost; the hangar and the pressure.
import { HANGAR, REPAIR, SCRAP, THREAT } from '../src/data/economy.js';
import { PADS, TOWERS, TOWER_RULES } from '../src/data/towers.js';
import { ENEMIES } from '../src/data/enemies.js';
import { DIRECTOR } from '../src/data/tuning.js';
import { SANDBOX, SANDBOX_LAYOUT } from '../src/data/waves.js';
import { buildTower, nextPrice, refundOf, repairAll, repairPart, repairPrice, repairWall, sellTower, upgradeTower, wallPrice } from '../src/sim/economy.js';
import { spawnFodder } from '../src/sim/fodder.js';
import { spawnElite } from '../src/sim/elites.js';
import { finish } from '../src/sim/hurt.js';
import { SLOT_KEYS } from '../src/sim/mechHurt.js';
import { breakSlot, check, count, placeMech, run, sandbox, step } from './helpers.mjs';

{ // Scrap comes from kills, whoever makes them.
  const s = sandbox();
  check('a run starts with scrap for at least two towers', s.scrap === SCRAP.start && s.scrap >= TOWERS.gun.price[0] + TOWERS.arc.price[0]);
  spawnFodder(s, 900); finish(s, s.enemies[0], { by: 'bullet' });
  const events = step(s), paid = events.find(e => e.type === 'SCRAP');
  check('a raider pays its bounty, and the picture hears of it', s.scrap === SCRAP.start + SCRAP.bounty.fodder && paid && paid.amount === SCRAP.bounty.fodder);
  spawnElite(s, 900, SANDBOX.groundY, 'mauler'); finish(s, s.enemies[0], { by: 'bullet' }); step(s);
  check('an elite pays more', s.scrap === SCRAP.start + SCRAP.bounty.fodder + SCRAP.bounty.elite);
}
{ // Towers are bought, improved and sold.
  const s = sandbox();
  check('a tower stands where it was bought', buildTower(s, 2, 'gun') && s.towers[2].type === 'gun' && s.towers[2].level === 0 && s.scrap === SCRAP.start - 100);
  check('a place holds one tower', !buildTower(s, 2, 'arc') && s.towers[2].type === 'gun');
  check('its next level has a price of its own', nextPrice(s.towers[2]) === TOWERS.gun.price[1]);
  check('a level costs scrap', upgradeTower(s, 2) && s.towers[2].level === 1 && s.scrap === SCRAP.start - 170);
  check('without the scrap nothing happens', !upgradeTower(s, 2) && !buildTower(s, 3, 'arc') && s.towers[3] === null && s.scrap === SCRAP.start - 170);
  s.scrap = 1000; upgradeTower(s, 2);
  check('the third level is the last', s.towers[2].level === 2 && nextPrice(s.towers[2]) === null && !upgradeTower(s, 2));
  const before = s.scrap, back = refundOf(s.towers[2]);
  check('selling returns a share of everything spent', back === Math.round(300 * TOWER_RULES.refund) && sellTower(s, 2) && s.towers[2] === null && s.scrap === before + back);
}
{ // The price of a repair grows with what is repaired.
  const s = sandbox(), { slots } = s.mech, { full, rebuild } = REPAIR;
  check('a whole mech costs nothing', repairPrice(s) === 0 && !repairAll(s));
  slots.chest.hp = slots.chest.maxHp / 2;
  check('half of the armor, half of the price', repairPrice(s, 'chest') === full.chest / 2);
  breakSlot(s, 'rightArm'); breakSlot(s, 'leftLeg');
  check('a lost part costs its armor and its rebuilding', repairPrice(s, 'rightArm') === full.rightArm + rebuild.rightArm);
  check('the whole bill is the sum of its parts', repairPrice(s) === full.chest / 2 + full.rightArm + rebuild.rightArm + full.leftLeg + rebuild.leftLeg);
  const had = s.scrap, bill = repairPrice(s), weapon = slots.rightArm.weapon;
  check('the repair takes exactly the bill', repairAll(s) && s.scrap === had - bill);
  check('every part is as new', SLOT_KEYS.every(k => !slots[k].broken && slots[k].hp === slots[k].maxHp && slots[k].shield === slots[k].maxShield));
  check('the arm holds its weapon again, the leg carries', slots.rightArm.weapon === weapon && s.mech.body.legs[0] && s.mech.body.legs[1]);
  check('the picture hears which parts are new', s.events.some(e => e.type === 'REPAIRED' && e.slots.includes('rightArm') && e.slots.includes('leftLeg')));
  const worst = SLOT_KEYS.reduce((n, k) => n + full[k] + rebuild[k], 0);
  check('the largest bill is about a minute of income', worst < 1.4 * (60 / DIRECTOR.fodderInterval * SCRAP.bounty.fodder + 60 / DIRECTOR.eliteInterval * SCRAP.bounty.elite));
}
{ // Too little scrap: as far as it goes, the legs first; a lost leg comes back in any case.
  const s = sandbox(), { slots } = s.mech;
  breakSlot(s, 'leftLeg'); breakSlot(s, 'rightLeg'); slots.chest.hp = 1; s.scrap = 0;
  repairAll(s);
  check('without scrap both legs still carry', s.mech.body.legs[0] && s.mech.body.legs[1] && !slots.leftLeg.broken && !slots.rightLeg.broken && s.scrap === 0);
  check('they have a share of their armor', slots.leftLeg.hp === slots.leftLeg.maxHp * REPAIR.spare && slots.chest.hp === 1);
  s.scrap = 10;
  repairAll(s);
  check('ten scrap buy ten scrap of armor, legs first', s.scrap === 0 && Math.abs(slots.leftLeg.hp / slots.leftLeg.maxHp - REPAIR.spare - 10 / REPAIR.full.leftLeg) < 1e-6 && slots.chest.hp === 1);
  breakSlot(s, 'head'); s.scrap = 3;
  check('a part that cannot be rebuilt stays off and costs nothing', !repairPart(s, 'head') && slots.head.broken && s.scrap === 3);
}
{ // The hangar: what gets in, and its end.
  const s = sandbox(); placeMech(s, 1500);
  spawnFodder(s, SANDBOX.hangarWidth - 20); const events = run(s, 40);
  check('a raider that gets in damages the hangar and pays nothing', count(events, 'REACH_BASE') === 1 && s.hangar.hp === HANGAR.hp - HANGAR.breach && s.scrap === SCRAP.start);
  const price = wallPrice(s);
  check('the gate is repaired for scrap', price === Math.ceil(HANGAR.breach * HANGAR.wall) && repairWall(s) && s.hangar.hp === HANGAR.hp && s.scrap === SCRAP.start - price);
  s.hangar.hp = HANGAR.breach; spawnFodder(s, SANDBOX.hangarWidth - 20);
  const last = run(s, 40);
  check('without a hangar the run is over, the mech stands', s.defeat === 'hangar' && count(last, 'HANGAR_LOST') === 1 && !s.mech.slots.chest.broken);
  check('the mech does not blow up for it', count(run(s, 240), 'MECH_BLAST') === 0);
}
{ // E at the gate.
  const s = sandbox(); placeMech(s, 150); s.input.hoverPressed = true;
  check('E at the gate opens the hangar', count(step(s), 'DOCKED') === 1);
  s.mech.slots.chest.shield = 0; s.input.hoverPressed = true; step(s);
  check('the shields come back for free', s.mech.slots.chest.shield === s.mech.slots.chest.maxShield);
  placeMech(s, 900); s.input.hoverPressed = true;
  check('not in the street', count(step(s), 'DOCKED') === 0);
}
{ // The pressure.
  const s = sandbox(); s.director.fodderTimer = s.director.eliteTimer = 0;
  const pause = time => { s.time = time; s.director.fodderTimer = 0; s.enemies.length = 0; step(s); return s.director.fodderTimer; };
  const first = pause(1), third = pause(THREAT.every * 2 + 1), last = pause(THREAT.every * (THREAT.top + 1)), far = pause(THREAT.every * (THREAT.top + 20));
  check('raiders come faster every minute', Math.abs(first / third - THREAT.rate ** 2) < 1e-6 && s.threat >= THREAT.top);
  check('up to a limit', last === far);
}
{ // The numbers of the towers hold together.
  const walk = ENEMIES.fodder.speed, hp = ENEMIES.fodder.parts.find(p => p.vital).hp, dps = l => l.damage / l.interval, { gun, arc, relay } = TOWERS;
  const kills = dps(gun.levels[0]) * 2 * gun.levels[0].reach / walk / hp;
  check('the first sentry kills one raider while it crosses, not two: ' + kills.toFixed(2), kills >= 1 && kills < 2);
  const spent = [100, 170, 300], yields = gun.levels.map((l, i) => dps(l) / spent[i]);
  check('every level yields about the same for its price: ' + yields.map(y => y.toFixed(3)), gun.price.reduce((a, b) => a + b) === 300 && Math.max(...yields) / Math.min(...yields) < 1.12);
  check('a coil does less than a sentry to one, more to three', dps(arc.levels[0]) < dps(gun.levels[0]) && 3 * dps(arc.levels[0]) > dps(gun.levels[0]));
  check('the second level costs less than a tower, the third more', [gun, arc, relay].every(t => t.price[1] < t.price[0] && t.price[2] > t.price[0]));
  const clear = PADS.every(p => SANDBOX_LAYOUT.every(b => p.x < b.col * 28 - 40 || p.x > (b.col + b.w) * 28 + 40));
  check('the towers float over the gaps, above the head of the mech', clear && PADS.every(p => p.y > 200));
}
