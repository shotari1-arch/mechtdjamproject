// render/fx/echoes.js - what a dash leaves behind: after-images of the machine at even distances, and streaks of its jets.
// An echo only says where and how old it is; its picture is taken and drawn by scene/slowLook.js. No Canvas here.
import { SCALE } from '../pixel/palette.js';
import { flash } from './impacts.js';

export const ECHO = { life: 0.55, gap: 24, most: 12, deep: 0.97 }; // [s], [game px]; deep: at this pace of the world or less
const { random } = Math;

export function startSlow(fx, x, y) {
  flash(fx, x, y, 96);
  fx.particles.add({ kind: 'ring', x, y, r: 30, grow: 1500, life: 0.09 });
}

export function stepEchoes(fx, state, h) {
  const { body } = state.mech, { mid } = body.pose, x = mid.x * SCALE, y = mid.y * SCALE, last = fx.echoes.at(-1);
  for (const e of fx.echoes) e.t += h;
  fx.echoes = fx.echoes.filter(e => e.t < ECHO.life);
  if (body.base === 'wreck' || !(body.drive.dash || state.pace < ECHO.deep)) return;
  const fast = Math.hypot(body.moveV, body.vy);
  if (fast < 40) return;
  if (!last || Math.hypot(x - last.x, y - last.y) >= ECHO.gap) { fx.echoes.push({ x, y, t: 0, image: null, level: -1 }); if (fx.echoes.length > ECHO.most) fx.echoes.shift(); }
  if (random() < 0.5) { // thin streaks that hang in the slow air
    const back = -Math.sign(body.moveV || body.facing);
    fx.particles.add({ x: mid.x + back * (20 + random() * 30), y: mid.y + (random() - 0.35) * 130, vx: back * (700 + random() * 700), vy: 0, r: 2, life: 0.1, streak: true });
  }
}
