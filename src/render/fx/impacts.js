// render/fx/impacts.js - what an impact looks like, by the `effect` of its projectile (data/projectiles.js), and the
// shared small pieces: flashes and sparks. Works in body units. No Canvas here.
import { DUST, FIRE, PLASMA, SMOKE } from './clouds.js';

const MAX_FIRES = 9;
export const ICE = 6; // light kind, see lights.js

export const flash = (fx, x, y, r, kind = 1) => fx.flashes.push({ x, y, r, t: 0, kind });
export const spark = (fx, x, y, vx, vy, n, speed, spread, cold = false) => fx.particles.sparks(x, y, vx, vy, n, speed, spread, cold);
export const around = r => { const a = r() * 6.28, v = r() * 150; return [Math.cos(a) * v, Math.sin(a) * v]; };

// Fire, smoke, a pressure ring, and often something that keeps burning.
function explosion(fx, x, y, vx, vy, R, big) {
  const r = fx.clouds.rng;
  fx.shake.add(big ? 0.22 : 0.10); flash(fx, x, y, R * 2.6);
  for (let i = 0; i < (big ? 7 : 4); i++) {
    const [c, s] = around(r);
    fx.clouds.add(FIRE, x, y, c, s, R * 0.22, 90, 0.26 + r() * 0.2, 0.95);
    fx.clouds.add(SMOKE, x, y, c * 0.7, s * 0.7 - 40, R * 0.24, 60, 0.9 + r() * 0.7, 0.42);
  }
  spark(fx, x, y, -vx, -vy, big ? 12 : 6, 560);
  fx.particles.add({ kind: 'ring', x, y, r: R * 0.3, grow: R * 5, life: 0.2 });
  if (big || Math.random() < 0.3) {
    fx.fires.push({ x, y, t: 0, life: 7 + Math.random() * 8, size: big ? 1 : 0.7, check: 0, k: 0 });
    if (fx.fires.length > MAX_FIRES) fx.fires.shift();
  }
}

export const IMPACTS = {
  shell: (fx, x, y, vx, vy, R) => explosion(fx, x, y, vx, vy, R, true),
  blast: (fx, x, y, vx, vy, R) => explosion(fx, x, y, vx, vy, R, false),
  // A light round: a few sparks and a puff.
  small(fx, x, y, vx, vy, R) {
    const r = fx.clouds.rng, [c, s] = around(r);
    flash(fx, x, y, R * 1.8); spark(fx, x, y, -vx, -vy, 5, 420, 2.2); fx.clouds.add(SMOKE, x, y, c * 0.3, s * 0.3 - 20, R * 0.3, 34, 0.45, 0.35);
  },
  slash(fx, x, y, vx, vy, R) { flash(fx, x, y, R * 2.4, ICE); spark(fx, x, y, -vx, -vy, 7, 480, 2.4, true); },
  gust(fx, x, y, vx, vy, R) { // the ring bursts into wind
    const r = fx.clouds.rng; fx.shake.add(0.06); fx.particles.add({ kind: 'ring', x, y, r: R * 0.5, grow: R * 6, life: 0.2, cold: true });
    for (let i = 0; i < 9; i++) { const [c, s] = around(r); fx.clouds.add(DUST, x, y, c * 1.6 + vx * 0.08, s * 1.3, 9, 54, 0.5 + r() * 0.3, 0.34); }
  },
  flame(fx, x, y, vx, vy) { const r = fx.clouds.rng; fx.clouds.add(FIRE, x, y, vx * 0.05, -60 - r() * 60, 7 + r() * 5, 26, 0.3 + r() * 0.2, 0.9); },
  // No smoke and no fire: a splash of blue drops that cling and go out.
  plasma(fx, x, y, vx, vy, R) {
    const r = fx.clouds.rng;
    fx.shake.add(0.08); flash(fx, x, y, R * 2.6, ICE);
    for (let i = 0; i < 9; i++) { const [c, s] = around(r), far = i < 5 ? 0.5 : 1.3; fx.clouds.add(PLASMA, x, y, c * far, s * far, R * (i < 5 ? 0.3 : 0.14), i < 5 ? 46 : 6, 0.24 + r() * 0.34, 0.95); }
    spark(fx, x, y, -vx, -vy - 0.4 * Math.hypot(vx, vy), 14, 420, 3.4, true);
    fx.particles.add({ kind: 'ring', x, y, r: R * 0.5, grow: R * 5, life: 0.18, cold: true });
  },
};

// Steel on steel: a white star, a fan of sparks along the blow, and a few that spray back and up.
export function strikeSparks(fx, x, y, dir) {
  fx.shake.add(0.09); flash(fx, x, y, 30);
  for (let i = 0; i < 34; i++) {
    const back = i % 3 === 0, a = (back ? -2.2 : -0.35) + (Math.random() - 0.5) * (back ? 1.5 : 1.9), v = (back ? 120 : 160) + Math.random() ** 1.5 * 620;
    fx.particles.add({ x, y, vx: Math.cos(a) * v * dir, vy: Math.sin(a) * v, r: 2.6, life: 0.26 + Math.random() * 0.34, gravity: 800, streak: true, thick: true });
  }
  for (const a of [0.5, 2.4, 4.3]) fx.particles.add({ kind: 'muzzle', x, y, a: a * dir + Math.random() * 0.5, size: 44, turn: Math.random(), life: 0.13 });
  fx.particles.add({ kind: 'ring', x, y, r: 6, grow: 420, life: 0.11 });
}
