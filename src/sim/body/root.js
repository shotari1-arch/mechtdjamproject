// sim/body/root.js - horizontal motion of the body: drive, shoves, ground height, facing.
import { HANDLING, LANDING } from '../../data/kits.js';
import { collideWalls, followGround, groundAt } from './ground.js';
import { PI, clamp, lerp } from './math.js';
import { airborne, operational } from './status.js';

export function face(body, dir) {
  if (operational(body) && dir) body.facing = dir < 0 ? -1 : 1;
}

export function stepRoot(body, h) {
  const d = body.drive, air = airborne(body);
  if (air && body.pushV) { body.moveV += body.pushV; body.pushV = 0; } // no friction to eat a shove
  let goal = body.moveTarget, jerk = body.tuning.jerk;
  if (d.dash) { goal = d.dash.v; jerk = HANDLING.dashJerk; } else if (d.commit) { goal = d.commit.v; jerk = HANDLING.dashJerk; }
  else if (d.landing && d.landing.force > LANDING.plantForce && !air) goal = 0;
  move(body, goal, jerk, h);
  followFeet(body, h);
  turnToFacing(body, h);
  if (operational(body)) collideWalls(body, h);
  if (body.base === 'ground') followGround(body, h);
  else if (!airborne(body)) d.feetY = groundAt(body, body.x);
}

function move(body, goal, jerk, h) {
  const H = body.H, air = body.phaseName === 'air';
  const want = body.want = body.base === 'getup' || (air && body.pushV) ? 0 : goal;
  const limit = accelLimit(body, want), v0 = body.moveV, dv = want - v0;
  body.moveA += (clamp(dv / (jerk * 3), -limit, limit) - body.moveA) * (1 - Math.exp(-h / jerk));
  body.moveV += Math.abs(dv) < 0.5 && Math.abs(body.moveA) < 30 ? dv : body.moveA * h;
  body.accelX = lerp(body.accelX, (body.moveV - v0) / h, 0.15);
  for (const q of body.pushQ) { // hits spread their shove over a few steps
    q.t = Math.min(q.dur, q.t + h);
    const u = q.t / q.dur, done = u * u * (3 - 2 * u), part = done - q.done;
    q.done = done;
    body.pushV += q.dv * part; body.hitPx.v += q.pxV * part; body.compV += q.compV * part;
  }
  body.pushQ = body.pushQ.filter(q => q.t < q.dur);
  body.pushV *= Math.exp(-body.tuning.pushFriction * h * (air ? 0.2 : 1));
  if (Math.abs(body.pushV) < 1 && !body.pushQ.length) body.pushV = 0;
  // Between clocked strides the body advances in pulses, in step with the swinging foot.
  let pulse = 1;
  if (body.base === 'ground' && !body.clocked && Math.abs(body.moveV) > 0.08 * H) {
    const swinging = body.feet.find(f => f.state === 'swing');
    pulse = swinging ? 0.82 + 0.42 * Math.sin(PI * clamp(swinging.s, 0, 1)) : 0.72;
  }
  body.pulse += (pulse - body.pulse) * (1 - Math.exp(-16 * h));
  body.x += (body.moveV * body.pulse + body.pushV) * h;
}

// The hips rest on the ground between the planted feet, so a ledge lifts the body gradually.
function followFeet(body, h) {
  let gy = groundAt(body, body.x);
  if (body.base === 'ground') {
    const planted = body.feet.filter(f => f.state === 'plant').map(f => groundAt(body, f.cx));
    if (planted.length === 2) gy = lerp(Math.min(...planted), Math.max(...planted), 0.68);
    else if (planted.length === 1) gy = lerp(gy, planted[0], 0.45);
  }
  body.groundY = body.fresh ? gy : lerp(body.groundY, gy, 1 - Math.exp(-14 * h));
}

// The head leads, the torso follows after a short delay.
function turnToFacing(body, h) {
  if (body.facing !== body.lastFacing) {
    if (!body.fresh && Math.sign(body.turn) !== body.facing) body.turnDelay = body.tuning.headLead;
    body.lastFacing = body.facing;
  }
  body.headTurn = clamp(body.springs.headTurn.update(h, body.facing), -1, 1);
  if (body.turnDelay > 0) body.turnDelay = Math.max(0, body.turnDelay - h);
  else body.turnTarget = body.facing;
  body.turn = clamp(body.springs.turn.update(h, body.turnTarget), -1, 1);
}

// Largest acceleration toward the speed `want`, depending on what drives the mech right now.
export function accelLimit(body, want) {
  const kit = body.kit, H = body.H, d = body.drive, m = kit.massRatio;
  const speedingUp = Math.abs(want) > Math.abs(body.moveV) && want * body.moveV >= 0;
  if (d.dash) return d.dash.a;
  if (d.commit) return HANDLING.stepAccel * H;
  if (airborne(body)) return want ? (speedingUp ? HANDLING.airAccel / m : HANDLING.airBrake / m) * H : HANDLING.airGlide * H;
  if (Math.abs(body.moveV) > HANDLING.skidAbove * kit.walk * H) return HANDLING.skidBrake * H / m ** 0.35;
  return (speedingUp ? kit.accel : kit.brake) * H;
}

// Where the body will be, relative to now, and how fast, t seconds ahead.
export function predict(body, t) {
  const c = body.tuning.pushFriction, k = Math.exp(-c * t), dv = body.want - body.moveV, a = accelLimit(body, body.want);
  const t1 = Math.min(t, Math.abs(dv) / a), v1 = body.moveV + Math.sign(dv) * a * t1;
  let pushV = 0;
  for (const q of body.pushQ) pushV += q.dv * (1 - q.done);
  pushV = body.pushV + pushV;
  return { x: (body.moveV + v1) / 2 * t1 + v1 * (t - t1) + pushV * (1 - k) / c, v: v1 + pushV * k };
}
