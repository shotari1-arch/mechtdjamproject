// render/fx/eliteDamage.js - what the fight does to elites. Every one has a painted figure (fx.elites: enemy -> figure); hits mark its parts
// like those of the mech, what it loses leaves a burning joint, and when it is destroyed it goes down first and bursts on the street
// (fx.falls). Visual only.
import { ELITE_FALL } from '../../data/eliteFigures.js';
import { HULK } from '../../data/tuning.js';
import { PROJECTILES } from '../../data/projectiles.js';
import { createEliteFigure, placeElite, stepEliteFigure } from '../eliteFigure.js';
import { jolt, recoil } from '../pixel/gait.js';
import { SCALE } from '../pixel/palette.js';
import { pxX, pxY } from '../space.js';
import { DUST } from './clouds.js';
import { hostOf } from './mechDamage.js';
import { PartDamage, toLocal } from './partDamage.js';

const U = 1 / SCALE;
const JOINTS = { leftArm: 'arm0:shoulder', rightArm: 'arm1:', leftLeg: 'leg0:thigh', rightLeg: 'leg1:thigh', head: 'head:head' };

export function eliteOf(fx, e) {
  let f = fx.elites.get(e);
  if (!f) { fx.elites.set(e, f = createEliteFigure(e, fx.world)); f.damage = new PartDamage(hostOf(fx), 5 + e.seed * 100 | 0); f.hits = 0; }
  return f;
}
const thrown = (e, dx, k) => -Math.sign(dx || -e.facing) * e.facing * k; // back or forward, as it stands

// ev: PART_HIT. It is felt where it lands; armor takes a mark.
export function hitElite(fx, { enemy, part, layer, by, dx, dy, amount = 20 }) {
  const f = eliteOf(fx, enemy);
  jolt(f.motion.gait, thrown(enemy, dx, Math.min(1, 0.3 + amount / 50) * (layer === 'shield' ? 0.6 : 1)), part);
  if (layer === 'shield') return;
  const placed = placeElite(f, enemy), all = placed.filter(p => p.q.part === part), p = all[f.hits++ % all.length];
  if (p) f.damage.hit(by, placed, ...f.damage.facing(p, dx, dy, 0.8), dx, dy, { part: p, whole: true });
}
// It fires: the gun kicks and throws the trunk back. ev: SHOT with no arm of the mech behind it.
export function kickElite(fx, ev, enemies) {
  const e = enemies.find(q => q.kind === 'elite' && q.gun && q.state === 'attack' && q.stateT < 0.05 && Math.abs(q.x - ev.x) < 130);
  if (!e) return;
  const { gait } = eliteOf(fx, e).motion, k = Math.min(1, (PROJECTILES[ev.kind].momentum / 5600) ** 0.5);
  recoil(gait, e.gun.part === 'leftArm' ? 0 : 1, k); jolt(gait, 0.7 * k);
}
// A part is gone; its picture has been taken already. Returns the joint in body units.
export function loseElitePart(fx, { enemy, part, dx }) {
  const f = eliteOf(fx, enemy), placed = placeElite(f, enemy, part), joint = placed.find(p => p.q.key.startsWith(JOINTS[part])), stem = placed.find(p => p.q.key === (/Leg/.test(part) ? 'torso:hips' : 'torso:torso'));
  jolt(f.motion.gait, thrown(enemy, dx, 1), part); f.lost.add(part);
  if (!joint || !stem) return null;
  const [u, v] = toLocal(stem, joint.x, joint.y);
  f.damage.wounds.push({ key: stem.q.key, u, v, t: 0 });
  return [joint.x * U, joint.y * U];
}
// ev: DEATH. Returns whether it falls; else it has to burst now.
export function dropElite(fx, ev) {
  const f = fx.elites.get(ev.enemy);
  if (!f || ev.enemy.doomed) { // smashed into a wall: it bursts there
    fx.elites.delete(ev.enemy); return false; }
  jolt(f.motion.gait, thrown(ev.enemy, ev.dx, 1), 'head');
  fx.falls.push({ enemy: ev.enemy, figure: f, ev, worn: {} });
  return true;
}

// ev: HULK_HIT. The nearest part takes the mark. Returns the id of the part that comes off with this hit, or null.
export function hitFall(fx, ev) {
  const q = fx.falls.find(f => f.enemy === ev.enemy);
  if (!q) return null;
  const f = q.figure, placed = placeElite(f, ev.enemy), x = pxX(ev.x), y = pxY(ev.y), near = p => Math.hypot(p.x - x, p.y - y), p = placed.reduce((a, b) => (a && near(a) <= near(b) ? a : b), null);
  if (!p) return null;
  f.damage.hit(ev.by, placed, ...f.damage.facing(p, ev.dx, ev.dy, 0.8), ev.dx, ev.dy, { part: p, whole: true });
  const { part } = p.q; q.worn[part] = (q.worn[part] || 0) + ev.amount;
  return part !== 'chest' && q.worn[part] >= HULK.part ? part : null;
}
// It has burst.
export function endFall(fx, enemy) { fx.falls = fx.falls.filter(f => f.enemy !== enemy); fx.elites.delete(enemy); }

export function stepElites(fx, state, h) {
  const falling = new Set(fx.falls.map(q => q.enemy)), r = fx.clouds.rng;
  for (const e of state.enemies) if (e.kind === 'elite') { const f = eliteOf(fx, e); stepEliteFigure(f, e, h); tick(f, e, h); }
  for (const e of fx.elites.keys()) if (!falling.has(e) && !state.enemies.includes(e)) fx.elites.delete(e);
  for (const q of fx.falls) {
    const { figure: f, enemy: e } = q, { down } = f.motion;
    stepEliteFigure(f, e, h * ELITE_FALL.rate, true); tick(f, e, h);
    const at = f.motion.at['torso:torso'], k = f.spec.scale * U;
    if (f.motion.down.hits) { const x = at.x * k; fx.shake.add(0.16); for (let i = 0; i < 8; i++) fx.clouds.add(DUST, x + (r() - 0.5) * 60, f.motion.down.pose.ground * k - 5, (r() - 0.5) * 280, -20 - r() * 40, 8, 44, 0.5 + r() * 0.4, 0.36); }
    if (at && r() < 18 * h) { f.damage.host.spark((at.x + (r() - 0.5) * 30) * f.spec.scale, (at.y - r() * 40) * f.spec.scale, r() - 0.5, -1, 4, 220); f.damage.host.smoke(at.x * f.spec.scale, (at.y - 20) * f.spec.scale, 1); }
  }
}
// Where the trunk of an enemy that goes down is now, in game pixels, or null.
export function fallOf(fx, enemy) {
  const q = fx.falls.find(f => f.enemy === enemy), at = q && q.figure.motion.at['torso:torso'], k = q && q.figure.spec.scale;
  return at ? { x: at.x * k, y: at.y * k } : null;
}
const tick = (f, e, h) => f.damage.step(h, f.damage.wounds.length ? placeElite(f, e) : [], () => 0);
