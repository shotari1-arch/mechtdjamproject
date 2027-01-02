// render/fx/pieces.js - pieces of parts as small rigid bodies in game pixels: they fall, tumble on their real
// outline and come to rest. A body can carry several parts, so a cut arm falls together with its gun.
// Visual only. Body: { x, y, turn, vx, vy, spin, k2, hull: [[x, y]], items: [{ q, map, x, y, angle, side }] }
// x, y of hull points and items: offset from the center of mass at turn 0.
import { PIECES } from '../../data/damage.js';

const { gravity, bounce, friction } = PIECES, TIP = 34, TIRED = 1.5; // TIRED: [s] a bent piece may lie stable on its tall side, then it stays like that

export function createBody(items, hull, x, y, motion) {
  const k2 = Math.max(12, hull.reduce((s, p) => s + p[0] * p[0] + p[1] * p[1], 0) / hull.length * 0.45);
  return { x, y, turn: 0, vx: 0, vy: 0, spin: 0, k2, hull, items, rest: 0, ...motion };
}
// Where an item is now: the joint-free center of its image and its angle.
export function placeItem(b, item, out) {
  const c = Math.cos(b.turn), s = Math.sin(b.turn);
  out.x = b.x + item.x * c - item.y * s; out.y = b.y + item.x * s + item.y * c; out.angle = item.angle - item.side * b.turn;
  return out;
}

function tall(hull, c, s) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of hull) { const a = x * c - y * s, b = x * s + y * c; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
  return y1 - y0 > (x1 - x0) * 1.25;
}

// A blast at (x, y) throws the pieces within r about; v: the speed it gives the nearest one.
export function kickPieces(bodies, x, y, r, v) {
  for (const b of bodies) {
    const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, k = (1 - d / r) * v;
    if (k > 0) Object.assign(b, { vx: b.vx + dx / d * k, vy: b.vy + dy / d * k * 0.5 - k * 0.6, spin: b.spin + (dx < 0 ? -1 : 1) * k * 0.03, rest: 0 });
  }
}

export function stepPieces(bodies, h, floorAt, onLand) {
  for (const b of bodies) {
    if (b.rest > 0.4) continue;
    b.vy += gravity * h; b.x += b.vx * h; b.y += b.vy * h; b.turn += b.spin * h;
    const c = Math.cos(b.turn), s = Math.sin(b.turn), floor = floorAt(b.x, b.y);
    let deepest = 0;
    for (const [px, py] of b.hull) {
      const rx = px * c - py * s, ry = px * s + py * c, depth = b.y + ry - floor;
      if (depth <= 0) continue;
      deepest = Math.max(deepest, depth);
      const vx = b.vx - b.spin * ry, vy = b.vy + b.spin * rx;
      if (vy <= 0) continue;
      const down = vy * (1 + (vy > 60 ? bounce : 0)) / (1 + rx * rx / b.k2), side = Math.max(-down * friction, Math.min(down * friction, vx / (1 + ry * ry / b.k2)));
      if (vy > 90 && onLand) onLand(b.x + rx, floor, vy);
      b.vy -= down; b.vx -= side; b.spin += (-down * rx + side * ry) / b.k2;
    }
    if (deepest > 0) { b.y -= deepest; b.spin *= 0.93; }
    const standing = deepest > 0 && (b.stood || 0) < TIRED && tall(b.hull, c, s);
    if (standing) b.stood = (b.stood || 0) + h;
    if (standing && Math.abs(b.spin) < 1.6) b.spin += (b.spin < 0 ? -1 : 1) * TIP * h; // a long piece never balances on its end
    b.air = deepest > 0 ? 0 : (b.air || 0) + h; // rocking from one end to the other counts as lying on the ground
    const calm = b.air < 0.1 && !standing && Math.hypot(b.vx, b.vy) < 26 && Math.abs(b.spin) < 2.5;
    b.rest = calm ? b.rest + h : Math.max(0, b.rest - 2 * h); // one jolt while it trembles on its spot does not start it over
  }
}
