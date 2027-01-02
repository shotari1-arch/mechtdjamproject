// render/pixel/rigFit.js - what a painted machine measures: its limbs and joints in the pictures of its legs, torso and arms
// (data/rigs.js), and how it holds its weapons. Game pixels from the pelvis, x forward, y down.
import { GAITS, STRIDE } from '../../data/gaits.js';
import { RIGS } from '../../data/rigs.js';
import { DRUMS, REACH, figureOf, firesLeft, ownWeapon } from '../../data/weaponFigures.js';

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], pt = v => ({ x: v[0], y: v[1] });
// How far the arms follow the aim at rest and in a fight.
const FREE_ARM = 0.2, RELAXED = 0.22, LOW = 0.08;
// Two guns: both point ahead, also at rest. [weight of the aim at rest and in a fight, of the lead arm; the same of the other]
const GUNS = { gunslinger: [0.62, 1, 0.55, 0.9] };
const HOLD = { gunslinger: 0.5, incendiary: 0.45 }; // where along a painted gun another weapon is held
const OPEN = { incendiary: 0.42 }; // [rad] a shield arm is held away from the body

const fits = new Map();
// frame: { legs, torso, arms } - keys into data/rigs.js. The legs are a pair: the one the picture shows from the side, on both hips.
// Of each: its hip, where its ankle is at rest, its limbs and their lengths, the height of the ankle over the sole, ball and heel:
// from the ankle, 0 when the shin ends in a point, lane: how far up the street it walks, hip and all.
export function fitOf(frame) {
  const key = [frame.legs, frame.torso, frame.arms].join();
  if (fits.has(key)) return fits.get(key);
  const L = RIGS[frame.legs], T = RIGS[frame.torso], A = RIGS[frame.arms], J = T.joints, floor = L.floor + (J.hip0[1] + J.hip1[1] - L.joints.hip0[1] - L.joints.hip1[1]) / 2;
  const q = L.joints, big = (to, from) => sub(to, from).map(v => v * L.leg), end = q.j1 || q.a1, thigh = big(q.k1, q.hip1), shin = big(end, q.k1), last = q.j1 ? big(q.a1, q.j1) : null;
  const l1 = Math.hypot(...thigh), l2 = Math.hypot(...shin), l3 = last ? Math.hypot(...last) : 0, high = (L.sole || L.floor - q.a1[1]) * L.leg, sole = L.parts['leg1:foot'] && !last, lanes = STRIDE.lanes;
  const legs = [0, 1].map(i => {
    const hip = [J['hip' + i][0], J['hip' + i][1] + lanes[i]], from = sub(q['a' + i], q['hip' + i])[0];
    return { hip, ankle: [L.rest ? L.rest[i] : hip[0] + from * STRIDE.stance, floor + lanes[i] - high], thigh, shin, last, l1, l2, l3, reach: l1 + l2 + l3, high, set: L.thigh || 0, flat: L.flat || 0, lane: lanes[i], ball: sole ? STRIDE.ball : 0, heel: sole ? STRIDE.heel : 0 };
  });
  const arms = [0, 1].map(i => { const q = A.joints; return { shoulder: J['s' + i], upper: sub(q['e' + i], q['s' + i]), fore: sub(q['h' + i], q['e' + i]) }; });
  const fit = { key: frame.arms, legs, arms, front: legs[0].ankle[0] >= legs[1].ankle[0] ? 0 : 1, torso: T, chest: J.chest, neck: J.neck, floor, style: GAITS[frame.legs], guns: GUNS[frame.arms] || [RELAXED, 1, LOW, FREE_ARM], twin: !!GUNS[frame.arms], open: OPEN[frame.arms] || 0, hold: HOLD[frame.arms] || 1 };
  fit.pike = A.joints.pt && { grip: sub(A.joints.g, A.joints.e0), shaft: sub(A.joints.pt, A.joints.g) };
  fits.set(key, fit);
  return fit;
}

// held: a weapon is worn over the painted one. reach, reach1: how far it goes past the hand. mounts: where a weapon of its own sits.
// lends: the left arm fires the weapon of the right one.
export function grip(frame, leftArm, rightArm) {
  const both = [leftArm, rightArm], [reach, reach1] = both.map(id => Math.max(0, ...figureOf(id, frame.arms).flat().map(q => REACH[q] || 0))), drums = DRUMS[frame.arms];
  return { held: figureOf(leftArm, frame.arms)[1].length > 0 && !ownWeapon(leftArm, frame.arms), reach, reach1, mounts: both.map((_, i) => drums && drums[i]), lends: firesLeft(rightArm, frame.arms), slides: leftArm === 'pike' && !ownWeapon(leftArm, frame.arms), twin: leftArm === rightArm };
}
