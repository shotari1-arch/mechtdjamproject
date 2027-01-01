// render/fx/skills.js - what the skills and the weapons of the Cores look like: waves, cuts, fires on the ground, drones.
// Works in body units. No Canvas here.
import { UNIT } from '../../data/kits.js';
import { PROJECTILES } from '../../data/projectiles.js';
import { WEAPON_FIGURES } from '../../data/weaponFigures.js';
import { SCALE } from '../pixel/palette.js';
import { poseRig } from '../pixel/rigPose.js';
import { unitX, unitY } from '../space.js';
import { DUST, FIRE, PLASMA, SMOKE } from './clouds.js';
import { ICE, flash, spark } from './impacts.js';

const { trail } = WEAPON_FIGURES;
const ring = (fx, x, y, r, grow, life, cold = false) => fx.particles.add({ kind: 'ring', x, y, r, grow, life, cold });

const WAVES = { // R: radius in body units
  pulse(fx, x, y, R) { flash(fx, x, y, 120, ICE); ring(fx, x, y, 24, R * 4.4, 0.22, true); ring(fx, x, y, 10, R * 3.2, 0.26, true); spark(fx, x, y, 0, 0, 22, 700, 6.28, true); fx.shake.add(0.2); },
  ground(fx, x, y, R) {
    const r = fx.clouds.rng;
    fx.shake.add(0.35); flash(fx, x, y - 10, 90);
    fx.particles.add({ kind: 'wave', x, y: y - 3, r: 30, grow: R * 3.6, life: 0.28 }); fx.particles.add({ kind: 'wave', x, y: y - 8, r: 10, grow: R * 2.8, life: 0.34 });
    for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1, far = r() * R * 0.8; fx.clouds.add(DUST, x + s * far, y - 6, s * (120 + r() * 200), -50 - r() * 120 * (1 - far / R), 12, 54, 0.6 + r() * 0.5, 0.4); }
    spark(fx, x, y - 6, 0, -1, 16, 560, 2.6);
  },
  fire(fx, x, y, R) {
    const r = fx.clouds.rng;
    fx.shake.add(0.3); flash(fx, x, y, R * 1.6); ring(fx, x, y, 30, R * 3.4, 0.28);
    for (let i = 0; i < 46; i++) { const a = i / 46 * 6.28 + r() * 0.2, v = R * (1.2 + r() * 2.2); fx.clouds.add(FIRE, x + Math.cos(a) * 20, y + Math.sin(a) * 20, Math.cos(a) * v, Math.sin(a) * v * 0.7 - 20, 12 + r() * 10, 42, 0.35 + r() * 0.35, 0.95); }
    for (let i = 0; i < 10; i++) fx.clouds.add(SMOKE, x + (r() - 0.5) * R, y - r() * 40, 0, -60, 14, 50, 1 + r(), 0.45);
  },
};

export const SKILL_EVENTS = {
  WAVE(fx, e, x, y) { WAVES[e.look](fx, x, y, e.radius / UNIT); },
  SKILL(fx, e, x, y) { // a skill that has no effect of its own still shows that it started
    if (e.kind === 'wave') return;
    flash(fx, x, y, 80, ICE); ring(fx, x, y, 20, 320, 0.22, true);
  },
  RIPOSTE(fx, e, x, y) { flash(fx, x, y, 60); spark(fx, x, y, 0, -1, 10, 380, 6.28); },
  IGNITE(fx, e, x, y) { const r = fx.clouds.rng; for (let i = 0; i < 6; i++) fx.clouds.add(FIRE, x, y, (r() - 0.5) * 120, -60 * r(), 8, 24, 0.4, 0.9); },
  RELOAD(fx, e, x, y) { const r = fx.clouds.rng; for (let i = 0; i < 6; i++) fx.particles.sparks(x, y - 10, -0.4 + r() * 0.8, -1, 1, 220, 1.4); },
  DRONE_OUT(fx, e, x, y) { flash(fx, x, y, 34, ICE); fx.clouds.add(SMOKE, x, y, 0, -10, 5, 40, 0.4, 0.4); },
  DRONE_LOST(fx, e, x, y) { const r = fx.clouds.rng; flash(fx, x, y, 60); spark(fx, x, y, 0, -1, 12, 460, 6.28); for (let i = 0; i < 4; i++) fx.clouds.add(SMOKE, x, y, (r() - 0.5) * 80, -20, 7, 30, 0.7, 0.45); },
};

// A flame on its way, in the place of a picture of its own.
function flames(fx, state) {
  const r = fx.clouds.rng;
  for (const p of state.projectiles) {
    if (!p.active || !PROJECTILES[p.kind].visual.burns) continue;
    const k = p.t / PROJECTILES[p.kind].life;
    fx.clouds.add(FIRE, unitX(p.x), unitY(p.y), p.vx / UNIT * 0.3, p.vy / UNIT * 0.3 - 10, 4 + k * 11, 20 + k * 30, 0.16 + k * 0.14, 0.95);
    if (k > 0.7 && r() < 0.12) fx.clouds.add(SMOKE, unitX(p.x), unitY(p.y), 20, -60, 9, 40, 0.7, 0.3);
  }
}
function hazards(fx, state) {
  const r = fx.clouds.rng;
  for (const h of state.hazards) {
    const fire = h.spec.look === 'fire', k = 1 - h.t / h.spec.life, R = h.spec.radius / UNIT;
    if (r() > (fire ? 0.22 : 0.6)) continue;
    const x = unitX(h.x) + (r() - 0.5) * R * 1.4, y = unitY(h.y) + (fire ? -3 : (r() - 0.5) * R);
    fx.clouds.add(fire ? FIRE : PLASMA, x, y, (r() - 0.5) * 30, fire ? -50 - r() * 60 : -10, (fire ? 7 : 6) * (0.5 + k * 0.7), fire ? -6 : -8, 0.35, 0.9);
  }
}
// The path of the blade: where it was in the last moments, newest last.
function cuts(fx, state, h) {
  const { mech } = state, s = mech.swing;
  for (const c of fx.cuts) c.t += h;
  fx.cuts = fx.cuts.filter(c => c.t < trail.time);
  if (!s || !s.live || s.t / s.blow.time < s.blow.from || s.t / s.blow.time > s.blow.to + 0.05) return;
  const { motion } = fx.figure, { body } = mech, side = body.facing >= 0 ? 1 : -1, { arm } = body.drive.swing, at = poseRig(motion, body.pose, body, side),  sweeps = s.blow.sweep[0] !== s.blow.sweep[1];
  const { x, y } = at[arm === 1 ? 'arm1:hand' : 'arm0:hand'], a = arm === 1 ? at['arm1:hand'].a : motion.aim; // where the picture has the hand, and where it points
  const long = (trail.long[s.weapon.combo] || Math.hypot(motion.tip.x - x, motion.tip.y - y)) / SCALE;
  fx.cuts.push({ swing: s, t: 0, hot: s.edge > 1 || mech.gear.ready, heavy: !!s.blow.stun, sweeps, x: x / SCALE, y: y / SCALE, a: side > 0 ? -a : Math.PI + a, near: long * (sweeps ? 0.25 : 0.1), far: long * 1.04 });
}
// Boosts and a readied riposte show on the mech and on elites.
function auras(fx, state) {
  const r = fx.clouds.rng;
  for (const who of [state.mech, ...state.enemies]) {
    const g = who.gear;
    if (!g || (!g.boosts.length && !g.ready && !g.rush) || r() > 0.4) continue;
    fx.clouds.add(g.ready ? FIRE : PLASMA, unitX(who.x + (r() - 0.5) * who.w), unitY(who.y - r() * who.h), 0, -50 - r() * 50, 2.4 + r() * 2.4, -4, 0.3, 0.9);
  }
}

export function stepSkills(fx, state, h) { flames(fx, state); hazards(fx, state); cuts(fx, state, h); auras(fx, state); }
