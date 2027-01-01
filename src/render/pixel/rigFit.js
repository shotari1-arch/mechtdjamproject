// render/pixel/rigFit.js - what a painted machine measures: its limbs and joints in the pictures of its legs, torso and arms
// (data/rigs.js), and how it holds its weapons. Game pixels from the pelvis, x forward, y down.
import { GAITS, STRIDE } from '../../data/gaits.js';
import { RIGS } from '../../data/rigs.js';
import { DRUMS, REACH, figureOf, firesLeft, ownWeapon } from '../../data/weaponFigures.js';
import { solveTwoBone } from '../../sim/body/ik.js';
import { clamp } from './palette.js';

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], pt = v => ({ x: v[0], y: v[1] });
// How far the arms follow the aim at rest and in a fight.
const FREE_ARM = 0.2, RELAXED = 0.22, LOW = 0.08;
// Two guns: both point ahead, also at rest. [weight of the aim at rest and in a fight, of the lead arm; the same of the other]
const GUNS = { gunslinger: [0.62, 1, 0.55, 0.9] };
const HOLD = { gunslinger: 0.5, incendiary: 0.45 }; // where along a painted gun another weapon is held
const OPEN = { incendiary: 0.42 }; // [rad] a shield arm is held away from the body

const fits = new Map();
// frame: { legs, torso, arms } - keys into data/rigs.js. Of each leg: its joints, limbs and their lengths, how it bends, the
// height of its ankle over the sole, ball and heel: from the ankle, 0 when the shin ends in a point, even: see stride.js.
export function fitOf(frame) {
  const key = [frame.legs, frame.torso, frame.arms].join();
  if (fits.has(key)) return fits.get(key);
  const L = RIGS[frame.legs], T = RIGS[frame.torso], A = RIGS[frame.arms], J = T.joints, floor = L.floor + (J.hip0[1] + J.hip1[1] - L.joints.hip0[1] - L.joints.hip1[1]) / 2;
  const legs = [0, 1].map(i => {
    const q = L.joints, hip = J['hip' + i], from = k => sub(q[k], q['hip' + i]), at = k => [hip[0] + from(k)[0], hip[1] + from(k)[1]];
    const knee = at('k' + i), ankle = at('a' + i), hock = q['j' + i] ? at('j' + i) : null, end = hock || ankle, thigh = sub(knee, hip), shin = sub(end, knee), l1 = Math.hypot(...thigh), l2 = Math.hypot(...shin);
    const side = (to, a, b, joint) => { const miss = bend => { const m = solveTwoBone(pt(hip), pt(to), a, b, bend).mid; return Math.hypot(m.x - joint[0], m.y - joint[1]); }; return miss(1) < miss(-1) ? 1 : -1; };
    const last = hock && sub(ankle, hock), l3 = hock ? Math.hypot(...last) : 0, fold = Math.hypot(...sub(end, hip)), sole = L.parts[`leg${i}:foot`] && !hock; // fold: from the hip to the hock as painted
    return { hip, ankle, thigh, shin, l1, l2, last, l3, fold, bend: side(end, l1, l2, knee), hockBend: hock ? side(ankle, fold, l3, hock) : 0, reach: l1 + l2 + l3, high: floor - ankle[1], ball: sole ? STRIDE.ball : 0, heel: sole ? STRIDE.heel : 0 };
  });
  const plain = legs.filter(l => !l.last), mean = plain.length > 1 ? plain.reduce((s, l) => s + l.reach, 0) / plain.length : plain[0].reach * 0.93;
  for (const l of legs) l.even = l.last ? 1 : clamp(mean / l.reach, 0.92, 1.06);
  const arms = [0, 1].map(i => { const q = A.joints; return { shoulder: J['s' + i], upper: sub(q['e' + i], q['s' + i]), fore: sub(q['h' + i], q['e' + i]) }; });
  const fit = { legs, arms, front: legs[0].ankle[0] >= legs[1].ankle[0] ? 0 : 1, torso: T, chest: J.chest, neck: J.neck, floor, style: GAITS[frame.legs], guns: GUNS[frame.arms] || [RELAXED, 1, LOW, FREE_ARM], twin: !!GUNS[frame.arms], open: OPEN[frame.arms] || 0, hold: HOLD[frame.arms] || 1 };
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
