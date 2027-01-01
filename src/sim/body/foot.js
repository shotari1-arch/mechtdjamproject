// sim/body/foot.js - one foot: its geometry, planting, lifting, the swing and the pose in flight.
// A foot has a contact point cx, its ball (x, y), its ankle (ax, ay), a pitch and a facing `turn`.
import { dust, emit } from './events.js';
import { groundAt, slopeAt, sole } from './ground.js';
import { PI, clamp, lerp, pt, smooth, softPos } from './math.js';
import { predict } from './root.js';

// Offset (forward, up) in the frame of a foot turned and pitched like f.
export function footOffset(f, forward, up) {
  const c = Math.cos(f.pitch), s = Math.sin(f.pitch);
  return pt((forward * c + up * s) * f.turn, -(up * c - forward * s));
}

// Rebuilds the foot from its contact: toes up it rolls over the heel, otherwise it stands on the ball.
export function fromContact(body, f) {
  const L = body.len;
  if (f.pitch < 0) {
    const hx = f.cx - L.solid * f.turn, hy = sole(body, hx), ball = footOffset(f, L.solid, 0), ankle = footOffset(f, L.heel, L.ankle);
    f.x = hx + ball.x; f.y = hy + ball.y; f.ax = hx + ankle.x; f.ay = hy + ankle.y;
  } else { f.x = f.cx; f.y = sole(body, f.cx); fromBall(body, f); }
}
function fromBall(body, f) {
  const a = footOffset(f, -body.len.foot, body.len.ankle);
  f.ax = f.x + a.x; f.ay = f.y + a.y;
}
export function fromAnkle(body, f) {
  const a = footOffset(f, -body.len.foot, body.len.ankle);
  f.x = f.ax - a.x; f.y = f.ay - a.y;
}

// Foot strike. The stomp compresses both legs.
export function plant(body, f, x, power, pitch = 0) {
  Object.assign(f, { state: 'plant', free: false, lying: false, cx: x, pitch, s: 0, liftDrop: 0, gliding: false });
  f.turn = Math.sign(f.turn) || body.facing;
  fromContact(body, f);
  if (power > 0.1) dust(body, x, groundAt(body, x), power, -Math.sign(body.moveV + body.pushV));
  if (body.fresh) return;
  body.compV += body.style.stomp * body.H;
  if (body.style.stomp > 0.2) dust(body, x, groundAt(body, x), 1.1, 0);
  if (!body.clocked && Math.abs(body.moveV) > 0.08 * body.H && Math.abs(body.pushV) < 0.25 * body.H) body.stepPause = 0.085;
  emit(body, 'footstep', { x, foot: body.feet.indexOf(f), speed: Math.abs(body.moveV + body.pushV) });
}

// Starts a swing. phase0: gait phase at lift-off; duration > 0 makes it a free step off the clock.
export function lift(body, f, phase0, duration = 0) {
  f.liftDrop = f.curDrop || 0; f.liftT = 0;
  f.from.x = f.ax; f.from.y = f.ay; f.turn0 = f.turn; f.turnTo = body.facing;
  f.to.set = false;
  Object.assign(f, { state: 'swing', s: 0, p0: phase0, free: duration > 0, dur: duration, gliding: false });
}

// Where foot i stands when the mech is at rest.
export function homeX(body, i) {
  const spread = body.stance.spread;
  return body.x + body.facing * ((i === body.leadFoot ? spread : -spread) * body.H + body.len.foot * 0.5);
}

// Ankle position and pitch of the coming foot strike.
function strikePoint(body, f, dir) {
  const L = body.len, pitch = clamp(Math.atan(slopeAt(body, f.to.x, 12)) * dir, -0.52, 0.52), foot = { pitch, turn: dir };
  f.landPitch = pitch;
  if (pitch > 0) { const a = footOffset(foot, -L.foot, L.ankle); return pt(f.to.x + a.x, sole(body, f.to.x) + a.y); }
  const heelX = f.to.x - L.solid * dir, a = footOffset(foot, L.heel, L.ankle);
  return pt(heelX + a.x, sole(body, heelX) + a.y);
}

// Piston step: quick up, level across, accelerating down; the toes droop on the way.
const pistonHeight = u => (u < 0.70 ? smooth(0, 0.34, u) : 1 - ((u - 0.70) / 0.30) ** 2);

// s: swing progress 0..1, remain: seconds to the strike.
export function swing(body, f, i, s, remain, gait, h) {
  const { H, len: L, tuning: T } = body, reach = 0.66 * L.leg, dir = f.turnTo;
  if (s < 0.3) f.turnTo = body.facing; // a later turn waits for the next step
  f.turn = lerp(f.turn0, f.turnTo, smooth(0.1, 0.8, s));
  const ahead = predict(body, f.free ? remain + 0.05 : remain);
  if (s < 0.85 || !f.to.set) { // just before the strike the target is frozen
    if (f.free) f.to.x = homeX(body, i) + ahead.x * T.overshoot;
    else f.to.x = body.x + ahead.x + clamp(ahead.v * gait.T * gait.duty / 2 + T.raibertK * (ahead.v - body.want), -reach, reach) + dir * (L.foot * 0.5);
    f.to.set = true;
  }
  const to = strikePoint(body, f, dir), tau = remain + h, [X, Y, P] = f.glides, piston = body.style.piston;
  const height = (f.lying ? 0.05 : piston.lift * clamp(Math.abs(to.x - f.from.x) / H / 0.12, 0.35, 1)) * H;
  const droop = u => piston.droop * clamp(height / (0.06 * H), 0, 1) * Math.sin(PI * u) ** 2 * (1 - 0.7 * u);
  const arc = u => height * pistonHeight(u);
  if (!f.gliding) { // take over the position and the speed the foot already has
    const D = f.free ? f.dur : (1 - f.p0) * gait.T, s0 = Math.max(0, s - h / D), dt = Math.max(1e-6, (s - s0) * D);
    X.set(f.ax, f.vx);
    Y.set(f.ay + body.airY + arc(s0), f.vy + (arc(s) - arc(s0)) / dt);
    P.set(f.pitch - droop(s0), f.vp - (droop(s) - droop(s0)) / dt);
    f.gliding = true;
  }
  f.ax = X.to(to.x, 0, tau, h);
  f.ay = Y.to(to.y, 0, tau, h) - arc(s) - body.airY;
  f.pitch = P.to(f.landPitch, 0, tau, h) + droop(s);
  fromAnkle(body, f);
  keepClear(body, f, s);
  if (s >= 1) f.to.set = false;
}

export const soleGap = (body, f) => clamp((sole(body, f.x) - f.y) / Math.max(1e-3, body.len.toes * 1.1), 0, 1);

// A swinging foot does not cut through the ground.
function keepClear(body, f, s) {
  const { H, len: L } = body, heel = footOffset(f, -L.heel, -L.ankle);
  const toe = f.pitch > 0 ? f.pitch * 0.75 * soleGap(body, f) : f.pitch, tipDrop = Math.max(0, Math.sin(toe)) * L.toes;
  const low = softPos(
    Math.max(f.y + tipDrop - sole(body, f.x), f.ay + heel.y - sole(body, f.ax + heel.x)) + 0.006 * H * Math.sin(PI * s),
    0.012 * H * clamp(Math.min(s, 1 - s) * 7, 0, 1),
  );
  if (low > 0) { f.ay -= low; f.y -= low; }
}

// In flight the feet trail behind the motion and reach for the ground just before touch-down.
export function airFeet(body, h) {
  const d = body.drive, { H, len: L } = body, v = body.moveV * body.facing / H, vUp = body.vy / H;
  const contactIn = body.vy < -40 ? body.airY / -body.vy : 9, prepare = smooth(.42, .10, contactIn);
  const trail = d.legDrag.update(h, clamp(-v * .050, -.24, .20)), k = 1 - Math.exp(-(prepare > .3 ? 16 : 10) * h);
  const sway = d.hover ? Math.sin(body.time * 2.3) * .012 : 0, dashing = d.dash ? 1 : 0;
  body.feet.forEach((f, i) => {
    if (f.state !== 'air') return;
    const side = i ? 1 : -1;
    const forward = lerp((i ? .085 : -.055) + trail * (1 + .15 * side) + dashing * -.05 * Math.sign(v || 1), side * body.stance.spread + L.foot * .5 / H, prepare);
    const up = lerp(.055 + (i ? .05 : .015) + sway * side + dashing * .05 + clamp(-vUp * .012, -.01, .035) + Math.abs(trail) * .22, .012, prepare);
    f.air.x += (forward * H - f.air.x) * k;
    f.air.y += (L.sole + up * H - f.air.y) * k;
    f.turn = body.turn;
    f.pitch = lerp(f.pitch, lerp(.42 + clamp(-trail * 1.1, -.35, .5), 0, prepare), k);
    f.x = body.x + f.air.x * body.turn;
    f.y = Math.min(sole(body, f.x), d.feetY - f.air.y);
    fromBall(body, f);
  });
}
