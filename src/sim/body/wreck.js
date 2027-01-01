// sim/body/wreck.js - the destroyed mech: a particle ragdoll (Verlet) with joint limits and
// muscles that fade, so the machine folds up instead of stretching.
import { BODY_STEP, WRECK } from '../../data/rig.js';
import { clamp, lerp, smooth, wrapPi } from './math.js';
import { groundAt } from './ground.js';

export function createWreck(body) {
  const H = body.H, p = {};
  for (const [name, w, r] of WRECK.particles) {
    const a = body.pose[name], b = body.prev[name];
    p[name] = { x: a.x, y: a.y, px: b.x, py: b.y, w, r: r * H };
  }
  const L = body.len, mirrored = body.style.knee < 0; // reverse joints bend the other way
  const limits = WRECK.limits
    .map(l => (mirrored && l.pivot.startsWith('knee') ? { ...l, min: -l.max, max: -l.min, rest: -l.rest, fold: -l.fold } : l))
    .map(l => ({
      ...l, min0: l.min, max0: l.max, P: p[l.pivot],
      ua: p[l.u[0]], ub: p[l.u[1]], va: p[l.v[0]], vb: p[l.v[1]], far: p[l.u[0] === l.pivot ? l.u[1] : l.u[0]],
    }));
  return {
    p, limits, time: 0, still: 0,
    sticks: WRECK.sticks.map(([a, b, k]) => [p[a], p[b], L[k]]),
    // Shortest allowed distances: the torso and the thighs do not fold flat.
    braces: [
      [p.pelvis, p.chest, (L.spineLow + L.spineHigh) * 0.90], [p.mid, p.neck, (L.spineHigh + L.neck) * 0.86],
      [p.pelvis, p.ankle0, L.thigh * 0.65], [p.pelvis, p.ankle1, L.thigh * 0.65],
    ],
  };
}

// J is a velocity change, strongest near `point`.
export function pushWreck(body, J, point, h = BODY_STEP) {
  const wreck = body.wreck;
  for (const n in wreck.p) {
    const q = wreck.p[n];
    const k = 0.45 + 0.9 * Math.exp(-(((q.x - point.x) ** 2 + (q.y - point.y) ** 2) / (0.22 * body.H) ** 2));
    q.px -= J.x * k * h; q.py -= J.y * k * h;
  }
  wreck.still = 0;
}

function stick(a, b, L) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, diff = (d - L) / (d * (a.w + b.w));
  a.x += dx * diff * a.w; a.y += dy * diff * a.w; b.x -= dx * diff * b.w; b.y -= dy * diff * b.w;
}

function gradient(a, b, s) {
  const x = b.x - a.x, y = b.y - a.y, d2 = Math.max(x * x + y * y, 9);
  return [s * y / d2, -s * x / d2];
}

// Rotates bones u and v by e at their joint without moving the center of mass.
function bend(l, e, s) {
  const [vx, vy] = gradient(l.va, l.vb, s), [ux, uy] = gradient(l.ua, l.ub, s), su = l.far === l.ub ? -1 : 1;
  const E = l.vb, F = l.far, P = l.P;
  const fx = ux * su, fy = uy * su, px = -vx - fx, py = -vy - fy;
  const k = e / (E.w * (vx * vx + vy * vy) + F.w * (fx * fx + fy * fy) + P.w * (px * px + py * py) || 1);
  E.x += vx * E.w * k; E.y += vy * E.w * k; F.x += fx * F.w * k; F.y += fy * F.w * k; P.x += px * P.w * k; P.y += py * P.w * k;
}

function relativeAngle(l, s) {
  const g = (a, b) => Math.atan2((b.x - a.x) * s, b.y - a.y), mid = (l.min + l.max) / 2;
  return mid + wrapPi(g(l.va, l.vb) - g(l.ua, l.ub) - mid);
}

export function stepWreckParticles(body, h) {
  const wreck = body.wreck, s = body.facing, H = body.H;
  const g = body.tuning.gravity * H, k = Math.exp(-WRECK.damping * h), all = Object.values(wreck.p);
  wreck.time += h;
  const lax = smooth(0.7, 1.8, wreck.time);
  for (const l of wreck.limits) {
    if (!l.fold) continue;
    if (l.fold > 0) l.max = lerp(l.max0, l.fold, lax); else l.min = lerp(l.min0, l.fold, lax);
  }
  for (const q of all) {
    const vx = (q.x - q.px) * k, vy = (q.y - q.py) * k;
    q.px = q.x; q.py = q.y; q.x += vx; q.y += vy + g * h * h;
  }
  const muscle = WRECK.muscle * Math.max(0, 1 - wreck.time / WRECK.muscleFade);
  if (muscle > 0.001) for (const l of wreck.limits) bend(l, clamp(l.rest - relativeAngle(l, s), -0.6, 0.6) * muscle, s);
  for (let it = 0; it < WRECK.iterations; it++) {
    for (const [a, b, L] of wreck.sticks) stick(a, b, L);
    for (const [a, b, min] of wreck.braces) if (Math.hypot(a.x - b.x, a.y - b.y) < min) stick(a, b, min);
    for (const l of wreck.limits) {
      const r = relativeAngle(l, s), e = r < l.min ? l.min - r : r > l.max ? l.max - r : 0;
      if (e) bend(l, clamp(e * 0.5, -0.2, 0.2), s);
    }
    for (const q of all) {
      const depth = q.y + q.r - groundAt(body, q.x);
      if (depth <= 0) continue;
      q.y -= depth;
      const vx = q.x - q.px;
      q.px += Math.sign(vx) * Math.min(Math.abs(vx), depth * WRECK.friction);
    }
  }
  calm(wreck, all, H, h, lax);
}

// Caps runaway particles and puts a resting wreck to sleep.
function calm(wreck, all, H, h, lax) {
  let mx = 0, my = 0;
  for (const q of all) { mx += q.x - q.px; my += q.y - q.py; }
  mx /= all.length; my /= all.length;
  for (const q of all) {
    const dx = q.x - q.px - mx, dy = q.y - q.py - my, d = Math.hypot(dx, dy), lim = 9 * H * h;
    if (d > lim) { const e = 1 - lim / d; q.px += dx * e; q.py += dy * e; }
  }
  let vmax = 0;
  for (const q of all) vmax = Math.max(vmax, Math.hypot(q.x - q.px, q.y - q.py) / h);
  wreck.still = vmax < H * 0.12 && lax === 1 ? wreck.still + h : 0;
  if (wreck.still > 0.35 || wreck.time > 2.4) for (const q of all) { q.px = lerp(q.px, q.x, 0.5); q.py = lerp(q.py, q.y, 0.5); }
}
