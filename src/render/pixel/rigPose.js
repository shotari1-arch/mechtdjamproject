// render/pixel/rigPose.js - moves a painted machine. The simulation says where it is, how fast, where it aims and what it is
// doing; the steps come from stride.js, the weight from gait.js, its end from collapse.js, lengths and joints from the picture
// (rigFit.js). Game pixels. Only reads the body; no Canvas.
import { STRIDE } from '../../data/gaits.js';
import { HANDLING } from '../../data/kits.js';
import { groundAt } from '../../sim/body/ground.js';
import { solveTwoBone } from '../../sim/body/ik.js';
import { createCollapse, stepCollapse, tipOver } from './collapse.js';
import { createGait, stepGait } from './gait.js';
import { SCALE, clamp, lerp } from './palette.js';
import { fitOf, grip, pt } from './rigFit.js';
import { createStance, stepStance, towards } from './stance.js';
import { createStride, hipsOver, reachOf, stepStride } from './stride.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), lift = a => wrap(a - 0.7) + 0.7 /* a hanging arm goes up the front */, dirOf = v => Math.atan2(-v[1], v[0]), smooth = t => t * t * (3 - 2 * t);
const ALERT = 1.4, RELOAD_TILT = 0.55; // [s] the weapon stays up after a shot; [rad] it points up while it reloads
const SWAY = 0.9, PULL = 14, CLIMB = 0.34, TWIST = 0.15; // share of its swing that an arm on guard keeps; how far a blow or a kick moves the forearm along itself [game px]; [rad] a kick throws the muzzle up; share of the twist that moves the shoulders
const SEAT = 15, LIMP = 9, LUNGE = 60; // [px/rad] the hips go with the lean of a blow; [px] the hips over the street without legs; they dip over a leg that is gone

// Where a point of a part lies after the part turned: at { x, y, a }, v in the painted pose.
export const pointOf = (at, v, side) => { const c = Math.cos(at.a), s = Math.sin(at.a); return { x: at.x + side * (v[0] * c + v[1] * s), y: at.y - v[0] * s + v[1] * c }; };

// What a figure remembers from step to step. alert: an enemy is near, reloading: the weapon of the left arm is; both set from outside.
// used, charging: the weapon of the right arm goes off now, or is not ready again.
// act: 1 when the right arm has just been used, way: how (see `from` in data/parts.js), spin: turns of the barrels, beam: one is burning.
// hips: where they are, drop: how far they come down to a foot they would not reach, down: see collapse.js. feet: the ends of the legs as drawn.
export function createMotion(frame, leftArm, rightArm) {
  return { fit: fitOf(frame), pike: leftArm === 'pike', ...grip(frame, leftArm, rightArm), t: 0, act: 0, way: '', kick1: 0, spin: [0, 0], beam: false, tip1: pt([0, 0]), stride: createStride(), gait: createGait(), stance: createStance(), used: false, charging: false, hips: null, drop: 0, down: null, lead: 0, ready: 0, shot: 9, muzzle: 0, reload: 0, lastCd: 0, lastV: 0, tails: [{ a: -0.2, v: 0 }, { a: -0.2, v: 0 }], alert: false, reloading: false, at: {}, feet: [pt([0, 0]), pt([0, 0])], tip: pt([0, 0]), aim: 0 };
}
export function remountMotion(motion, frame, leftArm, rightArm) { motion.fit = fitOf(frame); motion.pike = leftArm === 'pike'; Object.assign(motion, grip(frame, leftArm, rightArm)); motion.at = {}; motion.stride = createStride(); }

// The body of the mech as the stride wants it.
function moverOf(m, body) {
  const d = body.drive, side = body.facing >= 0 ? 1 : -1, air = body.phaseName === 'air', full = body.kit.walk * body.H * SCALE, pace = Math.abs(body.moveV) * SCALE / full, base = body.groundY * SCALE;
  return {
    x: body.x * SCALE, side, v: (body.moveV + body.pushV) * SCALE, vy: body.vy * SCALE, full, pace, base, feetY: air ? d.feetY * SCALE : base, ground: x => groundAt(body, x / SCALE) * SCALE,
    phase: body.clocked && !air && pace > 0.04 ? body.phase : null, period: body.gait.T, legs: body.legs, air, dash: d.dash ? d.dash.dir * side : 0, skims: !air && !d.commit && !d.dash && pace > HANDLING.slideAbove && m.gait.land < 0.25 && !m.gait.fallV, brake: body.orders.move * body.moveV <= 0, lands: m.gait.fallV > 0 || m.gait.land > 0.3,
    lead: m.lead, wide: d.swing.wide, hurry: clamp(d.swing.power * 3 + Math.abs(body.pushV) / 200, 0, 1.6), fights: d.swing.power > 0.05 || !!d.commit, sinks: 13, lunge: d.commit ? Math.sign(d.commit.v) * side : 0,
  };
}
const hipAt = (m, i) => [m.fit.legs[i].hip[0] * lerp(1, STRIDE.hips, m.stride.active) + m.gait.turn * (i ? -0.5 : 0.5), m.fit.legs[i].hip[1] + m.gait.roll * (i ? 1 : -1)];

// One fixed step of everything the machine does on its own.
export function stepMotion(m, body, h) {
  const { fit, stride, gait } = m, d = body.drive, side = body.facing >= 0 ? 1 : -1, ease = r => 1 - Math.exp(-r * h);
  m.t += h;
  if (body.base === 'wreck') {
    const floor = x => groundAt(body, x / SCALE) * SCALE;
    if (!m.down) m.down = createCollapse(fit, lastPose(m, body, side), body.legs);
    stepCollapse(m.down, side, h, floor); return;
  }
  m.down = null;
  const who = moverOf(m, body);
  if (!d.swing.power) m.lead = (stride.feet[0].ankle.x - stride.feet[1].ankle.x) * side >= 0 ? 0 : 1; // the foot ahead is the one that lunges
  if (!m.hips) m.hips = { x: who.x, y: who.feetY - fit.floor };
  stepStride(stride, fit, who, fit.style, h, m.hips); stepGait(gait, stride, who, fit.style, h, m.alert);
  const legs = body.legs[0] || body.legs[1], hips = { x: who.x + side * (gait.surge - gait.back.x * 0.06 + clamp(d.swing.lean * LUNGE, -8, 24)), y: who.feetY - hipsOver(stride, fit, fit.style) + gait.down + d.swing.sink }; 
  let need = 0;
  if (!who.air && !who.dash && !who.skims) fit.legs.forEach((l, i) => { // the hips come down when a leg would not reach
    if (!body.legs[i]) return;
    const f = stride.feet[i], [hx, hy] = hipAt(m, i), dx = f.ankle.x - hips.x - side * hx, r = reachOf(l);
    need = Math.max(need, (f.ankle.y - hips.y - hy - Math.sqrt(Math.max(1, r * r - dx * dx))) * (f.mode === 'plant' ? 1 : clamp(f.s * 3 - 2, 0, 1)));
  });
  m.drop += (clamp(need, 0, fit.floor * (who.phase !== null && !who.fights ? 0.1 : 0.3)) - m.drop) * ease(need > m.drop ? 55 : 10);
  hips.y += m.drop;
  if (!legs) hips.y = Math.min(who.base, who.feetY) - SEAT;
  else for (const i of [0, 1]) if (!body.legs[i] && !who.air) { const p = (stride.phase + 0.5 * i) % 1; hips.y += LIMP * (stride.walk > 0.1 ? stride.walk * Math.sin(Math.PI * clamp(p / stride.duty, 0, 1)) : 0.4); }
  m.hips = hips;
  const fired = d.cannonCd > m.lastCd + 1e-6;
  m.act = m.beam ? 1 : Math.max(0, m.act - h * 2.6); m.kick1 = Math.max(0, m.kick1 - h * 14);
  m.lastCd = d.cannonCd; m.shot = fired ? 0 : m.shot + h; m.muzzle = fired ? 1 : Math.max(0, m.muzzle - h * 8);
  m.ready += ((m.shot < ALERT || m.alert ? 1 : 0) - m.ready) * ease(m.shot < 0.1 ? 40 : 6);
  stepStance(m.stance, fit.key, { used: m.used || m.beam, charging: m.charging, guard: m.alert || m.shot < ALERT || d.swing.power > 0.05, aim: -(d.aimAngle || 0) }, h); m.used = false;
  m.reload += ((m.reloading ? 1 : 0) - m.reload) * ease(9);
  const v = body.moveV * SCALE, acc = clamp((v - m.lastV) / h, -2000, 2000);
  m.lastV = v;
  m.tails.forEach((p, i) => { // cloth and thin plates trail behind, and fly up in a fall
    const pull = clamp(-v * side * 0.0026 - acc * side * 0.0002 - (d.dash ? 0.5 : 0) - gait.fall * 0.5, -1, 0.35) - 0.1 - i * 0.13 + 0.06 * Math.sin(m.t * 1.5 + i * 1.3) - gait.drop.v * 0.0006;
    p.v += ((pull - p.a) * (74 - i * 9) - p.v * 6.2) * h; p.a += p.v * h;
  });
}

const spineOf = (m, d) => m.gait.pitch - d.swing.lean - d.aimAngle * 0.17 * m.ready + (m.way === 'core' ? 0.11 * m.act : m.way === 'shoulder' ? 0.05 * m.act : 0); // it braces against what it fires
// How it stood in the moment it was destroyed.
function lastPose(m, body, side) {
  const { at } = m, a = (k, or) => (at[k] ? at[k].a : or), d = body.drive, hips = m.hips || { x: body.x * SCALE, y: d.feetY * SCALE - m.fit.floor };
  return { ...hips, v: m.lastV * 0.5, vy: Math.max(0, -body.vy * SCALE), spine: a('torso:torso', 0), head: a('head:head', 0), legs: [0, 1].map(i => [a(`leg${i}:thigh`, 0), a(`leg${i}:shin`, 0), a(`leg${i}:foot`, 0)]), arms: [0, 1].map(i => [a(`arm${i}:shoulder`, 0), a(`arm${i}:forearm`, 0)]) };
}

// Writes the joint and the turn { x, y, a } of every part into m.at. V: joints of the body between two steps.
export function poseRig(m, V, body, side) {
  if (!m.hips) stepMotion(m, body, 1e-4);
  const { fit, at, gait, down } = m, { torso } = fit, pike = m.pike && fit.pike, d = body.drive, wreck = !!down && !!down.pose, still = body.pose.pelvis, air = body.phaseName === 'air';
  const set = (k, p, a) => { at[k] = { x: p.x, y: p.y, a }; }, hang = (k, a) => set(k, pointOf(trunk, torso.parts[k], side), a);
  const slip = { x: wreck ? 0 : (V.pelvis.x - still.x) * SCALE, y: wreck || !air ? 0 : (V.pelvis.y - still.y) * SCALE }, from = wreck ? down.pose : m.hips, P = { x: from.x + slip.x, y: from.y + slip.y };
  const spine = wreck ? down.pose.spine : spineOf(m, d), trunk = { ...P, a: spine }, aim = -((d.aimAngle || 0) + d.swing.angle) + m.reload * RELOAD_TILT, hit = d.swing.power, base = { ...P, a: spine * 0.4 - gait.roll * 0.006 };
  trunk.x -= side * (wreck ? 0 : clamp(gait.back.x, -12, 14)) * 0.5; // a shot or a blow throws the trunk back over the hips
  set('torso:torso', trunk, spine); set('torso:hips', P, base.a); set('pack:pack', trunk, spine + Math.sin(m.t * 2.1) * 0.006 - gait.drop.v * 0.0007); // a load rocks behind the trunk
  set('head:head', pointOf(trunk, fit.neck, side), wreck ? down.pose.head : gait.head.x + (spine - gait.pitch) * 0.5 + clamp(-d.aimAngle * 0.3, -0.22, 0.25) + gait.flinch.head.x * 0.42);
  fit.arms.forEach((arm, i) => poseArm(m, body, side, i, arm, trunk, spine, aim, hit, wreck, set));
  if (pike) { // held across the body, leveled at the enemy
    const { grip, shaft } = pike, hand = pointOf(at['arm0:forearm'], grip, side), r = dirOf(shaft), dir = wreck ? r + spine : r + (wrap(aim - r - Math.PI) + Math.PI) * m.ready, push = wreck ? 0 : Math.min(134, d.swing.reach * (d.swing.reach > 0 ? 150 : 105) + 34 * m.ready) /* the hand stays on the shaft */;
    set('arm0:hand-pike', { x: hand.x + side * Math.cos(dir) * push, y: hand.y - Math.sin(dir) * push }, dir - r);
    m.tip = pointOf(at['arm0:hand-pike'], shaft, side); m.aim = dir; set('arm0:hand', at['arm0:hand-pike'], dir);
  }
  fit.legs.forEach((l, i) => poseLeg(m, side, i, l, pointOf(base, wreck ? l.hip : hipAt(m, i), side), slip, wreck, air, set));
  for (const i of [0, 1]) {
    const wind = clamp(m.tails[i].a + 0.2, -0.42, 0.12), lag = m.tails[i].a + 0.2, pod = 'pack:pod' + i;
    for (const [k, gain] of [['pack:cloak' + i, 0.55], ['pack:wing' + i, 0.3]]) if (torso.parts[k]) hang(k, spine + (i || gain < 0.5 ? wind * gain : Math.min(0, wind) * 1.3 - 0.3 * m.stride.active) + 0.12 * m.muzzle + (m.way === 'back' ? (i ? -0.3 : 0.45) * m.act : 0)); // the feathers open when they fly, and the cloth in front streams back between the legs
    if (!torso.parts[pod]) continue;
    if (torso.jets.length > 1) hang(pod, spine - clamp(d.plumeX * side * d.power, -1, 1) * 0.5 + Math.sin(m.t * 1.7 + i) * 0.02); // they steer the jets
    else { const t = m.t * 2.2 + i * 2; hang(pod, Math.sin(t * 0.7) * 0.05 + lag * 0.2); if (!wreck) { at[pod].x += side * (clamp(lag * 16, -9, 5) + (i ? -9 : 9)); at[pod].y += Math.sin(t) * 3 - 9; } } // they hover
  }
  if (wreck) tipOver(down, at, side, m.reaches || [pike ? 0 : m.reach, m.reach1]);
  return at;
}

// Relaxed as painted, raised while the machine fights.
function poseArm(m, body, side, i, arm, trunk, spine, aim, hit, wreck, set) {
  const { fit, at, gait } = m, { torso } = fit, pike = m.pike && fit.pike, d = body.drive, lead = i === 0, both = lead || fit.twin, fist = !lead && hit > 0 && d.swing.arm > 0; // fist: the right arm strikes as well
  const S = pointOf(trunk, [arm.shoulder[0] + gait.turn * (1 - hit) * (i ? 1 : -1) + (i ? -1 : 1) * d.swing.twist * TWIST, arm.shoulder[1] + gait.roll * (i ? -0.8 : 0.8)], side), kick = gait.kicks[i].x, blow = gait.flinch['arm' + i].x;
  const [low, high] = fit.guns.slice(i * 2), w = pike ? 0 : lerp(low, high, lead && m.lends && m.way === 'hand' ? Math.max(m.ready, smooth(m.act)) : m.ready), calm = (1 - w * (lead ? 0.8 : 0.5)) * (pike ? 0.5 : 1);
  let a = lift(aim - dirOf(arm.upper)) * (lead ? lerp(0.42, 0.8, hit) : 0.42) * w + gait.arms[i] * calm + spine * 0.6 + gait.hang.x * w * 0.6 + blow * 0.3, c = lift(aim - dirOf(arm.fore)) * w + gait.fores[i] * calm + spine * 0.4 * (1 - w) + gait.hang.x * w * 0.5 + blow * 0.52 + (pike && lead ? m.muzzle * 0.5 : 0);
  if (!lead) {
    a -= fit.open; c -= fit.open;
    if (!fist && m.stance.w > 0) { const f = gait.fall * 0.3, [da, dc] = towards(m.stance, dirOf(arm.upper) + a, dirOf(arm.fore) + c), breath = Math.sin(m.t * 2.1) * 0.05; a += da - f + (gait.arms[1] * SWAY + breath) * m.stance.w; c += dc - f + (gait.hang.x + gait.fores[1] * SWAY + breath * 1.6) * m.stance.w; } // it still swings with the steps and breathes
    if (hit && !fist) { a -= hit * clamp(d.swing.twist * 0.085, -0.8, 0.9); c += hit * (0.35 - clamp(d.swing.twist * 0.07, -0.8, 0.8)); } // the free arm throws itself the other way
    if (!fit.twin && m.way === 'hand' && !m.lends) { const k = smooth(m.act); a += lift(aim - dirOf(arm.upper) - a) * 0.8 * k; c += lift(aim - dirOf(arm.fore) - c) * k; } // the free arm throws or fires
    else if (!fit.twin && !m.stance.w) { const k = smooth(m.act) * (m.way === 'back' ? 0.7 : 0.35); a -= k; c -= k * 1.4; }
  }
  if (fist) { a = lerp(a, lift(aim - dirOf(arm.upper)) * 0.8 + spine * 0.3, hit); c = lerp(c, lift(aim - dirOf(arm.fore)), hit); }
  if (!hit) { a += kick * CLIMB * 0.5; c += kick * CLIMB; } // the muzzle climbs
  if (wreck) [a, c] = m.down.pose.arms[i];
  const f = dirOf(arm.fore) + c, wish = wreck ? 0 : kick * PULL - (fist || (lead && d.swing.arm !== 1) ? d.swing.reach * Math.hypot(...arm.fore) * 1.6 : 0), push = clamp(wish, -PULL, PULL) /* the elbow holds */, ux = Math.cos(f) * push, uy = -Math.sin(f) * push;
  const E = pointOf({ ...S, a }, arm.upper, side), hand = { x: E.x - side * ux, y: E.y - uy, a: c };
  set(`arm${i}:shoulder`, { x: S.x - side * ux * 0.35, y: S.y - uy * 0.35 }, a); at[`arm${i}:forearm`] = hand;
  if (torso.parts['torso:pad' + i]) set('torso:pad' + i, { x: S.x - side * ux * 0.25, y: S.y }, spine + a * 0.18);
  set(`arm${i}:hand`, pointOf(hand, m.mounts[i] || arm.fore.map(v => v * (lead && m.held ? fit.hold : 1)), side), f);
  if (lead && m.slides) { const q = at['arm0:hand'], far = clamp(push - wish, 0, 44); q.x += side * Math.cos(f) * far; q.y -= Math.sin(f) * far; } // a shaft runs through the fist
  if (lead) { const { x, y } = at['arm0:hand']; m.tip = { x: x + side * Math.cos(f) * m.reach, y: y - Math.sin(f) * m.reach }; m.aim = f; }
  else if (m.lends) m.tip1 = m.tip;
  else { const { x, y } = at['arm1:hand']; m.tip1 = { x: x + side * Math.cos(f) * m.reach1, y: y - Math.sin(f) * m.reach1 }; }
}

// The eye of the core in the chest, where a beam leaves it.
export const coreOf = (m, side) => pointOf(m.at['torso:torso'], m.fit.torso.core || m.fit.chest, side);

// From the hip to where the stride has the foot; the knee always points ahead.
function poseLeg(m, side, i, l, hip, slip, wreck, air, put) {
  const set = (k, p, a) => put(`leg${i}:${k}`, p, a), turn = (p, q, v) => wrap(Math.atan2(-(q.y - p.y), side * (q.x - p.x)) - dirOf(v)), { stride } = m;
  if (wreck) {
    const [a, c, f] = m.down.pose.legs[i], knee = pointOf({ ...hip, a }, l.thigh, side), end = pointOf({ ...knee, a: c }, l.shin, side);
    set('thigh', hip, a); set('shin', knee, c); set('foot', end, l.last ? f : c * 0.75); m.feet[i] = end;
    return;
  }
  const f = stride.feet[i], goal = { x: f.ankle.x + (f.mode === 'plant' ? 0 : slip.x), y: f.ankle.y + (f.mode === 'air' ? slip.y : 0) };
  let lower = 0, target = goal; // a leg with a hock folds there first
  if (l.last) {
    const far = Math.hypot(goal.x - hip.x, goal.y - hip.y), both = l.l1 + l.l2, fold = clamp(Math.max(both * (0.36 + 0.1 * stride.walk * f.lift / 16), far - l.l3 * 0.97), 0, both * 0.98);
    target = solveTwoBone(hip, goal, fold, l.l3, -side).mid; lower = turn(target, goal, l.last);
  }
  const q = solveTwoBone(hip, target, l.l1, l.l2, side), c = turn(q.mid, q.end, l.shin);
  set('thigh', hip, turn(hip, q.mid, l.thigh) + l.set); set('shin', pointOf({ ...q.end, a: c }, l.shin.map(v => -v), side), c); set('foot', q.end, l.last ? lower : f.turn + l.flat);
  m.feet[i] = l.last ? pointOf({ ...q.end, a: lower }, l.last, side) : q.end;
}
