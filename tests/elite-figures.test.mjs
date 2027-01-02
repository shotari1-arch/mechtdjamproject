// tests/elite-figures.test.mjs - elites and drones are built from the same painted parts as the mechs and move on the same legs:
// they stand in their hit box, step, aim where the simulation shoots, swing what they hit with, lose parts, and fall before they burst.
import { ENEMIES } from '../src/data/enemies.js';
import { FALL } from '../src/data/gaits.js';
import { WEAPON_FIGURES } from '../src/data/weaponFigures.js';
import { placeElite } from '../src/render/eliteFigure.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { IMAGES, loadPartImages } from '../src/render/pixel/partImages.js';
import { PER_STREET, pxX, pxY } from '../src/render/space.js';
import { spawnElite } from '../src/sim/elites.js';
import { muzzle } from '../src/sim/gunner.js';
import { DT, breakPart, check, partOf, run, sandbox } from './helpers.mjs';

await loadPartImages();
const sturdy = s => { for (const k in s.mech.slots) s.mech.slots[k].shield = s.mech.slots[k].maxShield = 1e6; };
const show = (...a) => { if (process.env.SHOW) console.log(...a.map(v => (typeof v === 'number' ? +v.toFixed(2) : v))); };
function stage(id, far = 300, layout = []) {
  const s = sandbox(layout, 'duelist'), torn = []; run(s, 30); sturdy(s); spawnElite(s, s.mech.x + far, undefined, id);
  const e = s.enemies[0], fx = createEffects(s, () => 2, (enemy, part) => { torn.push(part); return null; });
  const play = (n, each) => { for (let i = 0; i < n; i++) { updateEffects(fx, s, run(s, 1), DT); if (each) each(i); } };
  play(1); const f = () => fx.elites.get(e), at = key => placeElite(f(), e).find(p => p.q.key.startsWith(key));
  return { s, e, fx, f, at, play, torn };
}
const ids = ['mauler', 'gunner'];
// How far a weapon reaches into the street [px], from the hands.
const deepest = ({ motion: { at, down }, spec, list }) => Math.max(...[0, 1].map(i => { const h = at[`arm${i}:hand`], q = list.find(p => p.key === (i ? 'arm1:cannon' : 'arm0:barrels')), tip = i || !q ? 0 : q.tip / spec.scale; return h.y - Math.sin(h.a) * tip - down.pose.ground; })) * spec.scale;
for (const id of ids) {
  const { s, e, f, at, play } = stage(id, 640), d = ENEMIES[id], parts = placeElite(f(), e);
  check(`${id}: painted parts only, finer than one texel a pixel`, parts.length > 11 && parts.every(p => IMAGES[p.q.id].scale > 2.5 && IMAGES[p.q.id].axis === 'forward'));
  check(`${id}: every part belongs to one it can lose`, parts.every(p => d.parts.some(q => q.id === p.q.part)) && d.parts.every(q => parts.some(p => p.q.part === q.id)));
  const top = Math.min(...parts.map(p => p.y)), feet = f().motion.feet.map(q => q.y * f().spec.scale), high = (pxY(e.y) - at('head').y) / PER_STREET;
  show(id, 'head joint', high, 'of', d.h, 'feet', ...feet.map(v => v - pxY(e.y)), 'top', top);
  check(`${id}: it stands in its hit box`, high > d.h * 0.62 && high < d.h * 1.02 && feet.every(v => Math.abs(v - pxY(e.y)) < 15));
  // it walks
  let slip = 0, lift = 0, low = 1e9, tall = -1e9, steps = 0; const last = [null, null];
  play(110, () => f().motion.stride.feet.forEach((q, i) => {
    if (q.mode === 'plant') { if (last[i] && last[i].mode === 'plant') slip = Math.max(slip, Math.abs(q.sole - last[i].sole)); else if (last[i]) steps++; }
    lift = Math.max(lift, q.lift); last[i] = { mode: q.mode, sole: q.sole }; const y = at('torso:hips').y; low = Math.min(low, y); tall = Math.max(tall, y);
  }));
  show(id, 'slip', slip, 'lift', lift, 'bob', tall - low, 'steps', steps, 'vx', e.vx);
  check(`${id}: it walks on its own feet`, steps >= 3 && slip < 0.5 && lift > 7 && tall - low > 1.5 && Math.abs(e.x - s.mech.x) < 600);
}
// --- The guns point and fire where the simulation does ---
for (const side of [1, -1]) {
  const { e, at, play } = stage('gunner', 300 * side), seen = { leftArm: 0, rightArm: 0 }; let worst = 0;
  play(400, () => { if (e.state !== 'telegraph' || e.stateT < 0.3) return; const m = muzzle(e), p = at(e.gun.part === 'leftArm' ? 'arm0:barrels' : 'arm1:cannon'), tip = p.q.tip, far = Math.hypot(p.x + p.side * Math.cos(p.angle) * tip - pxX(m.x), p.y - Math.sin(p.angle) * tip - pxY(m.y)); seen[e.gun.part]++; worst = Math.max(worst, far); });
  show('muzzle', side, worst, seen.leftArm, seen.rightArm);
  check(`gunner: both muzzles are where the shots come from, side ${side}`, seen.leftArm > 5 && seen.rightArm > 5 && worst < 7);
}
{
  const { e, at, play } = stage('gunner'), x = { rest: null, back: 0 }; let was = '';
  play(260, () => { if (e.state === 'attack' && e.gun.part === 'leftArm') { x.back = Math.max(x.back, (at('arm0:barrels').x - x.rest) * -e.facing); } else if (e.state === 'telegraph') x.rest = at('arm0:barrels').x; was = e.state; });
  show('kick', x.back); check('gunner: its gun kicks', x.back > 3);
}
// --- The maul ---
{
  const { e, f, play } = stage('mauler', 130), seen = {};
  play(300, () => { const key = (e.arm || '') + e.state; if (e.special) return; placeElite(f(), e); const k = f().spec.scale, p = f().motion.at[e.arm === 'rightArm' ? 'arm1:hand' : 'arm0:hand'], q = { x: (p.x * k - pxX(e.x)) * e.facing, y: p.y * k - pxY(e.y) }; const r = seen[key] || (seen[key] = { high: 0, far: -99, low: -999 }); r.high = Math.min(r.high, q.y); r.far = Math.max(r.far, q.x); r.low = Math.max(r.low, q.y); });
  show(JSON.stringify(seen));
  for (const arm of ['leftArm', 'rightArm']) { const up = seen[arm + 'telegraph'], hit = seen[arm + 'attack']; check(`mauler: the ${arm} goes up and comes down on the mech`, up && hit && up.high < -88 && hit.far > 30 && hit.low > up.high + 30); }
}
// --- What it loses ---
for (const id of ids) for (const part of ['leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'head']) {
  const { s, e, f, play, torn, fx } = stage(id); breakPart(s, e, part); play(2);
  const left = placeElite(f(), e);
  check(`${id}: without its ${part} nothing of it is drawn, all else is`, torn.includes(part) && !left.some(p => p.q.part === part) && ENEMIES[id].parts.every(q => q.id === part || left.some(p => p.q.part === q.id)));
  let puffs = 0; const { smoke } = f().damage.host; f().damage.host.smoke = (...a) => { puffs++; smoke(...a); }; play(60); check(`${id}: and the joint smokes`, puffs > 2 && fx.elites.has(e));
}
// --- Blows and its end ---
for (const id of ids) {
  const { s, e, fx, f, at, play, torn } = stage(id, 200); play(20); const rest = { a: at('torso:torso').angle, y: at('torso:torso').y };
  const was = s.enemies.length, figure = f();
  breakPart(s, e, 'chest'); play(1); check(`${id}: the simulation is done with it at once`, was === 1 && s.enemies.length === 0);
  const seen = []; play(75, i => { if (!torn.length) { const p = placeElite(figure, e).find(q => q.q.key === 'torso:torso'); seen.push({ t: i / 60, y: p.y - rest.y, a: p.angle, deep: deepest(figure), lower: placeElite(figure, e).filter(q => /^leg\d:(shin|foot)/.test(q.q.key)).every(q => q.y > pxY(e.y) - 34) }); } });
  const end = seen.at(-1); show(id, 'falls', end.t, end.y, end.a, torn.length);
  check(`${id}: it goes down on its face first, then it bursts`, end.t > 0.5 && end.t < 1.15 && end.y > 12 && end.a < -1 && end.lower && torn.length === 1 && torn[0] === undefined);
  show('deep', Math.max(...seen.map(q => q.deep))); check(`${id}: its arms lie on the street, not in it`, Math.max(...seen.map(q => q.deep)) < 3);
  check(`${id}: and nothing is kept of it`, !fx.elites.has(e) && fx.falls.length === 0 && FALL.blast > 1);
}
// --- Drones ---
check('a drone is made of painted parts', WEAPON_FIGURES.drone.length >= 2 && WEAPON_FIGURES.drone.every(p => IMAGES[p.id].axis === 'forward') && !IMAGES.drone);
{ // --- The marks over every kind of enemy ---
  const { drawEnemyMarks } = await import('../src/render/enemyFigures.js'), { spawnInitial } = await import('../src/sim/enemies.js');
  const s = sandbox([], 'duelist'); spawnInitial(s); for (const id of ids) spawnElite(s, s.mech.x + 300, undefined, id);
  const top = e => { const ys = [], g = { fillRect: (x, y) => ys.push(y) }; e.hp *= 0.6; for (const p of e.parts) { p.hp *= 0.6; p.shield = 0; } drawEnemyMarks(g, g, e, 0, -1e5, 1e5); return Math.max(...ys) - pxY(e.y - e.h); };
  check('fodder and elites both show what is left of them', s.enemies.some(e => e.kind !== 'elite') && s.enemies.every(e => top(e) < 0));
}
