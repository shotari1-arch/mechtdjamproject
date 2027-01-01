// render/fodderPose.js - where the pieces of fodder are: a small machine driven by something that is not its pilot.
// It moves in jerks: every step snaps into place and stands still. Only reads the enemy.
import { FODDER_FIGURE } from '../data/fodderFigure.js';
import { TAU, clamp, lerp, noise } from './pixel/palette.js';
import { PER_STREET, pxX, pxY } from './space.js';

const { pieces, motion: M } = FODDER_FIGURE;
const DOWN = -Math.PI / 2, BEATS = 4, TWITCH = 7; // beats: poses in a stride; twitch: chances per second
const snap = p => { const q = p * BEATS, i = Math.floor(q); return (i + clamp((q - i) / (1 - M.jerk), 0, 1)) / BEATS; };

function armAngle(e, sway) {
  const near = e.sunk ? M.low : 1, [rest, high, low] = [M.arm[0] * near, M.arm[1], M.arm[2] * near], s = e.strikeT; // on its stumps the ground is close
  if (s < M.raise) return lerp(low, high, clamp(s / M.raise * 1.6 - 0.6, 0, 1));
  return s < M.calm ? high : rest + sway;
}

// Every piece where it is now, in game pixels and drawing order: [{ q, x, y, angle, side }]. t: time of the picture.
export function placeFodder(e, t) {
  const side = e.facing < 0 ? -1 : 1, x = pxX(e.x), y = pxY(e.y) + e.sunk * PER_STREET, phase = snap(x * side / (M.stride * 2) + e.seed), walks = Math.abs(e.vx) > 1;
  const beat = Math.floor(t * TWITCH + e.seed * 9), jolt = noise(beat, 3, e.seed * 10 | 0), twitch = jolt > 0.72 ? (jolt - 0.86) * 1.6 : 0;
  const swing = walks ? Math.sin(phase * TAU) * M.swing : 0.3, lean = (walks ? -0.06 - Math.abs(swing) * 0.16 : 0) + twitch;
  const hip = y - M.hip * Math.cos(swing), c = Math.cos(lean), s = Math.sin(lean), [a, b] = M.shoulder;
  return pieces.map(q => {
    if (q.part === 'torso') return { q, side, x, y: hip, angle: lean };
    const k = q.far ? -1 : 1;
    if (q.part === 'legs') {
      const up = walks && Math.cos(phase * TAU) * k > 0.3; // it swings forward through the air
      return { q, side, x: x + side * k * M.spread * 0.7, y: hip - (up ? M.lift : 0), angle: DOWN + swing * k };
    }
    const u = a + k * 1.5, v = b - k * -1; // the shoulders turn with the body
    return { q, side, x: x + side * (u * c + v * s), y: hip - u * s + v * c, angle: lean + armAngle(e, swing * k * 0.5) + (q.far ? 0.25 : 0) };
  });
}
