// render/fx/mechDamage.js - the fight leaves its marks on the player's mech. Every slot has an energy shield (its HP):
// while it holds, a hit only lights it up. The hit that breaks it is the first to reach the part and triggers the
// effect of its kind of damage. Losing a slot costs what it carries: an arm its weapon, the torso the whole top.
import { DAMAGE, SHIELD } from '../../data/damage.js';
import { partList, placeParts } from '../pixel/mechFigure.js';
import { SCALE } from '../pixel/palette.js';
import { DUST, SMOKE } from './clouds.js';
import { PartDamage } from './partDamage.js';

// groups: of the figure that the shield covers. mark: the part that takes the blow. lose: what comes off.
// whole: the part is marked but holds - broken legs still carry the mech.
export const SLOTS = {
  rightArm: { groups: ['arm0'], mark: /^arm0:forearm/, lose: /^arm0:(cannon|barrel)/ },
  leftArm: { groups: ['arm1', 'launcher'], mark: /^arm1:forearm/, lose: /^(launcher|arm1:hand)/ },
  torso: { groups: ['torso', 'head'], mark: /^torso:torso/, lose: /^(head|launcher|arm1|arm0:(forearm|cannon|barrel))/, whole: true },
  legs: { groups: ['leg0', 'leg1'], mark: /^leg0:(thigh|shin)|^leg1:shin/, whole: true },
  booster: { groups: ['pack'], mark: /^pack/, whole: true },
};
const U = 1 / SCALE;

// What a PartDamage throws around, from game pixels to the effects, which work in body units.
export const hostOf = fx => ({
  spark: (x, y, dx, dy, n, speed) => fx.particles.sparks(x * U, y * U, dx, dy, n, speed * U, 1.6),
  smoke: (x, y, n) => { for (let i = 0; i < n; i++) fx.clouds.add(SMOKE, x * U, y * U, (fx.clouds.rng() - 0.5) * 12, -22, 3, 9, 1.1, 0.35); },
  shard: (x, y, dx, dy) => fx.particles.sparks(x * U, y * U, dx, dy - 0.6, 2, 260, 2.4),
  dust: (x, y, v) => fx.clouds.add(DUST, x * U, y * U, 0, -14, 5 + v / 60, 26, 0.6, 0.3),
});

export function createFigure(state, fx) {
  return { frame: state.mech.frame, list: partList(state.mech.frame), damage: new PartDamage(hostOf(fx)), shields: {}, broke: {}, flash: 0, hits: 0 };
}

const placedNow = (figure, body) => placeParts(figure.list, body.pose, body, body.facing >= 0 ? 1 : -1);

// Lights the shield of the slot where the blow came from. left: 0 = it bursts.
function light(figure, body, slot, left, dx, dy) {
  const placed = placedNow(figure, body).filter(p => SLOTS[slot].mark.test(p.q.key)), p = placed[figure.hits % placed.length];
  if (!p) return null;
  const [x, y] = figure.damage.facing(p, dx, dy, 0.9), mid = body.pose.mid;
  figure.shields[slot] = { x, y, ox: x - mid.x * SCALE, oy: y - mid.y * SCALE, t: 0, left, groups: SLOTS[slot].groups, seed: ++figure.hits };
  return [x * U, y * U];
}
// e: MECH_HIT. Returns where it landed, in body units.
export function hitShield(fx, e, state) {
  const { figure } = fx, body = state.mech.body;
  return e.slot in SLOTS ? light(figure, body, e.slot, e.left, e.dx, e.dy) : null;
}
// e: PART_BROKEN. quiet: the part was broken before (new frame parts were mounted).
export function breakSlot(fx, e, state, quiet = false) {
  const { figure } = fx, body = state.mech.body, slot = SLOTS[e.slot];
  if (!slot) return null;
  const at = light(figure, body, e.slot, 0, e.dx, e.dy);
  figure.broke[e.slot] = { by: e.by, dx: e.dx, dy: e.dy, slot: e.slot };
  figure.damage.breach(e.by, placedNow(figure, body), slot, e.dx, e.dy);
  if (quiet) { figure.damage.bodies.length = 0; delete figure.shields[e.slot]; }
  return at;
}
// After a swap of frame parts the new ones are clean; what was broken stays broken.
export function remountFigure(fx, state) {
  const { figure } = fx, { mech } = state;
  figure.frame = mech.frame; figure.list = partList(mech.frame); figure.damage.reset(); figure.shields = {};
  for (const slot in SLOTS) if (mech.slots[slot].broken) breakSlot(fx, figure.broke[slot] || { slot, by: 'crush', dx: 1, dy: 0 }, state, true);
}

export function stepFigure(fx, state, h) {
  const { figure } = fx, { mid } = state.mech.body.pose, { damage } = figure;
  figure.flash = Math.max(0, figure.flash - h);
  for (const k in figure.shields) {
    const s = figure.shields[k];
    s.t += h; s.x = mid.x * SCALE + s.ox; s.y = mid.y * SCALE + s.oy; // it moves with the mech
    if (s.t > (s.left > 0 ? SHIELD.time : SHIELD.burst)) delete figure.shields[k];
  }
  if (damage.maps.size || damage.bodies.length) damage.step(h, placedNow(figure, state.mech.body), (x, y) => fx.floorAt(x * U, y * U) * SCALE);
}
