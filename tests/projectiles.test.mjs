// tests/projectiles.test.mjs - every projectile type is data: what it does on impact and which damage it reports.
import { DAMAGE } from '../src/data/damage.js';
import { ENEMIES } from '../src/data/enemies.js';
import { WEAPON_EFFECT } from '../src/data/kits.js';
import { PROJECTILES } from '../src/data/projectiles.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { spawnProjectile } from '../src/sim/projectiles.js';
import { block, breakSlot, check, count, partOf, run, sandbox, solidCells, total } from './helpers.mjs';

check('every projectile names a known kind of damage', Object.values(PROJECTILES).every(p => DAMAGE[p.by]));
check('shell, rocket and plasma do different damage', new Set(['shell', 'rocket', 'plasma'].map(k => PROJECTILES[k].by)).size === 3);

// One projectile flies level into an elite (or whatever is there).
function shoot(kind, prepare, steps = 30, layout = []) {
  const s = sandbox(layout);
  prepare(s);
  spawnProjectile(s, kind, s.mech.x + 60, s.grid.groundY - 45, 0);
  return { s, events: run(s, steps, () => s.enemies.forEach(e => { e.cooldown = 99; })) };
}
const elite = s => spawnElite(s, s.mech.x + 200);
for (const kind in PROJECTILES) {
  const { s, events } = shoot(kind, elite), hit = events.find(e => e.type === 'HIT_ENEMY'), blast = events.find(e => e.type === 'BLAST');
  check(`${kind}: the events carry its type, damage, direction and target`, hit.by === PROJECTILES[kind].by && hit.dx > 0.5 && hit.enemy === s.enemies[0] && blast.kind === kind);
}
{
  const chest = e => { const p = partOf(e, 'chest'); return p.shield + p.hp; }, loss = kind => { const { s } = shoot(kind, elite, 14), d = ENEMIES.mauler.parts.find(p => p.vital); return d.shield + d.hp - chest(s.enemies[0]); }, direct = kind => PROJECTILES[kind].power * WEAPON_EFFECT.direct * WEAPON_EFFECT.enemies;
  check('plasma reaches the chest through the part it hits', loss('plasma') / direct('plasma') > 1.3 * loss('shell') / direct('shell'));
  const { s } = shoot('plasma', elite, 25), e = s.enemies[0], before = total(e);
  run(s, 30, () => { e.cooldown = 99; });
  check('plasma keeps burning', total(e) < before - 2);
  run(s, 300, () => { e.cooldown = 99; });
  const after = total(e);
  run(s, 60, () => { e.cooldown = 99; });
  check('but not forever', total(e) === after);
}
{
  const hole = kind => { const all = [block(20, 5, 8)], a = sandbox(all), n = solidCells(a), { s } = shoot(kind, () => {}, 60, all); return n - solidCells(s); };
  check('a shell opens a wall wider than plasma', hole('shell') > hole('plasma') && hole('plasma') >= 1);
}
for (const kind in PROJECTILES) {
  const { events } = shoot(kind, s => { spawnFodder(s, s.mech.x + 200); for (const p of s.enemies[0].parts) p.hp = p.vital ? 1 : p.hp; });
  const death = events.find(e => e.type === 'DEATH');
  check(`${kind}: a kill tells what killed`, death && death.by === PROJECTILES[kind].by && death.enemy && death.dx > 0);
}
{
  const s = sandbox();
  run(s, 40);
  s.input.ammoPressed = true;
  run(s, 1);
  check('the gun switches to plasma', s.mech.round === 'plasma' && !s.input.ammoPressed);
  s.input.fireLPressed = true;
  const shot = run(s, 20).find(e => e.type === 'SHOT');
  check('and fires it', shot && shot.kind === 'plasma');
  s.input.ammoPressed = true; run(s, 1);
  check('and back to shells', s.mech.round === 'shell');
  const t = sandbox(); run(t, 40); t.input.fireL = true; t.input.ammoPressed = true; const shots = run(t, 180);
  check('plasma reloads at its own pace', Math.abs(count(shots, 'SHOT') - Math.ceil(3 / PROJECTILES.plasma.reload)) <= 1);
}
{
  const s = sandbox();
  spawnElite(s, s.mech.x + 80);
  const hit = run(s, 200).find(e => e.type === 'MECH_HIT');
  check('a maul crushes', hit.by === 'crush' && hit.dx === -1);
  s.enemies.length = 0; s.events.length = 0;
  spawnFodder(s, s.mech.x + 20);
  check('a husk claws', run(s, 60).find(e => e.type === 'MECH_HIT').by === 'claw');
  breakSlot(s, 'rightArm', { by: 'plasma', dx: 1, dy: 0 });
  check('a broken part tells what broke it', s.events.find(e => e.type === 'PART_BROKEN').by === 'plasma');
}
// --- How an enemy dies: its last picture comes apart ---
{
  const { dissolve, shatter } = await import('../src/render/fx/gibs.js'), { seededRandom } = await import('../src/render/pixel/palette.js');
  const size = 40, px = new Uint32Array(size * size), own = new Uint8Array(size * size);
  for (let y = 5; y < 35; y++) for (let x = 12; x < 28; x++) { px[y * size + x] = 0xff445566; if (y < 12) own[y * size + x] = 2; }
  const snap = { px, own, size, ox: 100, oy: -40 }, solid = g => g.items[0].pixels.reduce((n, p) => n + (p ? 1 : 0), 0), gibs = (by, part) => shatter(snap, by, 1, 0, seededRandom(4), part);
  for (const by in DAMAGE) {
    const all = gibs(by);
    check(`${by}: the pieces add up to the enemy`, all.length === DAMAGE[by].gibs.pieces && all.reduce((n, g) => n + solid(g), 0) === 30 * 16);
  }
  check('a shell throws the pieces forward', gibs('shell').reduce((v, g) => v + g.vx, 0) > 0);
  const jaw = gibs('crush', 2);
  check('a lost machine part flies off alone', jaw.length === 1 && solid(jaw[0]) === 7 * 16);
  const [melting] = gibs('plasma'), before = solid(melting);
  dissolve(melting.items[0], 0.5, true);
  check('plasma dissolves it with a glowing edge', solid(melting) < before * 0.8 && solid(melting) > 0 && melting.items[0].glow.some(p => p));
  dissolve(melting.items[0], 1, true);
  check('until nothing is left', solid(melting) === 0);
}
