// tests/weapons.test.mjs - the cannon, the rocket salvo and what their hits do.
import { LAUNCHER, WEAPON_EFFECT } from '../src/data/kits.js';
import { PROJECTILES } from '../src/data/projectiles.js';
import { ENEMIES } from '../src/data/enemies.js';
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { block, check, count, run, sandbox, solidCells } from './helpers.mjs';

// The arm needs a moment to come up; then one trigger press.
function fire(trigger, layout = [], prepare = () => {}) {
  const s = sandbox(layout);
  prepare(s);
  run(s, 40, () => s.enemies.forEach(e => { e.cooldown = 99; }));
  s.input[trigger + 'Pressed'] = true;
  return s;
}
{
  const s = sandbox();
  s.input.fireLPressed = true;
  check('the cannon waits for the arm to aim', count(run(s, 5), 'SHOT') === 0);
  const aimed = fire('fireL');
  const events = run(aimed, 20);
  check('a short click fires one shell', count(events, 'SHOT') === 1 && events.find(e => e.type === 'SHOT').kind === 'shell');
  aimed.input.fireL = true;
  check('the cannon reloads for 1.05 s', count(run(aimed, Math.round((PROJECTILES.shell.reload + 1) * 60) - 21), 'SHOT') === 1);
}
{
  const s = fire('fireR');
  const shots = run(s, 60).filter(e => e.type === 'SHOT');
  check('the launcher fires a salvo of six', shots.length === LAUNCHER.salvo && shots.every((e, i) => e.kind === 'rocket' && (!i || e.y < shots[i - 1].y)));
  check('rockets start up and over the shoulder', shots[0].angle < -Math.PI / 4 && shots[0].angle > -Math.PI / 2);
}
{
  const s = fire('fireL', [], q => {
    spawnElite(q, q.mech.x + 300);
    q.input.mouseWorldX = q.enemies[0].x; q.input.mouseWorldY = q.enemies[0].y - 40;
  });
  const e = s.enemies[0];
  run(s, 25);
  const full = PROJECTILES.shell.power * WEAPON_EFFECT.direct * WEAPON_EFFECT.enemies, { armor, hp, parts } = ENEMIES.mauler;
  check('machine parts stop most of a shell', Math.abs(hp - e.hp - full * armor[parts.length]) < 1e-6);
  check('armor falls with every lost part', armor.length === parts.length + 1 && armor[0] === 1 && armor.every((a, i) => !i || a < armor[i - 1]));
  e.parts.forEach(p => { p.broken = true; });
  const before = e.hp;
  s.input.fireL = true;
  run(s, 70, () => { e.cooldown = 99; s.input.mouseWorldX = e.x; s.input.mouseWorldY = e.y - 40; });
  check('without parts it takes the full hit', before - e.hp > full * 0.99);
}
for (const d of [60, 120, 250]) {
  const s = fire('fireR', [], q => { spawnElite(q, q.mech.x + d); q.input.mouseWorldX = q.mech.x + d; q.input.mouseWorldY = q.mech.y - 42; });
  const e = s.enemies[0], hits = run(s, 150, () => Object.assign(e, { x: s.mech.x + d, y: s.grid.groundY, state: 'recover', stateT: 0, hp: 999 })).filter(v => v.type === 'HIT_ENEMY');
  check(`a salvo finds an elite ${d} px away`, hits.length >= 5);
}
{
  const s = fire('fireR', [], q => { spawnFodder(q, q.mech.x + 420); });
  s.input.mouseWorldX = s.enemies[0].x; s.input.mouseWorldY = s.enemies[0].y - 20;
  run(s, 120);
  check('rockets track an enemy near the cursor', s.kills === 1);
}
{
  const s = fire('fireL', [block(20, 4, 6)]);
  const before = solidCells(s);
  const events = run(s, 30);
  check('a shell blows a hole in a wall', count(events, 'BLAST') === 1 && before - solidCells(s) >= 4);
  check('blasts do not hurt their owner', Object.values(s.mech.slots).every(q => q.hp === q.maxHp));
}
{
  const s = sandbox(), x = s.mech.x;
  damageMechSlot(s, 'leftArm', 5, { x: -12000, y: 0 });
  run(s, 50);
  check('a heavy hit throws the mech back', s.mech.x < x - 8 && s.mech.grounded);
}
{
  const s = sandbox();
  Object.assign(s.input, { mouseWorldX: s.mech.x + 100, mouseWorldY: s.mech.y + 60, fireL: true, fireR: true });
  const events = run(s, 120);
  check('firing downward while standing does not fake landings', count(events, 'SHOT') > 5 && count(events, 'LAND') === 0);
}
