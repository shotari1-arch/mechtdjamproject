// render/pixel/collapse.js - the end of a painted machine: its knees give way, it drops on them, slumps, and falls on its face.
// Times and poses: FALL in data/gaits.js. Game pixels and radians; no Canvas.
import { FALL } from '../../data/gaits.js';
import { clamp, lerp } from './palette.js';

const smooth = t => t * t * (3 - 2 * t), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dirOf = v => Math.atan2(-v[1], v[0]);

// from: what the machine did in its last step: { x, y: of the hips, v, vy, spine, head, legs: [[thigh, shin]], arms: [[upper, fore]], all turns }.
// t: [s] since it is down on the street, done: it lies still, hits: what has met the street in this step, 'knees' or 'body'.
export const createCollapse = (fit, from, has) => ({ ...from, fit, has, from, t: 0, falls: true, done: false, hits: null, topple: 0, pose: null });

// floor(x): the street. Writes c.pose: { x, y, spine, head, legs, arms, pivot: [x, y] it topples over, turn, raise }.
export function stepCollapse(c, side, h, floor) {
  const { fit, from, has } = c, ground = floor(c.x), down = (v, goal) => wrap(goal - dirOf(v));
  c.hits = null;
  c.x += c.v * h; c.v *= Math.exp(-(c.falls ? 0.6 : 5) * h);
  if (!c.falls) c.t += h;
  const K = FALL.knees, k = clamp(c.t / K, 0, 1) ** 1.7, slump = smooth(clamp((c.t - K) / FALL.slump, 0, 1)), u = clamp((c.t - FALL.topple[0]) / FALL.topple[1], 0, 1), rock = c.t > K ? Math.exp(-(c.t - K) * 5) * Math.sin((c.t - K) * 17) * 0.1 : 0;
  const legs = fit.legs.map((l, i) => { const [a, b, f] = from.legs[i], lag = clamp(k * 1.12 - i * 0.12, 0, 1), to = (v, was, goal) => was + wrap(down(v, goal) - was) * lag; return [to(l.thigh, a, FALL.thigh), to(l.shin, b, FALL.shin), l.last ? to(l.last, f, FALL.hock) : 0]; });
  // the lowest joint carries the hips
  const turned = (v, a) => -(v[0] * Math.sin(a)) + v[1] * Math.cos(a), stands = fit.legs.map((l, i) => (has[i] ? l.hip[1] + Math.max(turned(l.thigh, legs[i][0]) + FALL.knee, turned(l.thigh, legs[i][0]) + turned(l.shin, legs[i][1]) + (l.last ? turned(l.last, legs[i][2]) : 0) + lerp(l.high, 4, k)) : 0)), tall = Math.max(FALL.hips, ...stands);
  if (c.falls) { c.vy += FALL.gravity * h; c.y += c.vy * h; if (c.y >= ground - tall) { c.falls = false; c.hits = c.vy > 200 ? 'knees' : null; } }
  if (!c.falls) c.y = ground - tall;
  const was = c.t - h;
  if (was < K && c.t >= K && (has[0] || has[1])) c.hits = 'knees';
  const end = FALL.topple[0] + FALL.topple[1];
  if (was < end && c.t >= end) c.hits = 'body';
  const bounce = c.t > end ? Math.exp(-(c.t - end) * 9) * Math.abs(Math.sin((c.t - end) * 15)) * 0.09 : 0;
  c.topple = -FALL.turn * (u ** 2.3) + bounce; c.done = c.t > end + 0.8;
  const spine = lerp(from.spine, FALL.spine[0], k) + (FALL.spine[1] - FALL.spine[0]) * slump + rock, i = has[0] ? 0 : 1, leg = fit.legs[i], low = has[i] ? [leg.hip[0] + leg.thigh[0] * Math.cos(legs[i][0]) + leg.thigh[1] * Math.sin(legs[i][0]), tall - FALL.knee] : [0, 0];
  const limp = 0.25 * Math.sin(c.t * 7) * Math.exp(-c.t * 1.5), arms = fit.arms.map((a, n) => [lerp(from.arms[n][0], down(a.upper, -1.5 - n * 0.12) + limp - c.topple * 0.6, k), lerp(from.arms[n][1], down(a.fore, -1.35 - n * 0.15) + limp * 1.5 - c.topple * 0.35, k)]);
  c.pose = { x: c.x, y: c.y, spine, head: lerp(from.head, FALL.head, slump) + rock * 2, legs, arms, pivot: { x: c.x + side * low[0], y: c.y + low[1] }, turn: c.topple, ground };
}

// Tips the placed parts over the knees; the shins stay on the street, and nothing sinks into it. reach: of the weapons past the hands.
export function tipOver({ pose, fit }, at, side, reach) {
  const { pivot, turn, ground } = pose, c = Math.cos(turn), s = Math.sin(turn);
  for (const k in at) {
    if (/^leg\d:(shin|foot)/.test(k)) continue;
    const p = at[k], dx = (p.x - pivot.x) * side, dy = p.y - pivot.y;
    p.x = pivot.x + side * (dx * c + dy * s); p.y = pivot.y - dx * s + dy * c; p.a += turn;
  }
  const torso = at['torso:torso'], chest = { x: torso.x + side * (fit.chest[0] * Math.cos(torso.a) + fit.chest[1] * Math.sin(torso.a)), y: torso.y - fit.chest[0] * Math.sin(torso.a) + fit.chest[1] * Math.cos(torso.a) };
  const sunk = Math.max(0, chest.y + FALL.chest - ground, torso.y + FALL.hips - ground);
  if (sunk) for (const k in at) if (!/^leg\d:(shin|foot)/.test(k)) at[k].y -= sunk;
  reach.forEach((far, i) => { // an arm that meets the street lies down on it, with its weapon: first the elbow, then the hand
    const S = at[`arm${i}:shoulder`], E = at[`arm${i}:forearm`], H = at[`arm${i}:hand`], x = E.x, y = E.y, up = layDown(S, E, 0, ground - 3, side);
    H.x += E.x - x; H.y += E.y - y; S.a += up;
    if (Math.max(H.y, H.y - Math.sin(H.a) * far) <= ground - 2) return;
    const turned = layDown(E, H, far, ground - 2, side); E.a += turned; H.a = far ? -Math.atan2(H.y - E.y, (H.x - E.x) * side) : H.a + turned;
  });
}
// Turns `end` around `joint` until what it carries (far: how long that is) lies no lower than `floor`. Returns the turn.
function layDown(joint, end, far, floor, side) {
  const dx = (end.x - joint.x) * side, dy = end.y - joint.y, long = Math.hypot(dx, dy), low = dy * (1 + far / (long || 1));
  if (joint.y + low <= floor && !far) return 0;
  const sine = clamp((floor - joint.y) / (long + far), -1, 1), a = dx < 0 && !far ? Math.PI + Math.asin(sine) : -Math.asin(sine);
  end.x = joint.x + side * long * Math.cos(a); end.y = joint.y - long * Math.sin(a);
  return wrap(a - Math.atan2(-dy, dx));
}
