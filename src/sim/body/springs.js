// sim/body/springs.js - the four smoothers every joint of the mech runs through.
import { PI, TAU, clamp, wrapPi } from './math.js';

// Second-order follower: frequency f [Hz], damping zeta, initial response r
// (0 eases in, 1 reacts at once, negative anticipates). Stable at any step.
export class SecondOrder {
  constructor(f, zeta, r, x0 = 0) { this.set(f, zeta, r); this.reset(x0); }
  set(f, zeta, r) {
    this.k1 = zeta / (PI * f);
    this.k2 = 1 / (TAU * f) ** 2;
    this.k3 = r * zeta / (TAU * f);
  }
  reset(x) { this.xp = this.y = x; this.v = 0; }
  update(h, x, vmax = Infinity) {
    const xd = (x - this.xp) / h;
    this.xp = x;
    const k2 = Math.max(this.k2, h * h / 2 + h * this.k1 / 2, h * this.k1);
    this.y += h * this.v;
    this.v += h * (x + this.k3 * xd - this.y - this.k1 * this.v) / k2;
    this.v = clamp(this.v, -vmax, vmax);
    return this.y;
  }
}

// Inertialization: on a change of pose the old offset and its velocity decay to zero
// along a quintic, so the new pose takes over without a jump.
export class Inertializer {
  constructor() { this.t = 1; this.t1 = 0; }
  start(x0, v0, duration) {
    this.t = 0; this.t1 = 0;
    if (Math.abs(x0) < 1e-4) return;
    const s = Math.sign(x0), x = Math.abs(x0);
    let v = v0 * s, t1 = duration;
    if (v < 0) t1 = Math.min(t1, -5 * x / v);
    v = Math.min(v, 2 * x / t1); // keeps the offset from running away first
    const a0 = Math.max(0, -(8 * v * t1 + 20 * x) / (t1 * t1));
    const a = a0 * t1 * t1, b = v * t1;
    this.s = s; this.t1 = t1; this.x0 = x; this.v0 = v; this.a0 = a0;
    this.A = -(a + 6 * b + 12 * x) / (2 * t1 ** 5);
    this.B = (3 * a + 16 * b + 30 * x) / (2 * t1 ** 4);
    this.C = -(3 * a + 12 * b + 20 * x) / (2 * t1 ** 3);
  }
  update(h) {
    if (this.t >= this.t1) return 0;
    const t = this.t;
    this.t += h;
    return this.s * (((((this.A * t + this.B) * t + this.C) * t + this.a0 / 2) * t + this.v0) * t + this.x0);
  }
}

// Reaches position pf with velocity vf in exactly tau seconds; re-aimed every step.
export class Glide {
  constructor(p = 0) { this.set(p); }
  set(p, v = 0, a = 0) { this.p = p; this.v = v; this.a = a; }
  to(pf, vf, tau, h) {
    if (tau <= h * 1.001) { this.set(pf, vf); return pf; }
    const T = tau, d = pf - this.p - this.v * T - this.a * T * T / 2, w = vf - this.v - this.a * T, q = -this.a;
    const A = (10 * d - 4 * w * T + q * T * T / 2) / T ** 3;
    const B = (-15 * d + 7 * w * T - q * T * T) / T ** 4;
    const C = (6 * d - 3 * w * T + q * T * T / 2) / T ** 5;
    const p = this.p + h * (this.v + h * (this.a / 2 + h * (A + h * (B + h * C))));
    const v = this.v + h * (this.a + h * (3 * A + h * (4 * B + h * 5 * C)));
    this.a = this.a + h * (6 * A + h * (12 * B + h * 20 * C));
    this.p = p; this.v = v;
    return p;
  }
}

// Joint servo: starts only past a dead zone, limited speed and acceleration, a short
// ring of the housing when it stops.
export class Servo {
  constructor() { this.a = null; this.g = 0; this.w = 0; this.on = false; this.r = 0; this.rv = 0; }
  update(h, goal, { speed, accel, dead, ring }) {
    if (this.a === null) this.a = this.g = goal;
    this.g += wrapPi(goal - this.g);
    const d = this.g - this.a;
    if (!this.on && Math.abs(d) > dead) this.on = true;
    const w0 = this.w, want = this.on ? Math.sign(d) * Math.min(speed, Math.sqrt(2 * accel * Math.abs(d))) : 0;
    this.w += clamp(want - this.w, -accel * h, accel * h);
    let st = this.w * h;
    if (Math.abs(st) >= Math.abs(d) && st * d > 0) { st = d; this.w = d / h * 0.5; }
    this.a += st;
    if (this.on && Math.abs(d) < 0.006 && Math.abs(this.w) < 0.6) { this.on = false; this.w = 0; }
    this.rv += (-ring * (this.w - w0) / h * 0.9 - 1500 * this.r - 26 * this.rv) * h;
    this.r = clamp(this.r + this.rv * h, -0.12, 0.12);
    return this.a + this.r;
  }
}
