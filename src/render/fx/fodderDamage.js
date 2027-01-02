// render/fx/fodderDamage.js - the fight leaves its marks on fodder, through the same PartDamage as on the player's mech.
// fx.fodder: enemy -> { damage, wreck, by, hits } from its first hit until its pieces lie still; then every piece is drawn
// once (fx.bake) and moves to fx.wreckPieces: wreck -> bodies, whose items hold pixels (as in gibs.js). Visual only.
import { DAMAGE } from '../../data/damage.js';
import { placeFodder } from '../fodderPose.js';
import { SCALE } from '../pixel/palette.js';
import { dissolve } from './gibs.js';
import { hostOf } from './mechDamage.js';
import { PartDamage } from './partDamage.js';
import { stepPieces } from './pieces.js';

// mark: the pieces that take the blow. lose: what comes off with it; the stumps of the arms stay on.
const LOSS = { arms: { mark: /^arm/ }, legs: { mark: /^leg/, lose: /^leg/ }, torso: { mark: /^torso/, lose: /./ } };
const SETTLE = 6, AT_REST = 0.4, WAKE = 2, CHECK = 0.2, FALL = 4, MELT = 0.5, STAGES = 10; // [s], [game px]; MELT: share that plasma dissolves
const METAL_RUBBLE = 1, PAINT_RUBBLE = 5;

const floorOf = fx => (x, y) => fx.floorAt(x / SCALE, y / SCALE) * SCALE;
function figureOf(fx, e) {
  let f = fx.fodder.get(e);
  if (!f) fx.fodder.set(e, f = { damage: new PartDamage(hostOf(fx), 5 + e.seed * 100 | 0), wreck: null, by: null, hits: 0, t: 0 });
  return f;
}

// ev: PART_HIT. The pieces of a part take the hits in turn.
export function hitFodder(fx, ev) {
  const f = figureOf(fx, ev.enemy), placed = placeFodder(ev.enemy, fx.worldTime), all = placed.filter(p => p.q.part === ev.part && !f.damage.missing.has(p.q.key)), part = all[f.hits++ % all.length];
  if (part) f.damage.hit(ev.by, placed, ...f.damage.facing(part, ev.dx, ev.dy, 0.9), ev.dx, ev.dy, { part, whole: true });
}
export function breakFodder(fx, { enemy, part, by, dx, dy }) {
  const { damage } = figureOf(fx, enemy), placed = placeFodder(enemy, fx.worldTime), { mark } = LOSS[part];
  damage.breach(by, placed, LOSS[part], dx, dy);
  for (const p of placed) { // small as they are, a tear may miss: then the piece comes off whole
    const map = damage.maps.get(p.q.key);
    if (mark.test(p.q.key) && !damage.missing.has(p.q.key) && !(map && map.broken)) damage.drop(by, placed, p, dx, dy);
  }
}
export function killFodder(fx, { enemy, wreck, by, dx, dy }) {
  const f = figureOf(fx, enemy);
  f.damage.breach(by, placeFodder(enemy, fx.worldTime), LOSS.torso, dx, dy);
  f.wreck = wreck; f.by = by;
}

// A piece becomes a picture that stands upright in its new frame.
function bakePiece(fx, b, by) {
  const item = fx.bake(b), c = Math.cos(b.turn), s = Math.sin(b.turn);
  b.hull = b.hull.map(([x, y]) => [x * c - y * s, x * s + y * c]);
  b.items = [item]; b.turn = b.spin = b.vx = b.vy = 0; b.rest = 1;
  b.melt = by === 'plasma' ? DAMAGE.plasma.gibs.melt : 0; b.age = 0;
  return b;
}
// Plasma goes on eating what is left from the top down, then it cools.
function meltPiece(b, h) {
  const was = b.age / b.melt * STAGES | 0;
  b.age = Math.min(b.melt, b.age + h);
  const now = b.age / b.melt * STAGES | 0;
  if (now !== was) dissolve(b.items[0], MELT * now / STAGES, now < STAGES);
  if (b.age >= b.melt) b.melt = 0;
}

const rubbleOf = (fx, bodies) => { for (const b of bodies) for (let i = 0; i < 3; i++) fx.rubble.shard(b.x / SCALE + (i - 1) * 6, b.y / SCALE, (i - 1) * 40, -30, 4 + i, i ? METAL_RUBBLE : PAINT_RUBBLE); };
// The oldest wreck falls to flat rubble.
export function crumble(fx, wreck) {
  rubbleOf(fx, fx.wreckPieces.get(wreck) || []); fx.wreckPieces.delete(wreck);
  for (const [e, f] of fx.fodder) if (f.wreck === wreck) { rubbleOf(fx, f.damage.bodies); fx.fodder.delete(e); }
}

export function stepFodder(fx, state, h) {
  const floor = floorOf(fx);
  for (const [e, f] of fx.fodder) {
    const { damage } = f;
    if (!f.wreck && e.hp <= 0 && e.reachedBase) { rubbleOf(fx, damage.bodies); fx.fodder.delete(e); continue; } // what it lost on the way
    damage.step(h, damage.stumps.length && !f.wreck ? placeFodder(e, fx.worldTime) : [], floor);
    if (!f.wreck) continue;
    f.t += h;
    if (f.t < SETTLE && damage.bodies.some(b => b.rest <= AT_REST)) continue;
    if (fx.bake) fx.wreckPieces.set(f.wreck, damage.bodies.map(b => bakePiece(fx, b, f.by)));
    fx.fodder.delete(e);
  }
  fx.wreckCheck = (fx.wreckCheck || 0) - h;
  const check = fx.wreckCheck <= 0;
  if (check) fx.wreckCheck = CHECK;
  for (const bodies of fx.wreckPieces.values()) {
    for (const b of bodies) {
      if (b.melt) meltPiece(b, h);
      if (b.rest <= AT_REST && (b.fall -= h) <= 0) b.rest = 1; // small pieces may rock forever
      if (!check || b.rest <= AT_REST) continue;
      const y = floor(b.x, b.y);
      if (b.floor !== undefined && y > b.floor + WAKE) { b.rest = 0; b.fall = FALL; } // the roof under it is gone
      b.floor = y;
    }
    if (bodies.some(b => b.rest <= AT_REST)) stepPieces(bodies, h, floor);
  }
}
