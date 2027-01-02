// tests/towers.test.mjs - the floating towers, the energy line to them and the carrier.
import { CARRIER } from '../src/data/economy.js';
import { LINE, PADS, TOWERS, TOWER_RULES } from '../src/data/towers.js';
import { ENEMIES } from '../src/data/enemies.js';
import { SANDBOX, SANDBOX_LAYOUT } from '../src/data/waves.js';
import { buildTower } from '../src/sim/economy.js';
import { spawnFodder } from '../src/sim/fodder.js';
import { spawnElite } from '../src/sim/elites.js';
import { createGrid } from '../src/sim/buildings.js';
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { setupTraining } from '../src/sim/training.js';
import { check, count, DT, placeMech, run, sandbox, solidCells, step, total } from './helpers.mjs';

const field = (pad, type, level = 0) => { const s = sandbox(); s.scrap = 9999; buildTower(s, pad, type); s.towers[pad].level = level; placeMech(s, 400); return s; };
const hold = s => { s.input.line = s.input.linePressed = true; };

{ // The sentry.
  const s = field(3, 'gun'), x = PADS[3].x; spawnFodder(s, x + 600); spawnFodder(s, x + 150);
  const [far, near] = s.enemies, events = run(s, 60);
  check('a sentry shoots at what is in its reach', count(events, 'TOWER_SHOT') >= 2 && total(near) < total(far));
  check('it pays like any kill', (run(s, 900), s.kills >= 1 && s.scrap > 9999 - 100));
  const quiet = field(3, 'gun'); spawnFodder(quiet, x + 700);
  check('it is silent without a target', count(run(quiet, 60), 'TOWER_SHOT') === 0);
}
{ // One raider does not get past a sentry; five at once do.
  const s = field(3, 'gun'); spawnFodder(s, PADS[3].x + 300); run(s, 900);
  check('one raider falls to it', s.kills === 1);
  const many = field(3, 'gun'); for (let i = 0; i < 5; i++) spawnFodder(many, PADS[3].x + 300 + i * 12); run(many, 900);
  check('a group gets through: ' + many.kills, many.kills < 4 && many.enemies.length > 1);
}
{ // The Core of the mech does not live on what the towers do.
  const s = sandbox([], 'gunslinger', { core: 'gunslinger' }); s.scrap = 9999; buildTower(s, 5, 'gun'); placeMech(s, 400); spawnFodder(s, PADS[5].x + 60); run(s, 600);
  check('a kill of a tower does not trigger the passive of the mech', s.kills === 1 && s.mech.gear.boosts.length === 0);
}
{ // Raiders first, elites for half.
  const s = field(3, 'gun'), x = PADS[3].x; spawnElite(s, x + 40, SANDBOX.groundY, 'mauler'); spawnFodder(s, x + 200);
  const [elite, raider] = s.enemies, full = total(elite);
  run(s, 30);
  check('the raider comes first', total(raider) < ENEMIES.fodder.parts.reduce((n, p) => n + p.hp, 0) && total(elite) === full);
  const t = field(3, 'gun'); spawnElite(t, x + 40, SANDBOX.groundY, 'mauler'); const e = t.enemies[0], had = total(e), shots = count(run(t, 60), 'TOWER_SHOT');
  check('an elite takes its share of the damage only', shots > 0 && Math.abs(had - total(e) - shots * TOWERS.gun.levels[0].damage * TOWER_RULES.eliteShare) < 0.01);
}
{ // The coil: several at once, and they slow down.
  const s = field(3, 'arc'), x = PADS[3].x; for (let i = 0; i < 5; i++) spawnFodder(s, x - 60 + i * 40);
  const spent = s.enemies.map(total), events = run(s, 2), shot = events.find(e => e.type === 'TOWER_ARC'), hit = s.enemies.filter((e, i) => total(e) < spent[i]);
  check('a coil strikes three at once', shot && shot.points.length === 3 && hit.length === 3);
  const free = s.enemies.find(e => !hit.includes(e)), [a, b] = [hit[0].x, free.x];
  run(s, 30);
  check('who was struck is slower', (a - hit[0].x) < (b - free.x) * 0.7);
}
{ // The relay serves the mech.
  const heal = pad => { const s = sandbox(); s.scrap = 9999; if (pad != null) buildTower(s, pad, 'relay'); placeMech(s, PADS[3].x); s.mech.slots.chest.shield = 1; s.mech.slots.chest.calm = 0; s.mech.body.drive.energy = 10; s.mech.body.drive.regenDelay = 9; let n = 0; while (s.mech.slots.chest.shield <= 1 && n < 900) { step(s); n++; } return [n * DT, s]; };
  const [alone] = heal(null), [served] = heal(3), [away] = heal(0);
  check(`under a relay the shields come back sooner: ${served.toFixed(1)} s, not ${alone.toFixed(1)} s`, served < alone * 0.6 && Math.abs(away - alone) < 0.1);
  const charge = type => { const s = sandbox(); s.scrap = 9999; buildTower(s, 3, type); placeMech(s, PADS[3].x); s.mech.body.drive.energy = 10; s.mech.body.drive.regenDelay = 9; run(s, 60); return s.mech.body.drive.energy; };
  check('and the energy too', charge('relay') > charge('gun') + 10);
}
{ // The energy line.
  const s = field(3, 'gun'), pad = PADS[3]; placeMech(s, pad.x - 300); s.input.mouseWorldX = pad.x; s.input.mouseWorldY = SANDBOX.groundY - pad.y;
  const energy = s.mech.body.drive.energy; hold(s);
  const first = step(s);
  check('a held key fastens the line', count(first, 'LINE') === 1 && s.mech.line && s.mech.line.pad === 3 && s.mech.body.drive.energy <= energy - LINE.cost + 1);
  run(s, 90);
  check('it hauls the mech under the tower', Math.abs(s.mech.x - pad.x) < 12 && Math.abs((SANDBOX.groundY - s.mech.y + s.mech.h) - (pad.y - LINE.hang)) < 14);
  const y = s.mech.y; run(s, 60);
  check('and holds it there', Math.abs(s.mech.y - y) < 6 && !s.mech.grounded);
  s.input.line = false; run(s, 90);
  check('let go, and it falls', !s.mech.line && s.mech.grounded);
}
{ // It keeps its speed.
  const s = field(3, 'gun'), pad = PADS[3]; placeMech(s, pad.x - 400); s.input.mouseWorldX = pad.x; s.input.mouseWorldY = 300; hold(s); run(s, 24);
  s.input.line = false; const v = s.mech.vx; run(s, 6);
  check('let go on the way, it flies on: ' + Math.round(v), v > 350 && s.mech.vx > v * 0.7);
}
{ // Which tower, and when none.
  const s = field(3, 'gun'); buildTower(s, 2, 'gun'); placeMech(s, (PADS[2].x + PADS[3].x) / 2);
  const pick = x => { s.input.mouseWorldX = x; s.input.mouseWorldY = 400; s.mech.line = null; s.input.line = false; step(s); return s.lineGoal; };
  check('the line goes to the tower at the aim', pick(3000) === 3 && pick(0) === 2);
  const t = field(6, 'gun'); hold(t);
  check('out of range there is no line', count(step(t), 'LINE') === 0 && !t.mech.line);
  const empty = sandbox(); placeMech(empty, PADS[3].x - 100); hold(empty);
  check('an empty place holds nothing', count(step(empty), 'LINE') === 0);
  const dry = field(3, 'gun'); placeMech(dry, PADS[3].x - 100); dry.mech.body.drive.energy = LINE.cost - 2; hold(dry);
  check('without energy there is no line', count(step(dry), 'LINE') === 0);
}
for (const [from, to] of [[3, 4], [4, 3], [1, 2], [6, 5]]) { // over whatever stands between two places
  const s = field(to, 'gun'); buildTower(s, from, 'gun'); s.grid = createGrid(SANDBOX.worldWidth, SANDBOX.groundY, SANDBOX_LAYOUT);
  const cells = solidCells(s); placeMech(s, PADS[from].x); s.input.mouseWorldX = PADS[to].x; s.input.mouseWorldY = SANDBOX.groundY - PADS[to].y; hold(s);
  let n = 0; while (Math.abs(s.mech.x - PADS[to].x) > 20 && n++ < 300) step(s);
  check(`from ${PADS[from].name} to ${PADS[to].name} in ${(n * DT).toFixed(1)} s, and the houses stand`, n < 180 && solidCells(s) === cells);
}
{ // The carrier.
  const s = sandbox(); placeMech(s, 1500); s.input.callPressed = true;
  check('the call brings the carrier', count(step(s), 'CARRIER_CALLED') === 1 && s.carrier);
  const events = run(s, Math.ceil((CARRIER.arrive + CARRIER.lift + 0.2) * 60));
  check('it takes the mech to the hangar, which opens', count(events, 'CARRIER_HOME') === 1 && count(events, 'DOCKED') === 1 && s.mech.x < 200 && s.mech.grounded);
  s.input.callPressed = true;
  check('then it needs a while', count(step(s), 'CARRIER_CALLED') === 0 && s.carrierWait > CARRIER.cooldown - 2);
}
{ // What drives it away.
  const call = (layer, x = 1500) => { const s = sandbox(); placeMech(s, x); s.input.callPressed = true; run(s, 30); if (layer === 'armor') s.mech.slots.chest.shield = 0; damageMechSlot(s, 'chest', 5); return [s, run(s, 200)]; };
  const [hurt, a] = call('armor'), [safe, b] = call('shield');
  check('damage to the armor drives it away', count(a, 'CARRIER_GONE') === 1 && count(a, 'DOCKED') === 0 && hurt.mech.x > 1000 && hurt.carrierWait <= CARRIER.retry);
  check('a hit on a shield does not', count(b, 'DOCKED') === 1 && safe.mech.x < 200);
}
{ // It comes for a mech without legs as well, and the training has none of this.
  const s = sandbox(); placeMech(s, 1500); for (const k of ['leftLeg', 'rightLeg']) for (let i = 0; i < 2; i++) damageMechSlot(s, k, 999);
  s.input.callPressed = true;
  check('a mech without legs is fetched too', count(run(s, 240), 'DOCKED') === 1);
  const t = sandbox(); setupTraining(t, {}); t.input.callPressed = t.input.hoverPressed = true; hold(t);
  check('no carrier in the training', count(run(t, 30), 'CARRIER_CALLED') === 0);
}
