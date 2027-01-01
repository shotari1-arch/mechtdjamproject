// render/pixel/rigPose.js - moves a painted machine with the skeleton of the mech body. Directions come from the
// simulation, lengths and joints from the picture (data/rigs.js): what the skeleton does away from its resting pose is
// added to the painted one, so every part keeps its proportions. Game pixels. Only reads the body; no Canvas.
import { GAITS } from '../../data/gaits.js';
import { RIGS } from '../../data/rigs.js';
import { DRUMS, REACH, figureOf, firesLeft, ownWeapon } from '../../data/weaponFigures.js';
import { createBody, viewPose } from '../../sim/body/body.js';
import { solveTwoBone } from '../../sim/body/ik.js';
import { createGait, footLift, footRoll, stepGait } from './gait.js';
import { SCALE, clamp, lerp } from './palette.js';

const FLAT = { surface: () => 0, solid: () => null, hurt: () => false };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), lift = a => wrap(a - 0.7) + 0.7 /* a hanging arm goes up the front */, dirOf = v => Math.atan2(-v[1], v[0]), sub = (a, b) => [a[0] - b[0], a[1] - b[1]], pt = v => ({ x: v[0], y: v[1] });
// How far the arms follow the aim at rest and in a fight.
const FREE_ARM = 0.2, RELAXED = 0.22, LOW = 0.08;
// Two guns: both point ahead, also at rest. [weight of the aim at rest and in a fight, of the lead arm; the same of the other]
const GUNS = { gunslinger: [0.62, 1, 0.55, 0.9] };
const HOLD = { gunslinger: 0.5, incendiary: 0.45 }; // where along a painted gun another weapon is held
const OPEN = { incendiary: 0.42 }; // [rad] a shield arm is held away from the body
const ALERT = 1.4, RELOAD_TILT = 0.55, DEEP = 10; // [s] the weapon stays up after a shot; [rad] it points up while it reloads; [px] the hips give way to a lunge

// Where a point of a part lies after the part turned: at { x, y, a }, v in the painted pose.
export const pointOf = (at, v, side) => { const c = Math.cos(at.a), s = Math.sin(at.a); return { x: at.x + side * (v[0] * c + v[1] * s), y: at.y - v[0] * s + v[1] * c }; };

const fits = new Map();
// The machine of a frame: limbs measured in the pictures of its legs, torso and arms, and its skeleton at rest.
function fitOf(frame) {
  const key = [frame.legs, frame.torso, frame.arms].join();
  if (fits.has(key)) return fits.get(key);
  const L = RIGS[frame.legs], T = RIGS[frame.torso], A = RIGS[frame.arms], J = T.joints;
  const legs = [0, 1].map(i => {
    const q = L.joints, hip = J['hip' + i], from = k => sub(q[k], q['hip' + i]), at = k => [hip[0] + from(k)[0], hip[1] + from(k)[1]];
    const knee = at('k' + i), ankle = at('a' + i), hock = q['j' + i] ? at('j' + i) : null, end = hock || ankle, thigh = sub(knee, hip), shin = sub(end, knee), l1 = Math.hypot(...thigh), l2 = Math.hypot(...shin);
    const side = (to, a, b, joint) => { const miss = bend => { const m = solveTwoBone(pt(hip), pt(to), a, b, bend).mid; return Math.hypot(m.x - joint[0], m.y - joint[1]); }; return miss(1) < miss(-1) ? 1 : -1; };
    const last = hock && sub(ankle, hock), l3 = hock ? Math.hypot(...last) : 0, fold = Math.hypot(...sub(end, hip)); // fold: from the hip to the hock as painted
    return { hip, ankle, thigh, shin, l1, l2, last, l3, fold, bend: side(end, l1, l2, knee), hockBend: hock ? side(ankle, fold, l3, hock) : 0, reach: l1 + l2 + l3 };
  });
  const arms = [0, 1].map(i => { const q = A.joints; return { shoulder: J['s' + i], upper: sub(q['e' + i], q['s' + i]), fore: sub(q['h' + i], q['e' + i]) }; });
  const fit = { legs, arms, torso: T, chest: J.chest, neck: J.neck, floor: L.floor + (J.hip0[1] + J.hip1[1] - L.joints.hip0[1] - L.joints.hip1[1]) / 2, style: GAITS[frame.legs], guns: GUNS[frame.arms] || [RELAXED, 1, LOW, FREE_ARM], twin: !!GUNS[frame.arms], open: OPEN[frame.arms] || 0, hold: HOLD[frame.arms] || 1 };
  const body = createBody({ kit: frame, world: FLAT }), V = viewPose(body, 1, {}), a = (p, q) => Math.atan2(-(V[q].y - V[p].y), V[q].x - V[p].x);
  fit.pike = A.joints.pt && { grip: sub(A.joints.g, A.joints.e0), shaft: sub(A.joints.pt, A.joints.g) };
  fit.rest = { foot: [0, 1].map(i => (V['ankle' + i].x - body.x) * SCALE), ankle: V.ankle0.y * SCALE, pelvis: V.pelvis.y * SCALE, spine: a('pelvis', 'chest'), arm: a('shoulder1', 'elbow1') };
  fits.set(key, fit);
  return fit;
}

// held: a weapon is worn over the painted one. reach, reach1: how far it goes past the hand. mounts: where a weapon of its own sits.
// lends: the left arm fires the weapon of the right one.
function grip(frame, leftArm, rightArm) { const both = [leftArm, rightArm], [reach, reach1] = both.map(id => Math.max(0, ...figureOf(id, frame.arms).flat().map(q => REACH[q] || 0))), drums = DRUMS[frame.arms]; return { held: figureOf(leftArm, frame.arms)[1].length > 0 && !ownWeapon(leftArm, frame.arms), reach, reach1, mounts: both.map((_, i) => drums && drums[i]), lends: firesLeft(rightArm, frame.arms), slides: leftArm === 'pike' && !ownWeapon(leftArm, frame.arms), twin: leftArm === rightArm }; }

// What a figure remembers from step to step. alert: an enemy is near, reloading: the weapon of the left arm is; both set from outside.
// act: 1 when the right arm has just been used, way: how (see `from` in data/parts.js), spin: turns of the barrels, beam: one is burning.
export function createMotion(frame, leftArm, rightArm) {
  return { fit: fitOf(frame), pike: leftArm === 'pike', ...grip(frame, leftArm, rightArm), t: 0, act: 0, way: '', kick1: 0, spin: [0, 0], beam: false, tip1: pt([0, 0]), gait: createGait(), sway: 0, drop: 0, stance: [1, 1], lead: 0, ready: 0, shot: 9, muzzle: 0, reload: 0, lastCd: 0, lastV: 0, tails: [{ a: -0.2, v: 0 }, { a: -0.2, v: 0 }], alert: false, reloading: false, at: {}, feet: [pt([0, 0]), pt([0, 0])], tip: pt([0, 0]), aim: 0 };
}
export function remountMotion(motion, frame, leftArm, rightArm) { motion.fit = fitOf(frame); motion.pike = leftArm === 'pike'; Object.assign(motion, grip(frame, leftArm, rightArm)); motion.at = {}; }

const PULL = 14, TWIST = 0.15; // how far a blow or a kick moves the forearm along itself [game px]; share of the twist that moves the shoulders
const smooth = t => t * t * (3 - 2 * t), walking = body => clamp(Math.abs(body.moveV) / (body.kit.walk * body.H), 0, 1);

// One fixed step of everything that lags behind the skeleton: weight on the feet, readiness of the weapon, cloak and pods.
export function stepMotion(m, body, h) {
  const { fit } = m, { feet, drive: d } = body, side = body.facing >= 0 ? 1 : -1, ease = r => 1 - Math.exp(-r * h), air = body.phaseName === 'air', speed = walking(body);
  const heavy = clamp(body.kit.massRatio - 0.75, 0, 0.7), loads = feet.map(f => (f.state === 'plant' ? f.load : 0)), sum = loads[0] + loads[1];
  m.t += h; stepGait(m.gait, body, fit.style, h, m.alert);
  if (!d.swing.power) m.lead = (feet[0].x - feet[1].x) * side >= 0 ? 0 : 1; // the foot ahead is the one that lunges
  const over = sum > 0.05 && !air ? (loads[0] * fit.legs[0].ankle[0] + loads[1] * fit.legs[1].ankle[0]) / sum : 0;
  m.sway += (over * speed * (0.1 + 0.17 * heavy) - m.sway) * ease(9);
  feet.forEach((f, i) => { if (air || f.state === 'swing' || speed < 0.05) m.stance[i] += (lerp(1, fit.style.straddle, d.dash ? 1 : speed) - m.stance[i]) * ease(7); });
  const { pelvis, ankles } = footing(m, body.pose, body, side);
  let need = 0;
  if (!air && body.base !== 'wreck') fit.legs.forEach((l, i) => { // the hips come down when a leg would not reach
    if (!body.legs[i]) return;
    const dx = ankles[i].x - pelvis.x - side * (l.hip[0] + hipTurn(m, i)), r = l.reach * 0.97;
    need = Math.max(need, (ankles[i].y - pelvis.y - l.hip[1] - Math.sqrt(Math.max(1, r * r - dx * dx))) * (feet[i].state === 'plant' ? 1 : 0.35));
  });
  m.drop += (clamp(need, 0, fit.floor * 0.25) - m.drop) * ease(need > m.drop ? 30 : 10);
  const fired = d.cannonCd > m.lastCd + 1e-6;
  m.act = m.beam ? 1 : Math.max(0, m.act - h * 2.6); m.kick1 = Math.max(0, m.kick1 - h * 14);
  m.lastCd = d.cannonCd; m.shot = fired ? 0 : m.shot + h; m.muzzle = fired ? 1 : Math.max(0, m.muzzle - h * 8);
  m.ready += ((m.shot < ALERT || m.alert ? 1 : 0) - m.ready) * ease(m.shot < 0.1 ? 40 : 6);
  m.reload += ((m.reloading ? 1 : 0) - m.reload) * ease(9);
  const v = body.moveV * SCALE, acc = clamp((v - m.lastV) / h, -2000, 2000);
  m.lastV = v;
  m.tails.forEach((p, i) => { // cloth and thin plates trail behind
    const pull = clamp(-v * side * 0.0026 - acc * side * 0.0002 - (d.dash ? 0.5 : 0), -0.9, 0.35) - 0.1 - i * 0.13 + 0.06 * Math.sin(m.t * 1.5 + i * 1.3);
    p.v += ((pull - p.a) * (74 - i * 9) - p.v * 6.2) * h; p.a += p.v * h;
  });
}

const hipTurn = (m, i) => m.gait.turn * (i ? -0.5 : 0.5);

// The hips and the ankles of the figure, before the hips give way.
function footing(m, V, body, side) {
  const { fit, gait } = m, { rest, style } = fit, wreck = body.base === 'wreck', seated = !body.legs[0] && !body.legs[1];
  const pelvis = { x: V.pelvis.x * SCALE + side * (m.sway - (wreck ? 0 : gait.back * 0.5)), y: wreck ? V.pelvis.y * SCALE : V.pelvis.y * SCALE - rest.pelvis - fit.floor };
  if (!wreck && !seated) pelvis.y += gait.down + body.drive.swing.sink;
  if (wreck || seated) pelvis.y = Math.min(pelvis.y, body.groundY * SCALE - 15); // the hips are thicker than the joint
  const { wide } = body.drive.swing, ankles = fit.legs.map((l, i) => ({ x: V['ankle' + i].x * SCALE + side * ((i === m.lead ? wide : -wide * 0.6) + lerp(l.hip[0], l.ankle[0], m.stance[i]) - rest.foot[i]), y: V['ankle' + i].y * SCALE - rest.ankle + l.ankle[1] - fit.floor - (wreck ? 0 : footLift(gait, body.feet[i], style)) }));
  const hit = wreck || seated || body.phaseName === 'air' ? 0 : Math.min(1, body.drive.swing.power * 3), low = body.groundY * SCALE - fit.floor + body.drive.swing.sink + DEEP;
  if (hit && pelvis.y > low) pelvis.y = lerp(pelvis.y, low, hit);
  if (hit) fit.legs.forEach((l, i) => { // in a blow the foot behind is dragged along before the hips sink too deep
    const hip = pelvis.x + side * (l.hip[0] + hipTurn(m, i)), dx = ankles[i].x - hip, dy = ankles[i].y - pelvis.y - l.hip[1] - DEEP, far = Math.sqrt(Math.max(100, (l.reach * 0.97) ** 2 - dy * dy));
    if (Math.abs(dx) > far) ankles[i].x = hip + Math.sign(dx) * lerp(Math.abs(dx), far, hit);
  });
  return { pelvis, ankles };
}

// Writes the joint and the turn { x, y, a } of every part into m.at, for pose V (body units).
export function poseRig(m, V, body, side) {
  const { fit, at, gait } = m, { rest, torso } = fit, pike = m.pike && fit.pike, d = body.drive, wreck = body.base === 'wreck';
  const ang = (p, q) => Math.atan2(-(V[q].y - V[p].y), side * (V[q].x - V[p].x)), set = (k, p, a) => { at[k] = { x: p.x, y: p.y, a }; }, hang = (k, a) => set(k, pointOf(trunk, torso.parts[k], side), a);
  const { pelvis: P, ankles } = footing(m, V, body, side), spine = wrap(ang('pelvis', 'chest') - rest.spine) + (wreck ? 0 : gait.pitch - d.swing.lean - d.aimAngle * 0.17 * m.ready + (m.way === 'core' ? 0.11 * m.act : m.way === 'shoulder' ? 0.05 * m.act : 0)); // it braces against what it fires
  if (!wreck) P.y += m.drop;
  const trunk = { ...P, a: spine }, aim = -((d.aimAngle || 0) + d.swing.angle) + m.reload * RELOAD_TILT;
  set('torso:torso', P, spine); set('torso:hips', P, spine * 0.4); set('pack:pack', P, spine + Math.sin(m.t * 2.1) * 0.006 - gait.dropV * 0.0006); // a load rocks behind the trunk
  set('head:head', pointOf(trunk, fit.neck, side), wreck ? wrap(ang('neck', 'head') - Math.PI / 2) : spine * 0.5 + clamp(-d.aimAngle * 0.3, -0.22, 0.25));
  const airy = clamp(wrap(ang('shoulder1', 'elbow1') - rest.arm), -0.5, 0.5) * (1 - gait.walk), kick = Math.max(0, d.kick) * 7;
  const hit = d.swing.power;
  fit.arms.forEach((arm, i) => { // relaxed as painted, raised while the machine fights
    const S = pointOf(trunk, [arm.shoulder[0] + gait.turn * (1 - hit) * (i ? 1 : -1) + (i ? -1 : 1) * d.swing.twist * TWIST, arm.shoulder[1]], side), lead = i === 0, both = lead || fit.twin, fist = !lead && hit > 0 && d.swing.arm > 0; // fist: the right arm strikes as well
    const [low, high] = fit.guns.slice(i * 2), w = pike ? 0 : lerp(low, high, lead && m.lends && m.way === 'hand' ? Math.max(m.ready, smooth(m.act)) : m.ready), swing = (airy * (lead ? -1 : 1) + gait.arms[i]) * (1 - w * (lead ? 0.75 : 0.5)) * (pike ? 0.5 : 1);
    let a = lift(aim - dirOf(arm.upper)) * (lead ? lerp(0.42, 0.8, hit) : 0.42) * w + swing + spine * 0.6, c = lift(aim - dirOf(arm.fore)) * w + swing * 1.35 + spine * 0.4 * (1 - w) + (pike && lead ? m.muzzle * 0.5 : 0);
    if (!lead) {
      a -= fit.open; c -= fit.open;
      if (hit && !fist) { a -= hit * clamp(d.swing.twist * 0.085, -0.8, 0.9); c += hit * (0.35 - clamp(d.swing.twist * 0.07, -0.8, 0.8)); } // the free arm throws itself the other way
      if (!fit.twin && m.way === 'hand' && !m.lends) { const k = smooth(m.act); a += lift(aim - dirOf(arm.upper) - a) * 0.8 * k; c += lift(aim - dirOf(arm.fore) - c) * k; } // the free arm throws or fires
      else if (!fit.twin) { const k = smooth(m.act) * (m.way === 'back' ? 0.7 : 0.35); a -= k; c -= k * 1.4; }
    }
    if (fist) { a = lerp(a, lift(aim - dirOf(arm.upper)) * 0.8 + spine * 0.3, hit); c = lerp(c, lift(aim - dirOf(arm.fore)), hit); }
    if (wreck) { a = wrap(ang('shoulder' + i, 'elbow' + i) - dirOf(arm.upper)); c = wrap(ang('elbow' + i, 'hand' + i) - dirOf(arm.fore)); }
    const f = dirOf(arm.fore) + c, wish = (lead ? kick + (m.lends ? m.kick1 * 7 : 0) : both ? m.kick1 * 5 : 0) - (fist || (lead && d.swing.arm !== 1) ? d.swing.reach * Math.hypot(...arm.fore) * 1.6 : 0), push = clamp(wish, -PULL, PULL) /* the elbow holds */, ux = Math.cos(f) * push, uy = -Math.sin(f) * push;
    const E = pointOf({ ...S, a }, arm.upper, side), hand = { x: E.x - side * ux, y: E.y - uy, a: c };
    set(`arm${i}:shoulder`, { x: S.x - side * ux * 0.3, y: S.y - uy * 0.3 }, a); at[`arm${i}:forearm`] = hand;
    if (torso.parts['torso:pad' + i]) set('torso:pad' + i, S, spine + a * 0.18);
    set(`arm${i}:hand`, pointOf(hand, m.mounts[i] || arm.fore.map(v => v * (lead && m.held ? fit.hold : 1)), side), f);
    if (lead && m.slides) { const q = at['arm0:hand'], far = clamp(push - wish, 0, 44); q.x += side * Math.cos(f) * far; q.y -= Math.sin(f) * far; } // a shaft runs through the fist
    if (lead) { const { x, y } = at['arm0:hand']; m.tip = { x: x + side * Math.cos(f) * m.reach, y: y - Math.sin(f) * m.reach }; m.aim = f; }
    else if (m.lends) m.tip1 = m.tip;
    else { const { x, y } = at['arm1:hand']; m.tip1 = { x: x + side * Math.cos(f) * m.reach1, y: y - Math.sin(f) * m.reach1 }; }
  });
  if (pike) { // held across the body, leveled at the enemy
    const { grip, shaft } = pike, hand = pointOf(at['arm0:forearm'], grip, side), r = dirOf(shaft), dir = wreck ? r + spine : r + (wrap(aim - r - Math.PI) + Math.PI) * m.ready, push = wreck ? 0 : Math.min(126, d.swing.reach * (d.swing.reach > 0 ? 150 : 105) + 34 * m.ready) /* the hand stays on the shaft */;
    set('arm0:hand-pike', { x: hand.x + side * Math.cos(dir) * push, y: hand.y - Math.sin(dir) * push }, dir - r);
    m.tip = pointOf(at['arm0:hand-pike'], shaft, side); m.aim = dir; set('arm0:hand', at['arm0:hand-pike'], dir);
  }
  fit.legs.forEach((l, i) => legPose(m, V, body, side, i, l, pointOf({ ...P, a: spine * 0.4 }, [l.hip[0] + (wreck ? 0 : hipTurn(m, i)), l.hip[1]], side), ankles[i], ang));
  for (const i of [0, 1]) {
    const wind = clamp(m.tails[i].a + 0.2, -0.42, 0.12), lag = m.tails[i].a + 0.2, pod = 'pack:pod' + i;
    for (const [k, gain] of [['pack:cloak' + i, 0.55], ['pack:wing' + i, 0.3]]) if (torso.parts[k]) hang(k, spine + wind * gain + 0.12 * m.muzzle + (m.way === 'back' ? (i ? -0.3 : 0.45) * m.act : 0)); // the feathers open when they fly
    if (!torso.parts[pod]) continue;
    if (torso.jets.length > 1) hang(pod, spine - clamp(d.plumeX * side * d.power, -1, 1) * 0.5 + Math.sin(m.t * 1.7 + i) * 0.02); // they steer the jets
    else { const t = m.t * 2.2 + i * 2; hang(pod, Math.sin(t * 0.7) * 0.05 + lag * 0.2); if (!wreck) { at[pod].x += side * (clamp(lag * 16, -9, 5) + (i ? -9 : 9)); at[pod].y += Math.sin(t) * 3 - 9; } } // they hover
  }
  return at;
}

// The eye of the core in the chest, where a beam leaves it.
export const coreOf = (m, side) => pointOf(m.at['torso:torso'], m.fit.torso.core || m.fit.chest, side);

// The foot stands where the body put it, moved by the painted straddle; the knee bends the painted way.
function legPose(m, V, body, side, i, l, hip, goal, ang) {
  const { at } = m, set = (k, p, a) => { at[`leg${i}:${k}`] = { x: p.x, y: p.y, a }; }, turn = (p, q, v) => wrap(Math.atan2(-(q.y - p.y), side * (q.x - p.x)) - dirOf(v));
  const footTurn = clamp(ang('heel' + i, 'toe' + i) - footRoll(m.gait, body.feet[i]), -0.8, 0.8), bend = lerp(l.bend, 1, m.gait.walk); // in a stride both knees point ahead
  if (body.base === 'wreck') {
    const a = wrap(ang('hip' + i, 'knee' + i) - dirOf(l.thigh)), c = wrap(ang('knee' + i, 'ankle' + i) - dirOf(l.shin)), knee = pointOf({ ...hip, a }, l.thigh, side), end = pointOf({ ...knee, a: c }, l.shin, side);
    set('thigh', hip, a); set('shin', knee, c); set('foot', end, c); m.feet[i] = end;
    return;
  }
  let lower = 0, target = goal; // a leg with a hock folds there first: thigh and shin keep their painted angle as long as they can
  if (l.last) {
    const far = Math.hypot(goal.x - hip.x, goal.y - hip.y), fold = clamp(Math.max(lerp(l.fold, Math.max(l.fold, (l.l1 + l.l2) * 0.5), m.gait.walk), far - l.l3 * 0.97), 0, (l.l1 + l.l2) * 0.98);
    target = solveTwoBone(hip, goal, fold, l.l3, l.hockBend * side).mid; lower = turn(target, goal, l.last);
  }
  const q = solveTwoBone(hip, target, l.l1, l.l2, bend * side);
  set('thigh', hip, turn(hip, q.mid, l.thigh)); set('shin', q.mid, turn(q.mid, q.end, l.shin)); set('foot', q.end, l.last ? lower : footTurn);
  m.feet[i] = l.last ? pointOf({ ...q.end, a: lower }, l.last, side) : q.end;
}
