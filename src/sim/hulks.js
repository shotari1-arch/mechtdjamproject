// sim/hulks.js - what is left of an elite between its death and its blast. It falls, and until it bursts it stops the shots and blades of
// the player like a living one; enough of them make it burst early. Towers and enemies no longer care about it.
// state.hulks: [{ enemy, t: [s] since its death, hp, y: of its feet, vy }]. Numbers: HULK in data/tuning.js.
import { HULK } from '../data/tuning.js';
import { applyGravity, surfaceBelow } from './buildings.js';
import { clamp, lerp } from './body/math.js';

export function addHulk(state, enemy) { state.hulks.push({ enemy, t: 0, hp: HULK.hp, y: enemy.y, vy: 0 }); }

// Where it is now, like the box of an enemy: x of its middle, y of its lower edge.
export function boxOf({ enemy: e, t, y }) {
  const k = clamp(t / HULK.fall, 0, 1) ** 2;
  return { x: e.x + e.facing * e.h * HULK.ahead * k, y, w: lerp(e.w, e.h * HULK.long, k), h: lerp(e.h, e.h * HULK.low, k) };
}
// The one at (x, y), r: how far around it. met: those that do not count.
export const hulkAt = (state, x, y, r, met) => state.hulks.find(q => { const b = boxOf(q); return q.hp > 0 && !(met && met.has(q)) && Math.abs(x - b.x) < b.w / 2 + r && y < b.y + r && y > b.y - b.h - r; });

// blow: { by, dx, dy, x, y }.
export function hitHulk(state, hulk, amount, { by, dx = 0, dy = 0, x, y }) {
  hulk.hp -= amount; hulk.by = by;
  state.events.push({ type: 'HULK_HIT', enemy: hulk.enemy, x, y, by, dx, dy, amount });
}

export function updateHulks(state, dt) {
  for (const q of state.hulks) {
    const floor = surfaceBelow(state.grid, q.enemy.x, q.y - 1);
    q.t += dt; applyGravity(q, dt); q.y += q.vy * dt;
    if (q.y >= floor) { q.y = floor; q.vy = 0; }
    if (q.t < HULK.time && q.hp > 0) continue;
    const b = boxOf(q); q.done = true;
    state.events.push({ type: 'HULK_BURST', enemy: q.enemy, x: b.x, y: b.y - b.h / 2 });
  }
  state.hulks = state.hulks.filter(q => !q.done);
}
