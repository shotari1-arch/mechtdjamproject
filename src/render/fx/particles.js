// render/fx/particles.js - small short-lived shapes in body units: sparks (streaks), foot dust, rings and ground waves. cold: blue instead of fire.
import { TAU } from '../pixel/palette.js';

export class Particles {
  constructor(max = 220) { this.max = max; this.list = []; }
  add(p) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ vx: 0, vy: 0, r: 4, grow: 0, life: 0.5, t: 0, gravity: 0, streak: false, ...p });
  }
  // power: ~0.3 a step, 2 a hard landing. dir: thrown that way, 0 = to both sides.
  dust(x, y, power, dir, size) {
    const n = Math.round(2 + power * 5), rnd = Math.random;
    for (let i = 0; i < n; i++) {
      const s = dir || (i % 2 ? 1 : -1);
      this.add({
        x: x + (rnd() - 0.5) * size * 0.06, y: y - rnd() * 2,
        vx: s * (0.1 + rnd() * 0.5) * power * size * 0.7, vy: -(0.05 + rnd() * 0.22) * power * size,
        r: size * (0.010 + rnd() * 0.014) * (0.7 + power * 0.4), grow: size * 0.09, life: 0.28 + rnd() * 0.3,
      });
    }
  }
  sparks(x, y, dx, dy, n = 10, speed = 420, spread = 1.6, cold = false) {
    const a0 = Math.atan2(dy, dx);
    for (let i = 0; i < n; i++) {
      const a = a0 + (Math.random() - 0.5) * Math.min(spread, TAU), s = speed * (0.35 + Math.random() * 0.65);
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 2.2, life: 0.14 + Math.random() * 0.18, gravity: 900, streak: true, cold });
    }
  }
  step(h) {
    for (const p of this.list) {
      p.t += h; p.x += p.vx * h; p.y += p.vy * h; p.r += p.grow * h;
      const k = Math.exp(-(p.streak ? 3 : 4.5) * h);
      p.vx *= k; p.vy = p.vy * k + p.gravity * h;
    }
    this.list = this.list.filter(p => p.t < p.life);
  }
}
