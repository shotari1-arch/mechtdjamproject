// sim/body/pose.js - the pose the mech aims for this step: hips over the feet, lean into the
// motion, idle sway, gait swing, and on top of it thrust, dash and landing.
import { HANDLING } from '../../data/kits.js';
import { CYCLE } from '../../data/rig.js';
import { CH, CHANNELS } from './channels.js';
import { jumpSpeed } from './flight.js';
import { slopeAt } from './ground.js';
import { PI, TAU, clamp, cycle, lerp, smooth } from './math.js';
import { airborne } from './status.js';

// Hip height that gives the planted legs their resting bend, weighted by the load on each foot.
function hipOverFeet(body) {
  const { H, len: L } = body, hipX = body.x + body.out[CH.px] * body.turn, bend = body.stance.knee * PI / 180;
  const reach2 = L.thigh ** 2 + L.shin ** 2 + 2 * L.thigh * L.shin * Math.cos(bend);
  let sum = 0, acc = 0;
  for (const f of body.feet) {
    if (f.lying) continue;
    if (f.state === 'plant') f.hipY = body.groundY - f.ay + Math.sqrt(Math.max(reach2 - (hipX - f.ax) ** 2, (0.45 * L.leg) ** 2));
    if (f.load > 0.005 && f.hipY !== undefined) { acc += f.load * f.hipY; sum += f.load; }
  }
  return body.hipKeep = sum > 0.01 ? acc / sum : body.hipKeep || L.sole + L.ankle + L.leg * body.gait.hip;
}

// Crouch and push-off are one curve: the hips leave the ground already at take-off speed.
function hipChannel(body, h, idleDrop) {
  const { H, len: L, tuning: T } = body, spring = body.springs.hip, top = L.sole + L.ankle + L.leg * 0.985;
  const standing = hipOverFeet(body);
  if (body.phaseName === 'crouch') {
    if (!body.hopping) { body.hop.set(body.out[CH.hip] + body.comp, body.outV[CH.hip]); body.hopping = true; }
    spring.reset(body.hop.to(top + 0.03 * H * Math.min(1, body.jumpPower), jumpSpeed(body), T.jumpCrouch - body.phaseT + h, h));
    return spring.y - body.comp;
  }
  body.hopping = false;
  if (body.phaseName !== 'air') return spring.update(h, standing - idleDrop) - body.comp;
  const hip = body.fresh ? L.sole + L.ankle + L.leg * 0.95 : spring.y + (top - spring.y) * (1 - Math.exp(-6 * h));
  spring.reset(hip);
  return hip - body.comp;
}

function basePose(body, h) {
  const { H, springs: S, stance, style, tuning, time: t, facing } = body, P = body.targetBuf;
  const v = (body.moveV + body.pushV * 0.4) * facing / H, speed = Math.abs(body.moveV) / H;
  const air = body.phaseName === 'air', accel = body.accelX * facing / H;
  const gait = body.clocked ? smooth(0.08, 0.5, speed) : 0, still = 1 - gait;
  // Idle: two slow waves and a small breathing drop of the hips.
  const idle = body.base === 'ground' && !body.clocked && Math.abs(body.moveV) < 0.05 * H && Math.abs(body.pushV) < 0.08 * H;
  body.idleW += ((idle ? 1 : 0) - body.idleW) * (1 - Math.exp(-(idle ? 2.8 : 10) * h));
  const wave = body.idleW * (Math.sin(TAU * 0.27 * t + 0.4) * 0.70 + Math.sin(TAU * 0.46 * t + 1.8) * 0.30);
  const drop = (0.5 - 0.5 * Math.cos(TAU * 0.54 * t + 0.8)) * body.idleW * 0.0075 * style.idle * H, balance = wave * style.idle;
  P[CH.hip] = hipChannel(body, h, drop);
  const inertia = S.px.update(h, (air ? 0.25 : 1) * clamp(accel * (accel >= 0 ? 0.013 : 0.016), -0.070, 0.058) * H);
  P[CH.px] = lerp(0, wave * 0.016 * style.idle * H, body.idleW) + inertia
    + (body.clocked ? 0 : clamp(-body.pushV * facing / H * 0.02, -0.04, 0.04) * H);
  // Lean: speed, acceleration, the slope ahead and the crouch before a jump.
  const slope = clamp(slopeAt(body, body.x + facing * H * 0.08, 18) * facing, -0.5, 0.5);
  const slopeLean = (slope < 0 ? -slope * 0.32 : -slope * 0.14) * clamp(Math.abs(v) * 1.4 + 0.25, 0, 1.2);
  const crouch = body.phaseName === 'crouch' ? Math.sin(PI * clamp(body.phaseT / tuning.jumpCrouch, 0, 1)) : 0;
  const lean = S.lean.update(h, clamp(v * 0.052 + accel * 0.020 + slopeLean, -0.32, 0.44)
    + (crouch ? 0.34 * crouch * Math.min(1, 0.4 + body.jumpPower) : 0));
  // Steps off the clock still rock the torso from side to side.
  const swinging = !body.clocked && speed > 0.08 ? body.feet.findIndex(f => f.state === 'swing') : -1;
  const rock = swinging < 0 ? 0 : (swinging === 0 ? 1 : -1) * Math.sin(PI * clamp(body.feet[swinging].s, 0, 1)) * smooth(0.08, 0.40, speed);
  body.rock += (rock - body.rock) * (1 - Math.exp(-14 * h));
  const swing = k => cycle(CYCLE[k], body.phase) * gait * style.sway;
  P[CH.spine1] = lean * 0.75 + stance.spine1 * still + swing('spine1') + body.rock * 0.018 - balance * 0.015;
  P[CH.spine2] = lean * 1.15 + stance.spine2 * still + swing('spine2') + body.rock * 0.032 + balance * 0.020;
  P[CH.neck] = P[CH.spine2] * 0.45 + 0.08;
  P[CH.head] = S.head.update(h, 0.03 + clamp((body.headTurn - body.turn) * facing * 0.07, -0.09, 0.09));
  body.hipTwist = body.clocked ? Math.cos(TAU * body.phase) * gait : body.rock * 0.55;
  body.shoulderSwing = swing('sho');
  const back = v < 0 ? -1 : 1, arms = style.arms;
  for (const i of [0, 1]) {
    const mean = CYCLE.arm[0], angle = mean + (cycle(CYCLE.arm, body.phase + 0.5 * i) - mean) * back * gait * smooth(0.2, 0.9, speed);
    P[CH['arm' + i]] = S['arm' + i].update(h, arms.a[i] + clamp((angle + 0.075) / 0.23, -1, 1) * arms.swing * gait, 13);
    P[CH['fore' + i]] = P[CH['arm' + i]] + Math.max(0.05, S['fore' + i].update(h, arms.b[i], 13));
  }
  P[CH.twist] = balance * 0.05;
  P[CH.squash] = clamp(1 - body.comp / H * 0.35 + (air ? Math.abs(body.vy) / H * 0.012 : 0), 0.90, 1.05);
  if (body.base === 'getup') risingPose(body, P);
  return P;
}

// Getting up: every channel eases from a folded pose to the standing one, the hips first.
const FOLDED = [
  ['px', -0.05, 0], ['spine1', 0.55, 0.02], ['spine2', 1.05, 0.06], ['neck', 0.9, 0.09], ['head', 0.35, 0.10],
  ['arm0', 0.9, 0.08], ['fore0', 1.7, 0.08], ['arm1', 0.35, 0.08], ['fore1', 0.6, 0.08],
];
function risingPose(body, P) {
  const u = body.phaseT / body.tuning.getUpTime, L = body.len, rise = delay => smooth(0.40 + delay, 0.86 + delay, u);
  P[CH.hip] = lerp(L.sole + L.ankle + L.leg * 0.46, P[CH.hip], rise(0));
  for (const [name, folded, delay] of FOLDED) P[CH[name]] = lerp(name === 'px' ? folded * body.H : folded, P[CH[name]], rise(delay));
}

export function targetPose(body, h) {
  const P = basePose(body, h), d = body.drive, H = body.H;
  const v = body.moveV * body.facing / H, air = airborne(body), dashing = d.dash ? d.dash.dir * body.facing : 0;
  const lean = d.leanSpring.update(h, clamp((air ? v * .085 : v * .025) + dashing * .20 + (air ? clamp(body.vy / H * .03, -.05, .05) : 0), -.42, .50));
  P[CH.spine1] += lean * .55; P[CH.spine2] += lean * .8; P[CH.neck] += lean * .3;
  P[CH.hip] -= d.slide * .065 * H; P[CH.px] += -lean * .05 * H;
  if (d.landing) { // a hard landing folds the torso over the legs
    const u = d.landing.t / d.landing.dur, z = d.landing.force * smooth(0, .16, u) * (1 - smooth(.35, 1, u));
    P[CH.spine1] += z * .30; P[CH.spine2] += z * .42; P[CH.head] += z * .28;
    P[CH.arm1] += z * .35; P[CH.fore1] -= z * .55; P[CH.hip] -= z * .045 * H;
  }
  const out = d.reachOut.update(h, air || d.dash ? 1 : 0);
  if (air || d.dash) { // the free arm balances behind the body
    const a = lerp(.10, -.42 - Math.abs(lean) * .5, out);
    P[CH.arm1] = lerp(P[CH.arm1], a, out); P[CH.fore1] = lerp(P[CH.fore1], a + 1.05, out);
  }
  const [near, far] = body.legs;
  if (!near && !far) { P[CH.hip] = HANDLING.legless * H; return P; } // it sits on the ground, or hangs in the air until it lands
  if (!near || !far) P[CH.hip] -= HANDLING.limp * H * body.feet[near ? 1 : 0].load;
  if (body.base !== 'getup') P[CH.hip] = Math.max(P[CH.hip], .30 * H + body.comp * .5); // room for the shin and the foot
  return P;
}

// Smooths pose changes: after a switch the old pose fades out instead of popping.
export function inertialize(body, P, h) {
  const out = body.out, begin = body.blend;
  body.blend = 0;
  for (let i = 0; i < CHANNELS.length; i++) {
    if (begin && !body.fresh) body.blends[i].start(out[i] - P[i], body.outV[i], begin);
    const n = P[i] + body.blends[i].update(h);
    body.outV[i] = body.fresh ? 0 : clamp((n - out[i]) / h, -4 * body.H, 4 * body.H);
    out[i] = n;
  }
  return out;
}
