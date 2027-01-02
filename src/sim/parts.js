// sim/parts.js - parts that take hits on their own, of enemies and of the mech: how one wears down, where those of an
// enemy are and which one a hit reaches.
// Zones are boxes [left, top, right, bottom] in street pixels from the feet of an enemy that faces right, y down.
// A part may have several zones; giving one of them to a new part in data/enemies.js splits that part.
export const createParts = defs => defs.map(({ id, name, hp, shield = 0, vital = false, zones, sinks = 0, pair = null }) => ({ id, name, shield, maxShield: shield, hp, maxHp: hp, vital, zones, sinks, pair, broken: false }));

// Every part wears the same way: the shield first, and the hit that breaks it stops there; then the armor, then the part
// is off. part: { shield, hp, broken }. Returns what the hit met: 'shield', 'breach', 'armor' or 'lost'.
export function wear(part, amount) {
  if (part.shield > 0) { part.shield = Math.max(0, part.shield - amount); return part.shield > 0 ? 'shield' : 'breach'; }
  part.hp = Math.max(0, part.hp - amount);
  if (part.hp > 0) return 'armor';
  part.broken = true;
  return 'lost';
}

export const intact = (e, id) => e.parts.some(p => p.id === id && !p.broken);
export const vitalOf = e => e.parts.find(p => p.vital);

// Distance from (x, y) to a part, and its middle. e.sunk: how far the body has come down on its stumps.
function gap(e, zone, x, y) {
  const u = (x - e.x) * e.facing, v = y - e.y - e.sunk;
  return Math.hypot(Math.max(zone[0] - u, 0, u - zone[2]), Math.max(zone[1] - v, 0, v - zone[3]));
}
export const middle = (e, p) => {
  const n = p.zones.length, sum = k => p.zones.reduce((s, z) => s + z[k], 0) / n;
  return { part: p, x: e.x + e.facing * (sum(0) + sum(2)) / 2, y: e.y + e.sunk + (sum(1) + sum(3)) / 2 };
};

// What is broken no longer stops a shot: the other one of a pair takes the hit, then the vital part.
export function reached(e, part) {
  if (!part.broken) return part;
  const pair = e.parts.find(p => p.id === part.pair);
  return pair && !pair.broken ? pair : vitalOf(e);
}

// The part a hit at (x, y) reaches: the nearest one, of equals the first in the data.
export function partAt(e, x, y) {
  let best = null, near = Infinity;
  for (const p of e.parts) {
    const d = Math.min(...p.zones.map(z => gap(e, z, x, y)));
    if (d < near) { near = d; best = p; }
  }
  return reached(e, best);
}

// What a blast reaches, each at its own place.
export const targetsOf = e => e.parts.filter(p => !p.broken).map(p => middle(e, p));
