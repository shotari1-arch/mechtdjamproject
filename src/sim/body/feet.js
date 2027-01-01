// sim/body/feet.js - both feet together: the gait clock, rescue steps, and the slide of a dash.
import { HANDLING } from '../../data/kits.js';
import { fromContact, homeX, lift, plant, soleGap, swing } from './foot.js';
import { slopeAt, sole } from './ground.js';
import { clamp, lerp, mod1, smooth } from './math.js';
import { predict } from './root.js';

// Gait parameters at speed v [H/s], interpolated from the table.
export function gaitAt(body, v) {
  const table = body.kit.gait;
  let k = 0;
  while (k < table.length - 2 && v > table[k + 1].v) k++;
  const a = table[k], b = table[k + 1], t = clamp((v - a.v) / (b.v - a.v), 0, 1), out = {};
  for (const n in a) out[n] = lerp(a[n], b[n], t);
  return out;
}

export function stepFeet(body, h) {
  const d = body.drive, H = body.H;
  const sliding = (body.base === 'ground' || body.phaseName === 'land')
    && (d.dash || !d.commit && Math.abs(body.moveV) > HANDLING.slideAbove * body.kit.walk * H);
  d.slide += ((sliding ? 1 : 0) - d.slide) * (1 - Math.exp(-(sliding ? 18 : 9) * h));
  if (sliding) { slideFeet(body, h); return; }
  const gait = body.gait = gaitAt(body, Math.abs(body.moveV + body.pushV) / H);
  runClock(body, gait, h);
  body.feet.forEach((f, i) => stepFoot(body, f, i, gait, h));
  if (body.base === 'getup') {
    for (const f of body.feet) if (f.lying && f.state === 'plant' && (f.wait -= h) <= 0) lift(body, f, 0, 0.42);
  } else rescueStep(body, h);
  if (body.clocked) joinClock(body);
  for (const f of body.feet) keepNear(body, f);
}

// Above a crawl the legs follow a clock (phase 0..1, the feet half a cycle apart).
function runClock(body, gait, h) {
  const T = body.tuning, F = body.feet, v = body.moveV + body.pushV;
  const on = body.base !== 'getup' && Math.abs(body.moveV) / body.H > (body.clocked ? T.shuffleMax * 0.85 : T.shuffleMax);
  if (on && !body.clocked) {
    let i = F.findIndex(f => f.state === 'swing'), p = gait.duty;
    if (i >= 0) { p = gait.duty + (1 - gait.duty) * Math.min(F[i].s, 0.5); lift(body, F[i], p); } // same foot, new target
    else i = (F[0].cx - F[1].cx) * Math.sign(v) < 0 ? 0 : 1;                                     // the rear foot goes first
    body.phase = mod1(p - 0.5 * i);
    F.forEach((f, j) => { f.lastP = mod1(body.phase + 0.5 * j); });
  } else if (!on && body.clocked) {
    for (const f of F) if (f.state === 'swing') { f.free = true; f.s = Math.min(f.s, 0.55); f.dur = Math.max(T.stepTimeFast, (1 - f.p0) * gait.T); }
    const lead = F.findIndex(f => f.state === 'swing');
    body.leadFoot = lead >= 0 ? lead : (F[1].cx - F[0].cx) * body.facing >= 0 ? 1 : 0;
  }
  body.clocked = on;
  if (on) body.phase = mod1(body.phase + h / gait.T);
}

function stepFoot(body, f, i, gait, h) {
  const on = body.clocked, p = mod1(body.phase + 0.5 * i), duty = gait.duty, L = body.len;
  if (f.state === 'swing') {
    if (f.free) f.s += h / f.dur;
    else f.s = p < f.lastP ? 1 : Math.max(f.s, (p - f.p0) / (1 - f.p0)); // the phase wraps at the strike
    swing(body, f, i, Math.min(f.s, 1), f.free ? (1 - f.s) * f.dur : (1 - p) * gait.T, gait, h);
    const speed = Math.abs(body.moveV + body.pushV) / body.H;
    if (f.s >= 1) plant(body, f, f.to.x, f.lying ? 0.4 : smooth(1.0, 2.4, speed) * 0.7, f.landPitch);
  } else if (on && p >= duty && p < duty + 0.5 * (1 - duty)) lift(body, f, p);
  // Share of the weight on this foot: shifts during double support.
  const phi = clamp(p / duty, 0, 1), shift = clamp((duty - 0.5) / duty, 0.05, 0.4);
  const load = f.state !== 'plant' ? 0 : on ? Math.max(0.02, smooth(0, shift, phi) * (1 - smooth(1 - shift, 1, phi))) : 1;
  f.load += (load - f.load) * (on ? 1 : 1 - Math.exp(-13 * h));
  const side = Math.sign(f.turn) || body.facing;
  if (f.state === 'plant' && !f.lying) { // the sole settles flat on the slope (critically damped)
    const roll = clamp(Math.atan(slopeAt(body, f.cx, 12)) * side, -0.52, 0.52);
    const w = on ? 60 : 17, x = f.pitch - roll, j = f.vp + w * x, ex = Math.exp(-w * h);
    f.pitch = roll + (x + j * h) * ex; f.vp = (f.vp - w * j * h) * ex;
    fromContact(body, f);
  }
  const gap = soleGap(body, f), slope = clamp(Math.atan(slopeAt(body, f.x, 10)) * side, -0.52, 0.52);
  const toe = f.pitch > slope ? (f.state === 'plant' ? slope : lerp(slope, f.pitch * 0.75, gap)) : f.pitch;
  f.toe += (toe - f.toe) * (1 - Math.exp(-22 * h));
  f.lastP = p;
}

// Off the clock a foot too far from its place steps there, faster when the body is being thrown.
function rescueStep(body, h) {
  const H = body.H, T = body.tuning, F = body.feet, v = body.moveV + body.pushV;
  const reeling = body.stepDelay > 0;
  if (reeling) body.stepDelay = Math.max(0, body.stepDelay - h);
  const resting = body.stepPause > 0 && Math.abs(body.pushV) < 0.25 * H
    && F.every((f, i) => f.state === 'plant' && Math.abs(homeX(body, i) - f.cx) < 0.14 * H);
  if (body.stepPause > 0) body.stepPause = Math.max(0, body.stepPause - h);
  if (body.clocked || body.phaseName === 'land' || reeling || resting) return;
  const fast = smooth(0.5, 1.9, Math.abs(v) / H), dur = lerp(T.stepTime, T.stepTimeFast, fast);
  if (F.some(f => f.state !== 'plant' && f.s < (fast > 0.5 ? 0.7 : 1))) return;
  const dir = Math.abs(v) > 0.12 * H ? Math.sign(v) : 0, error = i => homeX(body, i) + predict(body, dur).x * T.overshoot - F[i].cx;
  let pick = -1, worst = T.stepThreshold * H;
  F.forEach((f, i) => {
    if (f.state !== 'plant') return;
    const e0 = error(i);
    let e = Math.abs(e0) + (f.turn * body.facing < 0 ? H : 0);
    if (e > worst && dir && Math.sign(f.cx - F[1 - i].cx) === dir && e0 * dir > 0) e += 0.10 * H;
    if (e > worst) { worst = e; pick = i; }
  });
  if (pick >= 0) lift(body, F[pick], 0, lerp(dur, T.stepTimeFast, smooth(0.13, 0.30, Math.abs(error(pick)) / H)));
}

// A free step that falls into its own swing window continues on the clock.
function joinClock(body) {
  body.feet.forEach((f, i) => {
    const p = (body.phase + .5 * i) % 1;
    if (f.state === 'swing' && f.free && p > body.gait.duty && f.s < .9) { f.free = false; f.p0 = (p - f.s) / (1 - f.s); f.lastP = p; }
  });
}

// No foot stays behind on a ledge the mech has already left.
function keepNear(body, f) {
  const H = body.H, feetY = body.drive.feetY;
  const dy = clamp(f.y, feetY - .24 * H, feetY + .30 * H) - f.y;
  f.y += dy; f.ay += dy;
  const dx = clamp(f.ax - body.x, -.50 * H, .50 * H) - (f.ax - body.x);
  if (dx) { f.x += dx; f.ax += dx; f.cx += dx; f.from.x += dx; }
}

// Dash on the ground: both feet slide along with the body on the ground profile.
function slideFeet(body, h) {
  const H = body.H, v = body.moveV + body.pushV, heading = Math.sign(body.moveV || 1) * body.facing;
  body.clocked = false;
  body.gait = gaitAt(body, 0);
  body.feet.forEach((f, i) => {
    if (f.state !== 'plant') Object.assign(f, { raise: Math.max(0, sole(body, f.x) - f.y), state: 'plant', free: false, gliding: false, cx: f.x, s: 0 });
    const home = body.x + body.facing * ((i === body.leadFoot ? 1 : -1) * (body.stance.spread + .045) + .03 * -heading) * H + body.facing * body.len.foot * .5;
    f.cx += v * h;
    f.cx += (home - f.cx) * (1 - Math.exp(-9 * h));
    f.turn = Math.sign(body.turn) || body.facing;
    f.load = 1; f.lying = false;
    const slope = clamp(Math.atan(slopeAt(body, f.cx, 12)) * f.turn, -.5, .5);
    f.pitch += (slope - f.pitch) * (1 - Math.exp(-20 * h));
    f.toe = f.pitch; f.vp = 0;
    fromContact(body, f);
    f.raise = (f.raise || 0) * Math.exp(-16 * h);
    f.y -= f.raise; f.ay -= f.raise;
  });
}
