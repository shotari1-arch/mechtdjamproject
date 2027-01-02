// render/pixel/gait.js - the weight of a painted machine: what its trunk, hips, head and arms do over its legs (stride.js),
// how a landing folds it, and how shots and blows throw it about. Styles: data/gaits.js. Game pixels and radians.
// Only reads what it is given; no Canvas.
import { TAU, clamp } from './palette.js';

const spring = () => ({ x: 0, v: 0 });
// One step of a damped spring toward a goal.
function pull(s, goal, [hz, damping], h) { const w = TAU * hz; s.v += ((goal - s.x) * w * w - 2 * damping * w * s.v) * h; s.x += s.v * h; return s.x; }

// drop: the hips under the last footfall or landing, tilt: of the trunk, forward is negative, back: how far the trunk is thrown
// back, head: its turn, behind the trunk, hang: the arms lag behind the hips, kicks: recoil of each arm, flinch: of each
// limb a blow has met. land: 0..1 the landing it is still in, guard: 0..1 ready for a fight, fall: 0..1 on its way down.
// down, pitch, turn, roll, surge, arms, fores: the result for this step.
export const createGait = () => ({ drop: spring(), tilt: spring(), back: spring(), head: spring(), hang: spring(), kicks: [spring(), spring()], flinch: { head: spring(), arm0: spring(), arm1: spring(), legs: spring() }, side: 0, land: 0, guard: 0, fall: 0, fallV: 0, lastV: 0, lastY: 0, beat: 0, down: 0, pitch: 0, turn: 0, roll: 0, surge: 0, arms: [0, 0], fores: [0, 0] });

const TILT_V = 8, BACK_V = 260, LIMB = { leftArm: 'arm0', rightArm: 'arm1', head: 'head', leftLeg: 'legs', rightLeg: 'legs' };
// Something throws the trunk back (or forward, when k < 0). k: 0..1. slot: the part of the mech that took it.
export function jolt(g, k, slot) {
  g.tilt.v = clamp(g.tilt.v + k * 7.6, -TILT_V, TILT_V); g.back.v = clamp(g.back.v + k * 190, -BACK_V, BACK_V); g.drop.v += Math.abs(k) * 60;
  const limb = g.flinch[LIMB[slot]];
  if (limb) limb.v = clamp(limb.v + Math.sign(k) * (4 + 9 * Math.abs(k)), -14, 14);
}
// A weapon of an arm goes off. k: 0..1, how hard.
export const recoil = (g, arm, k) => { g.kicks[arm].v = Math.min(44, g.kicks[arm].v + 12 + 32 * k); };

// legs: see stride.js. who: what moves, there as well; fights: it is in the middle of a blow, turning: the body still turns.
export function stepGait(g, legs, who, style, h, alert = false) {
  const { side } = who, v = who.v / Math.max(1, who.full), grounded = !who.air, a = TAU * legs.phase, still = grounded ? 1 - legs.walk : 0;
  g.beat += h * (1.9 + 2.4 * g.guard);
  if (who.air) g.fallV = Math.max(0, -who.vy);
  const fell = g.fallV > 0 && grounded;
  if (fell) { g.land = clamp(0.35 + g.fallV / 650, 0, 1); g.drop.v += style.spring[0] * (36 + 0.25 * g.fallV); g.fallV = 0; } // the legs take the fall
  else legs.landed.forEach(() => { g.drop.v += style.stomp * TAU * style.spring[0] * (0.5 + 0.5 * legs.walk); }); // and every footfall
  g.land *= Math.exp(-2.6 * h);
  if (g.side && g.side !== side) { g.drop.v += 2.2 * TAU * style.spring[0]; g.tilt.v += 2.2; } // it throws its weight around
  g.side = side;
  const push = who.fights ? 0 : clamp((v - g.lastV) / h, -6, 6) * side; g.lastV = v; // it leans into a start and rocks when it stops
  const lean = who.dash ? (who.dash > 0 ? -0.36 : 0.24) : who.skims ? (who.brake ? 0.2 : -0.16) : who.air ? clamp(-v * side * 0.1 - 0.03, -0.16, 0.12) : -style.lean * clamp(v * side, -0.5, 1) * (who.fights ? 0 : 1) - who.lunge * 0.2 - push * 0.045;
  pull(g.drop, 0, g.land > 0.1 ? [style.spring[0] * 0.72, 0.5] : style.spring, h); g.drop.x = clamp(g.drop.x, -7, 34);
  pull(g.tilt, lean, who.dash ? [4.2, 0.8] : who.air ? [2.2, 0.8] : [2.4, 0.5], h); pull(g.back, 0, [3, 0.5], h);
  g.guard += ((alert && grounded ? 1 : 0) - g.guard) * (1 - Math.exp(-6 * h)); g.fall += ((grounded ? 0 : clamp(0.25 - who.vy / 420, -0.3, 1)) - g.fall) * (1 - Math.exp(-7 * h));
  for (const k of g.kicks) { pull(k, 0, [3.6, 0.62], h); k.x = clamp(k.x, -0.25, 1.15); }
  for (const k in g.flinch) pull(g.flinch[k], 0, k === 'legs' ? [2.6, 0.5] : [3.4, 0.4], h);
  const breath = Math.sin(g.beat), way = v * side < 0 ? -1 : 1, stride = Math.cos(a) * legs.walk * way, late = Math.cos(a - 0.7) * legs.walk * way, late2 = Math.cos(a - 1.1) * legs.walk * way, drop = g.drop.x, bow = drop * (0.006 + 0.007 * g.land);
  g.down = drop + Math.abs(g.flinch.legs.x) * 24 + still * (1 - Math.cos(g.beat) + 7 * g.guard) + (who.dash ? 7 : who.skims ? 5 : 0);
  g.pitch = clamp(g.tilt.x - bow - legs.walk * (style.nod * Math.cos(2 * a - 1.2) - style.nod * 0.25 * Math.cos(a - 0.4)) + still * (0.014 * breath - 0.05 * g.guard), -0.6, 0.5);
  if (who.air) g.pitch = clamp(g.pitch, -0.34, 0.3); // it keeps itself upright
  g.turn = stride * style.yaw; // of the hips; the shoulders go the other way
  g.roll = Math.sin(a) * legs.walk * style.roll; g.surge = -Math.sin(2 * a - 0.5) * legs.walk * way * style.surge + still * 1.4 * Math.sin(g.beat * 0.37);
  pull(g.head, g.pitch * 0.35 - g.drop.v * 0.0005, [3, 0.45], h);
  const lag = clamp((g.down - g.lastY) / h, -160, 160); g.lastY = g.down;
  pull(g.hang, lag * 0.0011 + (legs.walk * Math.cos(2 * a - 2.2)) * style.nod * 0.9, [2.6, 0.4], h);
  const open = g.fall * 0.5 + g.land * clamp(drop, 0, 24) * 0.03; // the arms balance a fall and its end
  g.arms = [-1, 1].map((s, i) => s * late * style.arm - g.tilt.x * 0.35 - open * (i ? 1 : 0.55) + g.hang.x * 1.2 + still * 0.035 * Math.sin(g.beat - 0.8 - i));
  g.fores = [-1, 1].map((s, i) => s * late2 * style.arm * 1.25 - g.tilt.x * 0.35 + legs.walk * style.elbow - open * (i ? 0.5 : 0.3) + g.hang.x * 2 + still * 0.05 * Math.sin(g.beat - 1.4 - i));
}
