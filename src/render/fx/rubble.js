// render/fx/rubble.js - shards of broken cells and the heaps they leave on the street. Visual only.
// A shard bounces, settles, adds its area to a height profile and is stamped onto the heap (`settled`).
import { clamp, seededRandom } from '../pixel/palette.js';

const GRAVITY = 1000, WINDOW = 3, STEP = 8, TALUS = 0.62 * STEP;
const FIELDS = ['x', 'y', 'vx', 'vy', 'angle', 'spin', 'r', 'age', 'calm'];

export class Rubble {
  constructor(width, solid, max = 640) {
    Object.assign(this, { width, solid, max, next: 0, alive: new Uint8Array(max), kind: new Uint8Array(max), grain: new Uint8Array(max), settled: [], sliding: 0 });
    for (const f of FIELDS) this[f] = new Float32Array(max);
    this.step = STEP; this.heap = new Float32Array(Math.ceil(width / STEP) + 1); this.rng = seededRandom(7);
  }
  heightAt(x) {
    const q = clamp(x / STEP, 0, this.heap.length - 1.001), i = q | 0, f = q - i;
    return this.heap[i] * (1 - f) + this.heap[i + 1] * f;
  }
  shard(x, y, vx, vy, r, kind) {
    const j = this.next, rng = this.rng;
    this.next = (j + 1) % this.max;
    if (this.alive[j]) this.settle(j); // a full pool: the oldest shard becomes rubble at once
    this.alive[j] = 1; this.x[j] = x; this.y[j] = y; this.vx[j] = vx; this.vy[j] = vy; this.r[j] = r; this.kind[j] = kind;
    this.angle[j] = rng() * 6.283; this.spin[j] = (rng() - 0.5) * 14; this.age[j] = this.calm[j] = 0; this.grain[j] = rng() * 255;
  }
  breakCell(x, y, vx, vy, kind, size) {
    const n = kind === WINDOW ? 4 : 6, rng = this.rng;
    for (let q = 0; q < n; q++) {
      this.shard(x + (rng() - 0.5) * size * 0.8, y + (rng() - 0.5) * size * 0.8,
        vx * 0.6 + (rng() - 0.5) * 190, vy * 0.5 - rng() * 130, (kind === WINDOW ? 3.5 : 5) + rng() * 6, kind);
    }
  }
  blast(x, y, radius, force) {
    for (let j = 0; j < this.max; j++) {
      if (!this.alive[j]) continue;
      const dx = this.x[j] - x, dy = this.y[j] - y, d = Math.hypot(dx, dy) || 1, R = radius * 1.6;
      if (d >= R) continue;
      const q = force * (1 - d / R) * 2.2;
      this.vx[j] += dx / d * q; this.vy[j] += dy / d * q - q * 0.3; this.calm[j] = 0;
    }
  }
  settle(j) {
    const heap = this.heap, x = this.x[j], r = this.r[j], i = clamp(Math.round(x / STEP), 2, heap.length - 3);
    const q = r * r * (this.kind[j] === WINDOW ? 0.5 : 0.95) / STEP / 8;
    this.alive[j] = 0;
    for (let a = -2; a <= 2; a++) heap[i + a] += Math.abs(a) === 2 ? q : q * 2;
    this.sliding = 0.6;
    this.settled.push({ x, y: Math.min(this.y[j], 3 - this.heightAt(x)), r, angle: this.angle[j], kind: this.kind[j], grain: this.grain[j] });
  }
  // Slopes steeper than the talus angle slide; the volume stays.
  slide() {
    const g = this.heap;
    for (let it = 0; it < 3; it++) for (let i = 0; i < g.length - 1; i++) {
      const d = g[i] - g[i + 1], over = Math.abs(d) - TALUS;
      if (over > 0) { const q = Math.sign(d) * over * 0.45; g[i] -= q; g[i + 1] += q; }
    }
  }
  update(h) {
    const drag = Math.exp(-0.35 * h);
    for (let j = 0; j < this.max; j++) {
      if (!this.alive[j]) continue;
      this.age[j] += h; this.vy[j] += GRAVITY * h; this.vx[j] *= drag; this.angle[j] += this.spin[j] * h;
      const nx = this.x[j] + this.vx[j] * h;
      let ny = this.y[j] + this.vy[j] * h, grounded = false, blocked = false;
      if (nx < 8 || nx > this.width - 8) { this.alive[j] = 0; continue; }
      const floor = -this.heightAt(nx) - this.r[j] * 0.5;
      if (ny > floor) { ny = floor; grounded = true; }
      else if (this.age[j] > 0.12 && this.solid(nx, ny)) { blocked = true; ny = this.y[j]; this.vx[j] *= -0.25; }
      if (grounded || blocked) {
        if (this.vy[j] > 0) this.vy[j] *= this.vy[j] > 90 ? -0.28 : 0;
        this.vx[j] *= 0.78; this.spin[j] = this.vx[j] * 0.09;
        this.calm[j] += Math.abs(this.vx[j]) + Math.abs(this.vy[j]) < 46 ? h : 0;
      }
      this.x[j] = blocked ? this.x[j] + this.vx[j] * h * 0.5 : nx; this.y[j] = ny;
      if (this.calm[j] > 0.28 && grounded) this.settle(j);
      else if (this.age[j] > 7) this.alive[j] = 0;
    }
    if (this.sliding > 0) { this.sliding -= h; this.slide(); }
  }
}
