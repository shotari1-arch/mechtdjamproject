// sim/hurt.js - the one place where enemies lose health.
// wound: { by, dx, dy, x, y } - the kind of damage (data/damage.js), its direction and the place of the hit. The last
// one decides how the enemy dies. An elite has one pool of health; of an enemy with parts only the part at (x, y)
// is hit, or `wound.part`. A vital part is the health of its owner, any other one costs what it does.
import { hasParts, partAt, reached } from './parts.js';

export function hurtEnemy(state, e, amount, { by, dx = 0, dy = 0, x = e.x, y = e.y - e.h / 2, part = null, burning = false }) {
  e.wound = { by, dx, dy };
  if (!hasParts(e)) { e.hp -= amount; return; }
  const p = part ? reached(e, part) : partAt(e, x, y);
  p.hp = Math.max(0, p.hp - amount);
  const event = { x, y, enemy: e, part: p.id, by, dx, dy };
  if (!burning) state.events.push({ type: 'PART_HIT', left: p.hp / p.maxHp, ...event });
  if (p.vital) e.hp = p.hp;
  else if (p.hp <= 0) {
    p.broken = true;
    e.sunk += p.sinks; e.h -= p.sinks;
    state.events.push({ type: 'PART_LOST', ...event });
  }
}

// Burning damage ignores armor and keeps the kind that lit it. It eats the part that was lit, then the torso.
export function ignite(e, burn, by, part = null) { e.burn = { t: burn.time, dps: burn.dps, by, part }; }

export function updateBurns(state, dt) {
  for (const e of state.enemies) {
    if (!e.burn || e.hp <= 0) continue;
    const { by, part, dps, t } = e.burn;
    hurtEnemy(state, e, dps * Math.min(dt, t), { by, dx: e.wound.dx, dy: e.wound.dy, part, burning: true });
    e.burn.t -= dt;
    if (e.burn.t <= 1e-9) e.burn = null;
  }
}
