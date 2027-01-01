// render/pixel/gait.js - the weight of a walking machine: what its trunk, hips and arms do on top of the steps of the
// skeleton. Styles: data/gaits.js. Game pixels and radians. Only reads the body; no Canvas.
import { TAU, clamp, lerp } from './palette.js';

// What a figure remembers. walk: 0..1, phase: of the step cycle (0: the lead foot comes down), drop: the blow of the last
// footfall, tilt: of the trunk, forward is negative. down, pitch, turn, arms: the result for this step.
export const createGait = () => ({ walk: 0, phase: 0, way: 1, side: 0, drop: 0, dropV: 0, tilt: 0, tiltV: 0, lastV: 0, t: 0, feet: ['plant', 'plant'], down: 0, pitch: 0, turn: 0, arms: [0, 0] });

// One step of a damped spring: [value, speed].
function pull(x, v, goal, [hz, damping], h) { const w = TAU * hz; v += ((goal - x) * w * w - 2 * damping * w * v) * h; return [x + v * h, v]; }

export function stepGait(g, body, style, h) {
  const { feet, drive } = body, side = body.facing >= 0 ? 1 : -1, v = body.moveV / (body.kit.walk * body.H), grounded = body.phaseName !== 'air' && body.base !== 'wreck', walks = body.clocked && grounded;
  g.t += h;
  g.walk += ((walks ? clamp(Math.abs(v), 0.35, 1) : 0) - g.walk) * (1 - Math.exp(-(walks ? 7 : 9) * h));
  if (walks) { g.phase = body.phase; g.way += (Math.sign(v * side || 1) - g.way) * (1 - Math.exp(-10 * h)); }
  feet.forEach((f, i) => { // every footfall drives the machine down, a landing more so
    if (f.state === 'plant' && g.feet[i] !== 'plant' && body.legs[i]) g.dropV += style.stomp * TAU * style.spring[0] * (g.feet[i] === 'air' ? 1.6 : 0.6 + 0.4 * g.walk);
    g.feet[i] = f.state;
  });
  if (g.side && g.side !== side) { g.dropV += 1.5 * TAU * style.spring[0]; g.tiltV += 1.6; } // it throws its weight around
  g.side = side;
  const push = drive.commit ? 0 : clamp((v - g.lastV) / h, -6, 6) * side; g.lastV = v; // it leans into a start and rocks when it stops
  [g.drop, g.dropV] = pull(g.drop, g.dropV, 0, style.spring, h);
  [g.tilt, g.tiltV] = pull(g.tilt, g.tiltV, grounded && !drive.dash ? -style.lean * clamp(v * side, -0.5, 1) * (1 - drive.swing.power) - push * 0.035 : 0, [1.9, 0.45], h);
  const a = TAU * g.phase, still = grounded ? 1 - g.walk : 0, breath = Math.sin(g.t * 1.9), stride = Math.cos(a) * g.walk * g.way;
  g.down = g.walk * (style.crouch + style.bob * Math.cos(2 * a - 0.7)) + g.drop + still * (0.9 + 0.9 * breath);
  g.pitch = clamp(g.tilt, -0.55, 0.45) - g.walk * style.nod * Math.cos(2 * a - 1.5) - g.drop * 0.006 + still * 0.012 * breath;
  g.turn = stride * style.yaw; // of the hips; the shoulders go the other way
  g.arms = [-1, 1].map((s, i) => s * stride * style.arm + g.drop * 0.012 - g.tilt * 0.35 + still * 0.03 * Math.sin(g.t * 1.9 - 0.8 - i));
}

// Extra height of a foot on its way, and how its toes point: down as it leaves the ground, up before it lands.
export const footLift = (g, f, style) => (f.state === 'swing' ? g.walk * style.lift * Math.sin(Math.PI * clamp(f.s, 0, 1)) : 0);
export const footRoll = (g, f) => (f.state === 'swing' ? g.walk * lerp(0.5, -0.32, clamp(f.s * 1.15, 0, 1)) * Math.sin(Math.PI * clamp(f.s, 0, 1)) : 0);
