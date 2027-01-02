// render/pixel/stabilizer.js - where a leg is off, a small engine opens at the hip and holds the machine up. Of the mech and
// of elites. Only a picture: what a lost leg costs is decided in sim/. stabilizers() needs no Canvas.
import { INK, clamp, exact, noise } from './palette.js';

const REACH = 0.8, LENGTH = [26, 74], WIDTH = 5.4, FLOOR = 6; // of the flame [game px], REACH: share of the way to the ground; FLOOR: how far it may lick over the ground
const STEEL = exact('#1e282d', '#3a464d', '#5d6c70', '#98a2ae');
const HULL = ['.###.', '#321#', '#321#', '.#2#.', '#321#', '#210#']; // the nozzle from above its mouth to the mouth: a step of STEEL or # for ink

// at: the joints of the picture (rigPose.js), floor: [game px]. Every engine: { leg, x, y, dx, dy, length, width, power }.
export function stabilizers(body, at, floor) {
  if (body.base === 'wreck') return [];
  return [0, 1].filter(i => !body.legs[i]).map(i => {
    // The two lean outward, so the far one shows past the near leg.
    const hip = at[`leg${i}:thigh`], t = body.time, still = 1 - clamp(Math.abs(body.moveV) / 160, 0, 1), x = hip.x, y = hip.y + 1;
    const dx = (i ? 0.3 : -0.1) * (body.facing < 0 ? -1 : 1) + clamp(-body.moveV * 0.0022, -0.38, 0.38) + Math.sin(t * 5.3 + i * 2) * 0.1 * still, power = 0.78 + 0.22 * Math.sin(t * 11 + i * 1.9) + 0.3 * (noise(t * 20 | 0, i, 4) - 0.5); // it keeps the balance in small bursts
    return { leg: i, x, y, dx, dy: 1, length: clamp(clamp((floor - y) * REACH, ...LENGTH) * power, 9, Math.max(9, floor + FLOOR - y - 4)), width: WIDTH, power };
  });
}

// scale: of the machine, for elites.
export function drawStabilizer(buffer, j, colors, time, lights, scale = 1) {
  const x = Math.round(j.x * scale), y = Math.round(j.y * scale), { px, glow, w, h } = buffer;
  buffer.flame(x, y + 3, j.dx, j.dy, j.length * scale, j.width * scale, colors, time + j.leg * 3);
  HULL.forEach((row, r) => { for (let c = 0; c < row.length; c++) {
    const a = x - buffer.ox + c * 2 - 5, b = y - buffer.oy + r * 2 - 8, v = row[c] === '#' ? INK : row[c] === '.' ? 0 : STEEL[+row[c]];
    if (v) for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (a + p >= 0 && b + q >= 0 && a + p < w && b + q < h) { px[(b + q) * w + a + p] = v; glow[(b + q) * w + a + p] = 0; }
  } });
  lights.push({ x, y: y + 12, z: 10, r: 62 * scale, power: 0.9 * j.power, kind: 2 });
}
