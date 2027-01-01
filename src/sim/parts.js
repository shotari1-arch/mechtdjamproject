// sim/parts.js - the parts of an enemy that take hits on their own: where each one is and which one a hit reaches.
// Zones are boxes [left, top, right, bottom] in street pixels from the feet of an enemy that faces right, y down.
// A part may have several zones; giving one of them to a new part in data/enemies.js splits that part.
export const createParts = defs => defs.map(({ id, name, hp, vital = false, zones, sinks = 0 }) => ({ id, name, hp, maxHp: hp, vital, zones, sinks, broken: false }));

export const intact = (e, id) => e.parts.some(p => p.id === id && !p.broken);
export const hasParts = e => e.parts.some(p => p.zones);

// Distance from (x, y) to a part, and its middle. e.sunk: how far the body has come down on its stumps.
function gap(e, zone, x, y) {
  const u = (x - e.x) * e.facing, v = y - e.y - e.sunk;
  return Math.hypot(Math.max(zone[0] - u, 0, u - zone[2]), Math.max(zone[1] - v, 0, v - zone[3]));
}
const middle = (e, p) => {
  const n = p.zones.length, sum = k => p.zones.reduce((s, z) => s + z[k], 0) / n;
  return { part: p, x: e.x + e.facing * (sum(0) + sum(2)) / 2, y: e.y + e.sunk + (sum(1) + sum(3)) / 2 };
};

// What is broken no longer stops a shot, the vital part takes the hit.
export const reached = (e, part) => (part.broken ? e.parts.find(p => p.vital) : part);

// The part a hit at (x, y) reaches: the nearest one, of equals the first in the data.
export function partAt(e, x, y) {
  let best = null, near = Infinity;
  for (const p of e.parts) {
    const d = Math.min(...p.zones.map(z => gap(e, z, x, y)));
    if (d < near) { near = d; best = p; }
  }
  return reached(e, best);
}

// What a blast reaches, each at its own place: every part of fodder, the whole of an elite.
export const targetsOf = e => (hasParts(e) ? e.parts.filter(p => !p.broken).map(p => middle(e, p)) : [{ part: null, x: e.x, y: e.y - e.h / 2 }]);
