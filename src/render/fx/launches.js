// render/fx/launches.js - what it looks like when a weapon goes off, by the kind of its shot, and what a running beam throws
// around. Works in body units. No Canvas here.
import { UNIT } from '../../data/kits.js';
import { PROJECTILES } from '../../data/projectiles.js';
import { unitX, unitY } from '../space.js';
import { DUST, FIRE, PLASMA, SMOKE } from './clouds.js';
import { ICE, flash, spark } from './impacts.js';

const ring = (fx, x, y, r, grow, life, cold) => fx.particles.add({ kind: 'ring', x, y, r, grow, life, cold });
const puff = (fx, x, y, c, s, n, kind = SMOKE, alpha = 0.4) => { for (let i = 0; i < n; i++) fx.clouds.add(kind, x, y, c * (80 + i * 60), s * (80 + i * 60) - 10, 7 + i, 50, kind === FIRE ? 0.25 : 0.6, alpha); };

// The fire at the end of the barrel: a star that stands there for a moment. Shots without a flash of their own have none.
export function muzzleFire(fx, e, x, y) {
  const { momentum, visual } = PROJECTILES[e.kind];
  if (visual.burns || (e.index && e.kind === 'pellet')) return;
  const size = 15 + Math.min(1, ((e.kind === 'pellet' ? 6 : 1) * momentum / 5600) ** 0.5) * 30;
  fx.particles.add({ kind: 'muzzle', x, y, a: e.angle, size, r: 1, life: 0.05 + size * 0.0012, turn: fx.clouds.rng(), cold: visual.light === ICE });
}

const LAUNCHES = { // e: SHOT, c and s: its direction
  tracer(fx, e, x, y, c, s) { // a star at the muzzle, and the empty case drops out behind it
    fx.shake.add(0.03); spark(fx, x, y, c, s, 4, 820, 0.8); fx.clouds.add(FIRE, x + c * 16, y + s * 16, c * 260, s * 260, 9, 30, 0.07, 1);
    fx.particles.add({ x: x - c * 46, y: y - s * 46, vx: -c * 90 + (Math.random() - 0.5) * 120, vy: -230 - Math.random() * 120, life: 0.5, gravity: 1100, streak: true });
  },
  feather(fx, e, x, y, c, s) { if (!e.index) { fx.shake.add(0.06); flash(fx, x, y, 80, ICE); ring(fx, x, y, 16, 260, 0.2, true); } spark(fx, x, y, c, s, 3, 520, 0.9, true); },
  vortex(fx, e, x, y, c, s) { fx.shake.add(0.1); ring(fx, x, y, 12, 240, 0.2, true); puff(fx, x, y, c, s, 5, DUST, 0.3); },
  canister(fx, e, x, y) { fx.shake.add(0.09); flash(fx, x, y, 70); puff(fx, x, y, 0, -0.6, 4); puff(fx, x, y, 0, -1, 3, FIRE, 0.9); },
  javelin(fx, e, x, y, c, s) { fx.shake.add(0.05); spark(fx, x, y, c, s, 6, 640, 0.6, true); ring(fx, x, y, 8, 160, 0.16, true); },
  pellet(fx, e, x, y, c, s) {
    if (e.index) return;
    fx.shake.add(0.26); flash(fx, x, y, 150); ring(fx, x, y, 14, 420, 0.18); spark(fx, x, y, c, s, 18, 900, 0.9); puff(fx, x, y, c, s, 7); puff(fx, x, y, c * 1.6, s * 1.6, 4, FIRE, 0.95);
  },
};

// Returns whether the shot has a launch of its own.
export function launchLook(fx, e, x, y) {
  const show = LAUNCHES[e.kind], { visual } = PROJECTILES[e.kind];
  if (!show) return false;
  if (visual.flash && !e.index) flash(fx, x, y, visual.flash, visual.light === ICE ? ICE : 1);
  show(fx, e, x, y, Math.cos(e.angle), Math.sin(e.angle));
  return true;
}

export function stepBeamLook(fx, state) {
  const { beam } = state.mech, r = fx.clouds.rng;
  if (!beam) return;
  const x0 = unitX(beam.x0), y0 = unitY(beam.y0), x1 = unitX(beam.x1), y1 = unitY(beam.y1), d = Math.hypot(x1 - x0, y1 - y0) || 1, c = (x1 - x0) / d, s = (y1 - y0) / d, at = r() * d;
  fx.shake.add(0.035);
  if (r() < 0.5) fx.clouds.add(PLASMA, x0 + c * at, y0 + s * at, (r() - 0.5) * 90, (r() - 0.5) * 90, 4, -6, 0.3, 0.9);
  if (!beam.met) return;
  spark(fx, x1, y1, -c, -s - 0.5, 3, 560, 2.4, r() < 0.6);
  if (r() < 0.4) fx.clouds.add(r() < 0.5 ? FIRE : SMOKE, x1, y1, -c * 60, -70, 8, 40, 0.5, 0.6);
  if (r() < 0.12) flash(fx, x1, y1, 60, ICE);
}
// A step of the stream of air behind a vortex.
export function vortexLook(fx, p) { if (fx.clouds.rng() < 0.5) fx.clouds.add(DUST, unitX(p.x), unitY(p.y) + (fx.clouds.rng() - 0.5) * 40, p.vx / UNIT * 0.25, -10, 7, 40, 0.5, 0.22); }
