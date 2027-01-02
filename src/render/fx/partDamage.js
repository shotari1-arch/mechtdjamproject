// render/fx/partDamage.js - damage to the parts of one figure: which part a shot meets, the mark it leaves, and
// what comes off. A part breaks when its marks separate it, so the shape of the break follows from the shots.
// Works in game pixels. Visual only: HP and loss of function stay in sim/.
import { DAMAGE, PIECES } from '../../data/damage.js';
import { DamageMap, anchorOf, hullOf, touches } from '../pixel/damageMap.js';
import { BREAKS, MARKS } from '../pixel/damageMarks.js';
import { IMAGES, partCell } from '../pixel/partImages.js';
import { seededRandom } from '../pixel/palette.js';
import { createBody, placeItem, stepPieces } from './pieces.js';

// What hangs on what: group:part -> carrier.
const CARRIER = [
  [/^(arm[01]):hand/, '$1:forearm'], [/^arm0:barrel/, 'arm0:cannon'], [/^arm0:cannon/, 'arm0:forearm'], [/^(arm[01]):forearm/, '$1:shoulder'],
  [/^(leg[01]):foot/, '$1:shin'], [/^(leg[01]):shin/, '$1:thigh'], [/^leg[01]:thigh/, 'torso:hips'],
  [/^(?:arm|leg)[01]:husk/, 'torso:torso'], [/^torso:pad/, 'torso:torso'], [/^torso:torso/, 'torso:hips'], [/^(head|pack|launcher|arm[01]:shoulder)/, 'torso:torso'],
];
const carrierOf = key => { for (const [match, to] of CARRIER) if (match.test(key)) return key.replace(match, to).replace(/(:(?:forearm|cannon|shoulder|shin|thigh|hips|torso)).*/, '$1'); return null; };
const spot = { x: 0, y: 0, angle: 0 }, intact = new Map(); // id -> the map of an undamaged part
const intactMap = id => { let m = intact.get(id); if (!m) intact.set(id, m = new DamageMap(id)); return m; };

export class PartDamage {
  // host: { spark(x, y, dx, dy, n, speed), smoke(x, y, n), shard(x, y, dx, dy, r), dust(x, y) } in game pixels.
  constructor(host, seed = 5) { this.host = host; this.rng = seededRandom(seed); this.reset(); }
  reset() { this.maps = new Map(); this.missing = new Set(); this.bodies = []; this.stumps = []; this.wounds = []; this.now = 0; }

  // Parts that are new again: no marks, and back in their place. What still lies in the street stays there.
  mend(test) {
    for (const k of [...this.maps.keys()]) if (test(k)) this.maps.delete(k);
    for (const k of [...this.missing]) if (test(k)) this.missing.delete(k);
    this.stumps = []; this.wounds = [];
  }

  map(q) { let m = this.maps.get(q.key); if (!m) this.maps.set(q.key, m = new DamageMap(q.id)); return m; }

  // placed: [{ q, x, y, angle, side }] - the parts of the figure in drawing order, x, y = joint.
  // A part that still holds stops a shot even where it already has a hole.
  partAt(placed, x, y) { return this.partsAt(placed, x, y)[0] || null; }
  partsAt(placed, x, y, holes = false) {
    const out = [];
    for (let i = placed.length - 1; i >= 0; i--) {
      const p = placed[i];
      if (this.missing.has(p.q.key)) continue;
      const m = this.maps.get(p.q.key), cell = m && (holes || m.broken) ? m.cellAt(p.angle, p.side, this.now) : partCell(p.q.id, p.angle, p.side);
      const N = cell.size, a = Math.round(x) - Math.round(p.x) - cell.dx + N / 2, b = Math.round(y) - Math.round(p.y) - cell.dy + N / 2;
      if (a >= 0 && b >= 0 && a < N && b < N && cell.px[(b * N + a) * 6 + 2]) out.push(p);
    }
    return out;
  }

  // A point of part p on the side a blow along (dx, dy) comes from. depth: 0 = its middle, 1 = its outline.
  facing(p, dx, dy, depth) {
    const m = this.maps.get(p.q.key) || intactMap(p.q.id), n = Math.hypot(dx, dy), [a, b] = n ? turnLocal(p, -dx / n, -dy / n) : [0, 0], s = (this.rng() - 0.5) * 12, u = -b * s, v = a * s;
    let r = 0;
    while (n && r < 30 && m.has(u + a * (r + 1), v + b * (r + 1))) r++;
    return toWorld(p, u + a * r * depth, v + b * r * depth);
  }

  // The shield is gone: the same hit marks the part, breaks it, and everything in `lose` comes off.
  // spec: { mark, lose: matches part keys, whole: the marked part holds }
  breach(kind, placed, { mark, lose, whole }, dx, dy) {
    const D = DAMAGE[kind], parts = placed.filter(p => mark.test(p.q.key) && !this.missing.has(p.q.key));
    for (const p of parts) for (let i = 1; i <= D.volley; i++) {
      if (!this.missing.has(p.q.key)) this.hit(kind, placed, ...this.facing(p, dx, dy, 0.5), dx, dy, { part: p, whole, breaks: !whole && i === D.volley });
    }
    if (!lose) return;
    const loose = placed.filter(p => lose.test(p.q.key) && !this.missing.has(p.q.key));
    for (const p of loose.filter(p => !loose.some(c => c !== p && this.carries(c.q.key, p.q.key)))) this.drop(kind, placed, p, dx, dy);
  }
  // Part p comes off in one piece, with its mark and everything that hangs on it.
  drop(kind, placed, p, dx, dy) {
    const at = this.facing(p, dx, dy, 0.5);
    this.hit(kind, placed, ...at, dx, dy, { part: p, whole: true });
    const load = placed.filter(c => c === p || (!this.missing.has(c.q.key) && this.carries(p.q.key, c.q.key)));
    const carrier = placed.find(c => c.q.key === carrierOf(p.q.key) && !this.missing.has(c.q.key));
    if (carrier) { const [u, v] = toLocal(carrier, p.x, p.y); this.wounds.push({ key: carrier.q.key, u, v, t: 0 }); }
    const [cx, cy] = balance(load.map(c => [...center(c), IMAGES[c.q.id].area]));
    this.toss(kind, placed, load.map(c => [c, this.maps.get(c.q.key) || null]), [], cx, cy, ...at, dx, dy - 0.4);
  }

  // One hit at (x, y) flying along (dx, dy). Returns the part it met.
  // o: { from: where a beam was before, part: aim at this one, whole: it only leaves its mark, breaks: it breaks the part }
  hit(kind, placed, x, y, dx, dy, o = {}) {
    const D = DAMAGE[kind];
    if (D.pierce && !o.part) { // a beam reaches every part in its line
      const seen = this.partsAt(placed, x, y, true);
      for (const part of placed) if (!this.missing.has(part.q.key) && touches(part.q.id, ...toLocal(part, x, y), D.halo)) this.hit(kind, placed, x, y, dx, dy, { ...o, part });
      return seen[0] || null;
    }
    const p = o.part || this.partAt(placed, x, y);
    if (!p || this.missing.has(p.q.key)) return null;
    const m = this.map(p.q), [u, v] = toLocal(p, x, y), dir = turnLocal(p, dx, dy);
    const mark = { u, v, x: dir[0], y: dir[1], rng: this.rng, now: this.now, down: turnLocal(p, 0, 1), from: o.from ? toLocal(p, ...o.from) : [u - dir[0] * 9 - 2, v - dir[1] * 9 - 9] };
    const before = m.removed;
    MARKS[kind](m, mark);
    m.hits[kind] = (m.hits[kind] || 0) + 1;
    if (!o.whole && (o.breaks || (D.hits && m.hits[kind] >= D.hits)) && BREAKS[kind]) { BREAKS[kind](m, mark); m.hits[kind] = 0; }
    if (kind === 'blast') for (const near of placed) { // its neighbors are blackened
      if (near === p || this.missing.has(near.q.key)) continue;
      const [a, b] = toLocal(near, x, y);
      if (Math.hypot(a, b) < D.radius + IMAGES[near.q.id].edge / 2) MARKS.scorch(this.map(near.q), { u: a, v: b, rng: this.rng });
    }
    if (m.removed > before && !o.whole) this.separate(kind, placed, p, x, y, dx, dy);
    return p;
  }

  // Splits a part whose marks cut it apart: the piece at the joint stays, the others fall with all they carry.
  separate(kind, placed, p, x, y, dx, dy) {
    const m = this.map(p.q), { label, pieces, chips } = m.pieces(PIECES.chip), image = IMAGES[p.q.id];
    for (const c of chips) { const [cx, cy] = toWorld(p, c.u, c.v); this.host.shard(cx, cy, dx, dy, 1.5); }
    if (pieces.length < 2) return;
    const nearest = (u, v) => pieces.reduce((a, b) => (gapTo(b, u, v) < gapTo(a, u, v) ? b : a));
    const gapTo = (piece, u, v) => { let d = 1e9; for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) { const k = m.index(u + a, v + b); if (k >= 0 && label[k] === piece.id) d = Math.min(d, Math.hypot(a, b)); } return d + Math.hypot(piece.u - u, piece.v - v) * 1e-3; };
    const root = nearest(-image.u, -image.v), cargo = new Map(pieces.map(q => [q.id, []]));
    for (const child of placed) {
      if (this.missing.has(child.q.key) || !this.hangsOn(child.q.key, p.q.key)) continue;
      cargo.get(nearest(...toLocal(p, ...toWorld(child, ...anchorOf(child.q.id)))).id).push(child, ...placed.filter(c => this.carries(child.q.key, c.q.key)));
    }
    m.broken = true;
    const stays = kind === 'blast' ? null : root; // a blast leaves nothing on the joint
    for (const piece of pieces) {
      if (piece === stays) continue;
      const load = cargo.get(piece.id), [cx, cy] = balance([[...toWorld(p, piece.u, piece.v), piece.size / 4], ...load.map(c => [...center(c), IMAGES[c.q.id].area * 0.35])]);
      const hull = piece.hull.map(h => { const w = toWorld(p, ...h); return [w[0] - cx, w[1] - cy]; });
      this.toss(kind, placed, [[p, m.only(label, piece.id)], ...load.map(c => [c, this.maps.get(c.q.key) || null])], hull, cx, cy, x, y, dx, dy, p);
    }
    if (!stays) { this.missing.add(p.q.key); return; }
    m.keep(label, root.id);
    this.stumps.push({ key: p.q.key, u: root.u, v: root.v, t: 0 });
  }
  // Throws parts ([part, its map]) as one body with its center of mass at (cx, cy). hull: the outline of `cut`, the
  // part that was cut through and may stay behind; the others leave the figure.
  toss(kind, placed, parts, hull, cx, cy, x, y, dx, dy, cut = null) {
    const D = DAMAGE[kind], rng = this.rng, away = kind === 'blast' && (cx !== x || cy !== y) ? Math.atan2(cy - y, cx - x) : Math.atan2(dy, dx) + (rng() - 0.5) * 0.9, v = D.push * (0.6 + rng() * 0.7);
    const items = [...parts].sort((a, b) => placed.indexOf(a[0]) - placed.indexOf(b[0])).map(([c, map]) => this.item(c, map, cx, cy));
    for (const [c, map] of parts) {
      if (c === cut) continue;
      this.missing.add(c.q.key);
      hull.push(...hullOf(c.q.id, map).map(h => { const w = toWorld(c, ...h); return [w[0] - cx, w[1] - cy]; }));
    }
    this.bodies.push(createBody(items, hull, cx, cy, { vx: Math.cos(away) * v, vy: Math.sin(away) * v - D.push * 0.35, spin: (rng() - 0.5) * 2 * D.spin }));
  }
  item(p, map, cx, cy) { const [x, y] = toWorld(p, 0, 0); return { q: p.q, map, x: x - cx, y: y - cy, angle: p.angle, side: p.side }; }
  hangsOn(key, carrier) { const c = carrierOf(key); return !!c && carrier.startsWith(c); }
  carries(carrier, key) { for (let k = key; k;) { const c = carrierOf(k); if (!c) return false; if (carrier.startsWith(c)) return true; k = c; } return false; }

  step(h, placed, floorAt) {
    this.now += h;
    stepPieces(this.bodies, h, floorAt, (x, y, v) => this.host.dust(x, y, v));
    for (const w of this.wounds) { // a torn joint burns at first, and never quite stops smoking
      w.t += h;
      const p = placed.find(q => q.q.key === w.key), hot = Math.exp(-w.t / 1.6);
      if (!p || this.missing.has(w.key)) continue;
      const [x, y] = toWorld(p, w.u, w.v);
      if (this.rng() < h * (0.9 + 16 * hot)) this.host.spark(x, y, this.rng() - 0.5, -0.6, 3 + Math.round(4 * hot), 190);
      if (this.rng() < h * (3 + 12 * hot)) this.host.smoke(x, y, 1);
    }
    for (const s of this.stumps) { // cut cables spit sparks for a while
      s.t += h;
      const p = placed.find(q => q.q.key === s.key);
      if (!p || s.t > 3 || this.missing.has(s.key) || this.rng() > h * 9 * (1 - s.t / 3)) continue;
      const [x, y] = toWorld(p, s.u, s.v);
      this.host.spark(x, y, 0, -1, 4, 150); if (this.rng() < 0.4) this.host.smoke(x, y, 1);
    }
  }
  // Draws the fallen pieces into a figure buffer. lights: a list, or (x, y) => the list for that place.
  draw(buffer, o, lights) {
    for (const b of this.bodies) PartDamage.drawBody(buffer, b, { power: 0.15, now: this.now, ...o }, typeof lights === 'function' ? lights(b.x, b.y) : lights);
  }
  static drawBody(buffer, b, o, lights) {
    for (const item of b.items) {
      placeItem(b, item, spot);
      const im = IMAGES[item.q.id], c = Math.cos(spot.angle), z = Math.sin(spot.angle);
      buffer.part(item.q.id, spot.x - (im.u * c - im.v * z) * item.side, spot.y + im.u * z + im.v * c, spot.angle, { ...o, ramps: o.groups ? o.groups[item.q.group] : o.ramps, side: item.side, far: false, damage: item.map }, lights);
    }
  }
}

// Between the picture and a part's own frame (see DamageMap).
function center(p) { const im = IMAGES[p.q.id], c = Math.cos(p.angle), z = Math.sin(p.angle); return [p.x + (im.u * c - im.v * z) * p.side, p.y - (im.u * z + im.v * c)]; }
export function toLocal(p, x, y) { const [a, b] = center(p); return turnLocal(p, x - a, y - b); }
function turnLocal(p, dx, dy) { const c = Math.cos(p.angle), z = Math.sin(p.angle), X = dx * p.side, Y = -dy; return [X * c + Y * z, -X * z + Y * c]; }
export function toWorld(p, u, v) { const [a, b] = center(p), c = Math.cos(p.angle), z = Math.sin(p.angle); return [a + (u * c - v * z) * p.side, b - (u * z + v * c)]; }
function balance(loads) { let x = 0, y = 0, m = 0; for (const [a, b, w] of loads) { x += a * w; y += b * w; m += w; } return [x / m, y / m]; } // center of mass of [x, y, mass]
