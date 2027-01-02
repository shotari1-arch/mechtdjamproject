// sim/hurt.js - the one place where enemies lose health.
// wound: { by, dx, dy, x, y, tower: a tower did it } - the kind of damage (data/damage.js), its direction and the place of the hit. The last
// one decides how the enemy dies. Only the part at (x, y) is hit, or `wound.part`: its shield, then its armor (wear() in
// parts.js). The armor of the vital part is the health of its owner, any other part costs what it does.
import { IMPACT } from '../data/tuning.js';
import { partAt, reached, vitalOf, wear } from './parts.js';

const SHIELDED = { shield: true, breach: true };

export function hurtEnemy(state, e, amount, { by, dx = 0, dy = 0, x = e.x, y = e.y - e.h / 2, part = null, burning = false, tower = false }) {
  e.wound = { by, dx, dy, tower };
  const p = part ? reached(e, part) : partAt(e, x, y), met = wear(p, amount), event = { x, y, enemy: e, part: p.id, by, dx, dy };
  if (!burning) state.events.push({ type: 'PART_HIT', ...event, amount, ...(SHIELDED[met] ? { layer: 'shield', left: p.shield / p.maxShield } : { layer: 'armor', left: p.hp / p.maxHp }) });
  if (met === 'breach') state.events.push({ type: 'SHIELD_BROKEN', ...event });
  if (p.vital) e.hp = p.hp;
  else if (met === 'lost') comeOff(state, e, p, event);
}

function comeOff(state, e, p, event) {
  if (!p.pair || e.parts.find(q => q.id === p.pair).broken) { e.sunk += p.sinks; e.h -= p.sinks; }
  if (e.kind === 'elite') state.hitStop = Math.max(state.hitStop, IMPACT.part);
  state.events.push({ type: 'PART_LOST', ...event });
}

// Takes a part off at once, whatever it had left.
export function losePart(state, e, p, { by, dx = 0, dy = 0, x = e.x, y = e.y - e.h / 2 }) {
  Object.assign(p, { shield: 0, hp: 0, broken: true });
  comeOff(state, e, p, { x, y, enemy: e, part: p.id, by, dx, dy });
}
// Kills it, whatever it had left.
export function finish(state, e, { by, dx = 0, dy = 0 }) {
  Object.assign(vitalOf(e), { shield: 0, hp: 0, broken: true });
  e.hp = 0; e.wound = { by, dx, dy };
}

// Burning damage keeps the kind that lit it. It eats the part that was lit, then the torso.
export function ignite(e, burn, by, part = null) { e.burn = { t: burn.time, dps: burn.dps, by, part }; }

export function updateBurns(state, dt) {
  for (const e of state.enemies) {
    if (!e.burn || e.hp <= 0) continue;
    const { by, part, dps, t } = e.burn;
    hurtEnemy(state, e, dps * Math.min(dt, t), { by, dx: e.wound?.dx, dy: e.wound?.dy, part, burning: true });
    e.burn.t -= dt;
    if (e.burn.t <= 1e-9) e.burn = null;
  }
}
