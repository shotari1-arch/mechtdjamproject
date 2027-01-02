// render/pixel/stride.js - the legs of a painted machine. A foot lands ahead, holds its place on the street while the body
// passes over it, rolls off over its toes and is carried forward; in flight the legs trail, climb and reach for the ground.
// Game pixels. `who` is what moves (see moverOf in rigPose.js for the mech, elitePose.js for elites):
//   x, side, v, vy (up)   base: the street under it, feetY: its soles in the air, ground(x): the street there
//   pace: share of its full speed, phase: of the step cycle or null off it, period: [s] of one, legs: [it has them]
//   air, lands: it has just come down, dash: -1, 0 or 1 to where it faces, skims: still too fast for its legs, brake: and it wants to stop, wide: [px] each foot stands apart, hurry: 0..1 its steps are short in time,
//   fights: it is in the middle of a blow, sinks: [px] its hips may come down in it, lunge: -1, 0 or 1 to where it faces
// Only reads `who`; no Canvas.
import { STRIDE } from '../../data/gaits.js';
import { TAU, clamp, lerp } from './palette.js';

const smooth = t => t * t * (3 - 2 * t), mod = a => a - Math.floor(a), ease = (r, h) => 1 - Math.exp(-r * h);
const foot = () => ({ mode: 'plant', sole: null, y: 0, turn: 0, lift: 0, s: 0, from: 0, fromY: 0, fromTurn: 0, to: null, t: 0, dur: 0, p0: 0, free: false, rel: null, ankle: { x: 0, y: 0 } });
// walk: 0..1 it walks, duty: of its steps now, active: 0..1 the legs are at work, span: [px] the body passes over a foot that stands.
export const createStride = () => ({ walk: 0, duty: STRIDE.creep, active: 0, span: 0, phase: 0, feet: [foot(), foot()], landed: [], touch: false });

// The ankle of a foot whose sole stands at x: it rolls over its ball, toes down (turn < 0), or over its heel.
function ankleOf(leg, x, y, turn, side) {
  const pivot = turn < 0 ? leg.ball : -leg.heel, c = Math.cos(turn), s = Math.sin(turn);
  return { x: x + side * (pivot - pivot * c - leg.high * s), y: y + pivot * s - leg.high * c };
}
// Where the foot of leg i stands at rest.
const homeOf = (fit, who, i) => who.x + who.side * (fit.legs[i].ankle[0] + (i === who.lead ? who.wide : -who.wide * 0.6));
const hipX = (fit, who, i) => who.x + who.side * fit.legs[i].hip[0] * STRIDE.hips;
// The street in the lane of a leg.
const streetAt = (leg, who, x) => who.ground(x) + leg.lane;

function plant(g, f, i, sole, y) { Object.assign(f, { mode: 'plant', sole, y, lift: 0, s: 0, free: false }); g.landed.push(i); }
function release(f, free, dur = 0, p0 = 0) { Object.assign(f, { mode: 'swing', from: f.sole, fromY: f.y, fromTurn: f.turn, s: 0, t: 0, free, dur, p0, to: null }); }

// Hangs from the hips: [ahead, down] of each leg goes after the pose of the moment.
function hang(g, fit, who, style, h) {
  const air = style.air || STRIDE.air, up = clamp(who.vy / 260, 0, 1), down = clamp(-who.vy / 260, 0, 1), near = who.air && who.vy < -30 ? smooth(clamp(1.25 - (who.base - who.feetY) / -who.vy / 0.2, 0, 1)) : 0;
  g.feet.forEach((f, i) => {
    const leg = fit.legs[i], k = i === fit.front ? 0 : 1, R = leg.reach, at = name => air[name][k];
    let [x, y] = [0, 1].map(c => at('top')[c] * (1 - up - down) + at('up')[c] * up + at('down')[c] * down);
    if (who.air && !who.dash) x -= clamp(who.v * who.side / 1400, -0.16, 0.2) * (1 - near);
    if (who.dash) [x, y] = at(who.dash > 0 ? 'dash' : 'back'); else if (!who.air) [x, y] = at(who.brake ? 'brake' : 'top');
    const floor = (fit.floor + leg.lane - leg.hip[1] - leg.high) / R;
    x = lerp(x, (leg.ankle[0] - leg.hip[0]) / R, near); y = lerp(y, floor, near);
    if (!who.air) y = Math.min(y, floor - 0.07); // over the street, not on it
    if (!f.rel) { const ax = (f.ankle.x - hipX(fit, who, i)) * who.side / R; f.rel = [ax, clamp(floor - (who.base + leg.lane - leg.high - f.ankle.y) / R, 0.2, 1)]; }
    const r = ease(who.dash ? 17 : near ? 20 : 9 + 3 * k, h);
    f.rel[0] += (x - f.rel[0]) * r; f.rel[1] += (y - f.rel[1]) * r;
    f.turn += ((near ? 0.05 : who.brake && !k ? 0.3 : -0.5) * (leg.ball ? 1 : 0) - f.turn) * r;
    f.mode = 'air'; f.y = null; f.lift = 0;
    f.ankle = { x: hipX(fit, who, i) + who.side * f.rel[0] * R, y: who.feetY - fit.floor + leg.hip[1] + f.rel[1] * R };
    f.sole = f.ankle.x + who.side * (leg.high * Math.sin(f.turn));
  });
}

// On its way: from where it left to where it will land.
function swing(g, fit, who, style, i, h) {
  const f = g.feet[i], leg = fit.legs[i], p = mod(g.phase + 0.5 * i), on = who.phase !== null, dir = Math.sign(who.v) || who.side;
  if (f.free && on && p > g.duty) { f.free = false; f.p0 = clamp((p - f.s) / (1 - f.s), 0, 0.98); } // the clock takes a free step over
  if (!f.free && !on) { f.free = true; f.dur = STRIDE.home; f.t = Math.min(f.s, 0.7) * f.dur; }
  if (f.free) { f.t += h; f.s = Math.min(1, f.t / f.dur); } else f.s = p < f.p0 - 0.02 || p < g.duty * 0.5 ? 1 : clamp((p - f.p0) / (1 - f.p0), f.s, 1);
  const remain = f.free ? (1 - f.s) * f.dur : (1 - f.s) * (1 - f.p0) * who.period, s = f.s;
  const goal = f.free ? homeOf(fit, who, i) + clamp(who.v * remain * 0.9, -45, 45) : hipX(fit, who, i) + who.v * remain + dir * Math.min(g.span * style.front, leg.reach * 0.55);
  if (f.to === null) f.to = goal; else if (s < 0.9) f.to += (goal - f.to) * ease(f.free ? 30 : 60, h);
  const x = lerp(f.from, f.to, lerp(s, smooth(s), 0.75)), y = lerp(f.fromY, streetAt(leg, who, f.to), smooth(s)), far = Math.abs(f.to - f.from), high = clamp(far / 40, 0.25, 1) * (f.free ? 9 : lerp(9, style.lift, g.walk));
  const roll = leg.ball ? (who.v * who.side < -5 ? 0.3 : 1) : 0, [off, on2] = STRIDE.toes;
  f.lift = high * Math.sin(Math.PI * s ** 0.8);
  f.turn = s < 0.35 ? lerp(f.fromTurn, -off * 0.9 * roll * g.walk, smooth(s / 0.35)) : lerp(-off * 0.9 * roll * g.walk, on2 * roll * g.walk, smooth(clamp((s - 0.35) / 0.6, 0, 1)));
  f.sole = x; f.y = y;
  f.ankle = ankleOf(leg, x, y - f.lift, f.turn, who.side);
  if (s >= 1) { plant(g, f, i, x, streetAt(leg, who, x)); }
}

// On the street: flat after the heel has landed, over the ball when the body has passed.
function stand(g, fit, who, i, h, tight) {
  const f = g.feet[i], leg = fit.legs[i], on = who.phase !== null, p = mod(g.phase + 0.5 * i), u = p / g.duty;
  const goal = on && leg.ball && u < 1.1 && who.v * who.side > 0 ? -STRIDE.toes[0] * g.walk * smooth(clamp((u - 0.55) / 0.45, 0, 1)) : 0;
  f.turn += (goal - f.turn) * ease(goal < f.turn ? 30 : 22, h);
  f.y = streetAt(leg, who, f.sole); f.ankle = ankleOf(leg, f.sole, f.y, f.turn, who.side);
  if (on) { if (p >= g.duty && p < 0.9 || tight && (p > g.duty * 0.5 || g.walk < 0.9 && g.feet[1 - i].mode === 'plant')) release(f, false, 0, Math.max(p, 0.02)); return; }
  if (who.lands) return; // first it takes the fall
  const other = g.feet[1 - i], off = homeOf(fit, who, i) - f.sole, worse = who.legs[1 - i] && other.mode === 'plant' && Math.abs(homeOf(fit, who, 1 - i) - other.sole) > Math.abs(off) + 0.1;
  if (Math.abs(off) > (tight ? 1 : 5) && !worse && (other.mode === 'plant' || !who.legs[1 - i] || other.s > 0.75)) release(f, true, Math.max(STRIDE.home * clamp(1.15 - Math.abs(who.v) / 500, 0.5, 1) / (1 + who.hurry), Math.abs(off) / 900));
}

// One step. hips: { x, y } of the pelvis in the last step. g.landed: feet that have come down now.
export function stepStride(g, fit, who, style, h, hips) {
  const on = who.phase !== null, flies = who.air || who.dash !== 0 || who.skims;
  g.landed.length = 0;
  if (on) g.phase = who.phase;
  g.walk += ((on && !flies ? clamp(who.pace, 0.3, 1) : 0) - g.walk) * ease(on ? 9 : 11, h);
  g.duty = lerp(STRIDE.creep, style.duty, smooth(clamp((who.pace - 0.25) / 0.6, 0, 1)));
  g.span = on ? Math.abs(who.v) * who.period * g.duty : 0;
  const works = on || flies || who.fights; g.active += ((works ? 1 : 0) - g.active) * ease(works ? 12 : 7, h);
  if (g.feet[0].sole === null) g.feet.forEach((f, i) => { f.sole = homeOf(fit, who, i); f.y = streetAt(fit.legs[i], who, f.sole); f.ankle = ankleOf(fit.legs[i], f.sole, f.y, 0, who.side); });
  if (flies) { hang(g, fit, who, style, h); return; }
  g.feet.forEach((f, i) => {
    const leg = fit.legs[i];
    if (f.mode === 'air') { f.rel = null; plant(g, f, i, f.sole, streetAt(leg, who, f.sole)); } // touch-down
    const dx = f.ankle.x - hips.x - who.side * leg.hip[0], dy = f.ankle.y - hips.y - leg.hip[1], behind = dx * who.v < 0, tight = behind && Math.hypot(dx, dy) > reachOf(leg) * 0.998;
    if (who.fights && f.mode === 'plant') { // a blow drags the foot behind along before the hips sink too deep
      const low = dy - who.sinks, far = Math.sqrt(Math.max(100, reachOf(leg) ** 2 - low * low));
      if (Math.abs(dx) > far) f.sole -= Math.sign(dx) * (Math.abs(dx) - far);
    }
    if (f.mode === 'swing') swing(g, fit, who, style, i, h); else stand(g, fit, who, i, h, tight);
    if (Math.abs(f.sole - who.x) > leg.reach * 1.3) { f.sole = homeOf(fit, who, i); f.y = streetAt(leg, who, f.sole); } // it was carried away
  });
}

export const reachOf = leg => leg.reach * STRIDE.reach;

// How high the hips stand over the street: low between two steps, when both legs are spread, high over the leg that carries them.
export function hipsOver(g, fit, style) {
  const spread = g.span * Math.max(style.front, 1 - style.front), over = (r, x) => Math.sqrt(Math.max(r * r * 0.5, r * r - x * x));
  const tall = x => Math.min(...fit.legs.map(l => over(l.last ? fit.floor * STRIDE.fold : reachOf(l), x) + l.hip[1] + l.high - l.lane)), top = tall(0) - style.level, low = Math.min(tall(spread) - 1 + (style.rise || 0), top - style.bob * 0.5);
  return lerp(fit.floor, lerp(low, Math.min(top, low + style.bob), 0.5 + 0.5 * Math.cos(TAU * (2 * g.phase - g.duty))), g.walk);
}
