// sim/body/flight.js - leaving the ground, thrust against gravity, hover, dash and touch-down.
import { ENERGY, GRAVITY, HANDLING, LANDING } from '../../data/kits.js';
import { legShare, spend } from './drive.js';
import { dust, emit } from './events.js';
import { plant } from './foot.js';
import { groundAt, stepOff } from './ground.js';
import { TAU, clamp, pt } from './math.js';
import { airborne, operational } from './status.js';

// Hover is a height controller with limited thrust; it exists only in the air.
export function setHover(body, on) {
  const d = body.drive;
  if (on && (!airborne(body) || !legShare(body))) return false;
  if (on && !d.hover) d.hoverY = null;
  return (d.hover = !!on);
}

// Dash along the world direction dir (-1 or 1). boost: with its burst of speed. Returns false when it cannot start.
export function dash(body, dir, boost = true) {
  const d = body.drive, kit = body.kit;
  const ready = operational(body) && body.phaseName !== 'crouch' && d.dashCd <= 0 && d.overheat <= 0 && d.energy >= ENERGY.dashMin * body.gain.dashCost;
  if (!dir || !ready || !legShare(body)) return false;
  if (d.landing && d.landing.t < d.landing.dur * LANDING.dashAfter) return false; // the legs take the landing first
  dir = Math.sign(dir);
  d.landing = null;
  if (boost) d.dash = { dir, t: 0, v: dir * kit.dashSpeed, a: kit.dashSpeed / kit.dashRamp };
  d.dashCd = kit.dashCd;
  spend(body, ENERGY.dash * body.gain.dashCost);
  body.springs.turn.set(kit.turnRateFast, 1, 0);
  body.compV += 0.35 * body.H;
  emit(body, 'dash', { x: body.x, y: body.pose.mid.y, dir });
  return true;
}

// A dash of a skill: no energy, its own speed [units/s] and time, whatever the legs are doing.
export function charge(body, dir, speed, time) {
  body.drive.landing = null;
  body.drive.dash = { dir, t: 0, v: dir * speed, a: speed / body.kit.dashRamp, time };
  body.springs.turn.set(body.kit.turnRateFast, 1, 0);
}
// Throws the mech into the air at this velocity [units/s, up].
export function jumpAway(body, vx, vy) {
  if (!airborne(body)) { stepOff(body); body.airY = Math.max(body.airY, 1); body.drive.feetY -= 1; }
  body.drive.landing = null;
  body.vy = vy; body.moveV = vx;
}

// Leg compression: a damped spring that footfalls, recoil and landings push.
function stepCompression(body, h, max) {
  const [f, zeta] = body.tuning.compress, w = TAU * f;
  body.compV += (-w * w * body.comp - 2 * zeta * w * body.compV) * h;
  body.comp = clamp(body.comp + body.compV * h, -0.04 * body.H, max * body.H);
}

export function stepJump(body, h) {
  const d = body.drive;
  d.thrust *= Math.exp(-14 * h);
  if (airborne(body)) fly(body, h);
  else {
    stepLegs(body, h);
    if (airborne(body)) d.feetY = body.groundY - body.airY;
  }
}

// Thrust ordered this step, in units/s^2.
function thrust(body) {
  const d = body.drive, { orders } = body, limit = body.kit.thrust, able = d.overheat <= 0 && legShare(body) > 0;
  if (orders.up && able) return clamp((body.kit.climb - body.vy) * 7 + GRAVITY, 0, limit);
  if (d.hover && able) {
    if (d.hoverY === null && Math.abs(body.vy) < 30) d.hoverY = d.feetY; // first sheds speed, then anchors
    const climb = (d.hoverY === null ? 0 : d.feetY - d.hoverY) * HANDLING.hoverStiffness;
    return clamp((climb - body.vy) * 7 + GRAVITY, 0, limit);
  }
  return d.dash ? GRAVITY * HANDLING.dashLift : 0;
}

function fly(body, h) {
  const d = body.drive, limit = body.kit.thrust;
  body.phaseT += h;
  stepCompression(body, h, 0.19);
  const c = thrust(body);
  if (c > 0 && !d.dash) spend(body, ENERGY.climb * body.kit.climbCost * c / limit * h);
  d.thrust = Math.max(d.thrust, c / limit);
  body.vy += (c - GRAVITY - (body.orders.down ? HANDLING.fastFall * GRAVITY : 0)) * h;
  body.vy = Math.max(body.vy, -HANDLING.fallCap);
  d.feetY -= body.vy * h;
  body.groundY = groundAt(body, body.x);
  body.airY = body.groundY - d.feetY;
  if (body.airY <= 0 && body.vy < 0) touchDown(body);
}

function touchDown(body) {
  const d = body.drive, v = -body.vy, m = body.kit.massRatio;
  const force = clamp((v - LANDING.softV) / (LANDING.hardV - LANDING.softV), 0, 1) * clamp(m ** 0.4, 0.8, 1.25);
  d.feetY = body.groundY;
  body.airY = 0; body.vy = 0; d.hover = false;
  body.compV += v * 1.15 * m ** 0.2;
  body.phaseName = 'land'; body.phaseT = 0; // before the feet are planted: they stand on this surface now
  for (const f of body.feet) if (f.state === 'air') plant(body, f, f.x, 0);
  d.landing = { t: 0, force, dur: LANDING.lockBase + LANDING.lockFull * force * m ** 0.5, v };
  emit(body, 'land', { x: body.x, y: body.groundY, speed: v, force });
}

// Everything between "standing" and "in the air": crouch and take-off, settling, getting up.
function stepLegs(body, h) {
  const T = body.tuning;
  stepCompression(body, h, 0.27);
  if (body.base === 'ground') body.airY = Math.max(0, body.airY - 3.2 * body.H * h);
  if (body.base === 'getup') {
    body.phaseT += h;
    if (body.phaseT > T.getUpTime * 0.42) body.phaseName = 'rise';
    if (body.phaseT >= T.getUpTime) { body.base = 'ground'; body.phaseName = ''; emit(body, 'getUpEnd'); }
  }
  if (body.base !== 'jump') return;
  body.phaseT += h;
  if (body.phaseName === 'crouch' && body.phaseT >= T.jumpCrouch) takeOff(body, h);
  else if (body.phaseName === 'land' && body.phaseT > 0.16) { body.base = 'ground'; body.phaseName = ''; }
}

export const jumpSpeed = body => Math.sqrt(2 * body.tuning.gravity * body.H * body.tuning.jumpHeight * body.H * body.jumpPower);

function takeOff(body, h) {
  const g = body.tuning.gravity * body.H;
  body.phaseName = 'air'; body.phaseT = 0; body.clocked = false;
  body.vy = jumpSpeed(body);
  body.airY = Math.max(0, body.vy * h - 0.5 * g * h * h);
  body.vy -= g * h;
  for (const f of body.feet) {
    if (f.state === 'plant') dust(body, f.x, f.y + body.len.sole, 0.7, 0);
    f.state = 'air'; f.free = false; f.curDrop = 0; f.liftDrop = 0;
    f.air = pt((f.x - body.x) * body.facing, body.groundY - body.airY - f.y);
  }
  emit(body, 'takeoff');
}
