// render/eliteFigure.js - an elite as a painted machine: what it is made of (data/eliteFigures.js) and where its parts are. It moves like the
// mech (pixel/rigPose.js): its figure lives in the size of the mech, around the feet of the enemy, and is scaled down at the end.
// Only reads the enemy; no Canvas.
import { ELITE_BLOWS, ELITE_FIGURES } from '../data/eliteFigures.js';
import { ENEMIES } from '../data/enemies.js';
import { BODY_HEIGHT, UNIT } from '../data/kits.js';
import { canShoot, muzzle } from '../sim/gunner.js';
import { createMotion, poseRig, pointOf, stepMotion } from './pixel/rigPose.js';
import { partList } from './pixel/mechFigure.js';
import { SCALE, clamp, lerp } from './pixel/palette.js';
import { sizedPart } from './pixel/partImages.js';
import { pxX, pxY, unitX, unitY } from './space.js';

const FLOATS = 4, LOOSE = 0.35, LOW = 0.3; // [units] this far over the ground it is in the air; a gun that waits follows the aim by this share and points down [rad]
const ease = (r, h) => 1 - Math.exp(-r * h), smooth = t => t * t * (3 - 2 * t), alive = (e, id) => !e.parts.find(p => p.id === id).broken;

// The parts in drawing order: { id, key, group, part: of the enemy, grip: [x, y] it sits at, tip }.
function listOf(spec) {
  const list = [], put = (id, key, o = {}) => list.push({ id: sizedPart(id, spec.scale * (o.grow || 1)), key, group: key.split(':')[0], far: o.far, part: Object.keys(spec.owns).find(k => spec.owns[k].test(key)), tip: (o.tip || 0) * (o.grow || 1) * spec.scale, own: !!o.key });
  const add = on => { for (const o of spec.add) if (o.on === on) { put(o.id, o.key, o); add(o.key); } };
  add('');
  for (const q of partList(spec.frame, null, null)) if (!spec.without.includes(q.key)) { put(q.id, q.key, q); add(q.key); }
  return list;
}

// world: see sim/mechWorld.js.
export function createEliteFigure(e, world) {
  const spec = ELITE_FIGURES[e.id], k = spec.scale, none = { lean: 0, twist: 0, sink: 0, wide: 0, reach: 0, power: 0, arm: 0, angle: 0 };
  const body = {
    x: 0, groundY: 0, H: BODY_HEIGHT, facing: e.facing, moveV: 0, pushV: 0, vy: 0, phase: 0, phaseName: 'stand', base: 'ground', clocked: false, legs: [true, true], gait: { T: 0.7 }, orders: { move: 0 }, time: 0,
    kit: { walk: ENEMIES[e.id].speed / UNIT / k / BODY_HEIGHT, parts: { thrusters: { bulk: 1 } } }, world: { surface: (x, top) => world.surface(x * k, top * k) / k, solid: () => null },
    drive: { swing: none, dash: null, commit: null, feetY: 0, aimAngle: 0, cannonCd: 0, plumeX: 0, plumeY: 1, power: 0, kick: 0, hatch: 0, slide: 0 }, pose: { pelvis: { x: 0, y: 0 } },
  };
  const f = { spec, list: listOf(spec), motion: createMotion(spec.frame, null, null), body, lost: new Set(e.parts.filter(p => p.broken).map(p => p.id)), ready: { leftArm: 0, rightArm: 0 }, blow: 0, power: 0 };
  f.motion.reaches = ['leftArm', 'rightArm'].map(id => (spec.guns && id === 'leftArm' ? spec.add.find(o => o.key === spec.guns[id]).tip : 0));
  follow(f, e, 0);
  return f;
}

const localAim = e => (e.aim === undefined ? 0.1 : Math.atan2(Math.sin(e.aim), Math.cos(e.aim) * (e.facing < 0 ? -1 : 1)));

// The blow it is in: wound up while it announces it, then down on the mech, then back.
function strike(f, e, h) {
  const d = ENEMIES[e.id], { swing } = f.body.drive, shoots = canShoot(e), busy = !shoots && (e.state === 'telegraph' || e.state === 'attack' || (e.state === 'recover' && f.power > 0));
  if (!busy) { f.power = Math.max(0, f.power - h * 5); swing.power = smooth(f.power); for (const k of ['lean', 'twist', 'sink', 'wide', 'reach']) swing[k] *= 1 - ease(9, h); f.body.drive.commit = null; return; }
  const { up, down } = ELITE_BLOWS[e.arm || 'ram'], at = clamp(e.stateT, 0, 9);
  const u = e.state === 'telegraph' ? 0 : e.state === 'attack' ? clamp(at / d.attackTime * 1.7, 0, 1) ** 1.6 : 1, back = e.state === 'recover' ? smooth(clamp(at / d.recoverTime, 0, 1)) : 0;
  f.power = e.state === 'recover' ? Math.max(0.01, 1 - back) : Math.min(1, f.power + h * 9); swing.power = smooth(f.power); swing.arm = e.arm === 'rightArm' ? 1 : 0;
  const pull = e.state === 'telegraph' ? ease(11, h) : 1;
  for (const k of ['lean', 'twist', 'sink', 'wide', 'reach']) swing[k] += (lerp(up[k], down[k], u) * (1 - back) - swing[k]) * pull;
  swing.angle = lerp(up.angle, down.angle, u); f.body.drive.commit = e.state === 'attack' && e.vx ? { v: e.vx } : null;
}

// Where the enemy is now, as a body of the size of the mech.
function follow(f, e, h) {
  const { body, spec: { scale: k, stride } } = f, { drive } = body, x = unitX(e.x) / k, feet = unitY(e.y) / k, half = e.w * 0.45 / UNIT / k, was = body.phaseName;
  const ground = Math.min(...[-half, 0, half].map(d => body.world.surface(x + d, feet - 20))), air = ground - feet > FLOATS || e.vy < 0;
  Object.assign(body, { x, facing: e.facing < 0 ? -1 : 1, moveV: e.vx / UNIT / k, vy: -e.vy / UNIT / k, groundY: air ? ground : feet, phaseName: air ? 'air' : 'stand', base: air ? 'jump' : 'ground' });
  if (was === 'air' && !air) body.vy = 0;
  drive.feetY = feet; body.time += h; body.legs = [alive(e, 'leftLeg'), alive(e, 'rightLeg')]; body.orders.move = Math.sign(body.moveV); body.pose.pelvis.x = x; body.pose.pelvis.y = feet - 60;
  const v = Math.abs(body.moveV) * SCALE;
  body.clocked = !air && v > 12 && e.state === 'hunt'; body.gait.T = clamp(stride / Math.max(1, v), 0.5, 1.3);
  if (body.clocked) body.phase = (body.phase + h / body.gait.T) % 1;
  drive.aimAngle = canShoot(e) ? clamp(localAim(e), -0.9, 0.7) : 0.05;
}

// One fixed step. fallen: it is destroyed and goes down.
export function stepEliteFigure(f, e, h, fallen = false) {
  if (fallen) { f.body.base = 'wreck'; f.body.pose.pelvis.y = (f.motion.hips ? f.motion.hips.y / SCALE : f.body.drive.feetY - 60); stepMotion(f.motion, f.body, h); return; }
  follow(f, e, h); strike(f, e, h); f.motion.alert = canShoot(e) || e.state === 'telegraph' || e.state === 'attack';
  for (const id in f.ready) f.ready[id] += ((e.gun && e.gun.part === id && (e.state === 'telegraph' || e.state === 'attack') ? 1 : 0) - f.ready[id]) * ease(f.spec.guns ? 12 : 1, h);
  stepMotion(f.motion, f.body, h);
}

// A gun points where the simulation aims it, and its muzzle is where the shot leaves it. Returns { x, y, a } of its grip, in the size of the mech.
function gunAt(f, e, id, key, side) {
  const shot = ENEMIES[e.id].shots.find(q => q.part === id), { scale: k } = f.spec, { gait } = f.motion, w = smooth(clamp(f.ready[id], 0, 1)), aim = localAim(e), a = lerp(aim * LOOSE + LOW, aim, w), piece = f.list.find(q => q.key === key);
  const from = muzzle({ ...e, gun: shot, aim: e.facing < 0 ? Math.PI - a : a }), kick = Math.max(0, gait.kicks[id === 'leftArm' ? 0 : 1].x) * 13, far = piece.tip / k + kick, bob = (gait.down - 7) * (1 - w * 0.8);
  return { x: pxX(from.x) / k - side * Math.cos(a) * far, y: pxY(from.y) / k - Math.sin(a) * far + bob, a: -a };
}

// Every part that is left, in drawing order: [{ q, x, y, angle, side }] in game pixels. lost: a part drawn although it is gone.
export function placeElite(f, e, lost = null) {
  const { motion, body, spec } = f, { scale: k, guns } = spec, side = body.facing, at = poseRig(motion, body.pose, body, side), down = body.base === 'wreck', own = {};
  if (guns && !down) { // the arm reaches for its gun, the other gun stands on its own mount
    if (canAim(e, 'leftArm', lost)) {
      const g = gunAt(f, e, 'leftArm', guns.leftArm, side), arm = motion.fit.arms[0], grip = motion.fit.drum || [39.4, 37.3], turn = g.a - Math.atan2(-arm.fore[1], arm.fore[0]), S = at['arm0:shoulder'];
      const o = pointOf({ x: 0, y: 0, a: turn }, grip, side), E = { x: g.x - o.x, y: g.y - o.y }, up = Math.atan2(-(E.y - S.y), side * (E.x - S.x)) - Math.atan2(-arm.upper[1], arm.upper[0]);
      at['arm0:forearm'] = { ...E, a: turn }; at['arm0:shoulder'] = { ...S, a: up }; own[guns.leftArm] = g;
    }
    if (canAim(e, 'rightArm', lost)) { const g = gunAt(f, e, 'rightArm', guns.rightArm, side); own[guns.rightArm] = f.cannon = g; own['arm1:mount'] = f.mount = { x: g.x - side * 6, y: g.y + 4, a: at['torso:torso'].a + 0.2 }; }
  } else if (guns && f.cannon) { const t = at['torso:torso'], p = pointOf(t, [-8, -58], side); own[guns.rightArm] = { ...p, a: t.a + 0.3 }; own['arm1:mount'] = { ...p, a: t.a }; }
  const out = [];
  for (const q of f.list) {
    if (f.lost.has(q.part) && q.part !== lost) continue;
    const p = own[q.key] || at[q.key] || at[q.group + ':hand'];
    if (p) out.push({ q, side, x: p.x * k, y: p.y * k, angle: p.a });
  }
  return out;
}
const canAim = (e, id, lost) => id === lost || alive(e, id);
