// render/fx/mechDamage.js - the fight leaves its marks on the player's mech. Every slot has an energy shield: while it
// holds, a hit only lights it up, and the last one bursts it. Then every hit marks the part, and the one that takes the
// last armor tears it off with all it carries.
import { readiness } from '../../sim/arsenal.js';
import { DAMAGE, SHIELD } from '../../data/damage.js';
import { partList, placeParts } from '../pixel/mechFigure.js';
import { createMotion, remountMotion, stepMotion } from '../pixel/rigPose.js';
import { SCALE } from '../pixel/palette.js';
import { jolt, recoil } from '../pixel/gait.js';
import { FALL } from '../../data/gaits.js';
import { PROJECTILES } from '../../data/projectiles.js';
import { DUST, SMOKE } from './clouds.js';
import { PartDamage } from './partDamage.js';

// groups: of the figure that the shield covers. mark: the part that takes the blow. lose: what comes off.
// whole: the marked part stays on the figure. 0 is the near side, the left of the mech.
export const SLOTS = {
  leftArm: { groups: ['arm0'], mark: /^arm0:(shoulder|forearm)/, lose: /^arm0/ },
  rightArm: { groups: ['arm1', 'launcher'], mark: /^arm1:(shoulder|forearm)/, lose: /^(launcher|arm1)/ },
  leftLeg: { groups: ['leg0'], mark: /^leg0:(thigh|shin)/, lose: /^leg0/ },
  rightLeg: { groups: ['leg1'], mark: /^leg1:(thigh|shin)/, lose: /^leg1/ },
  head: { groups: ['head'], mark: /^head/, lose: /^head/ },
  chest: { groups: ['torso', 'pack'], mark: /^torso:torso/, lose: /^(head|launcher|arm)/, whole: true },
};
const U = 1 / SCALE, NEAR = 460; // [px] an enemy this close raises the weapon

// What a PartDamage throws around, from game pixels to the effects, which work in body units.
export const hostOf = fx => ({
  spark: (x, y, dx, dy, n, speed) => fx.particles.sparks(x * U, y * U, dx, dy, n, speed * U, 1.6),
  smoke: (x, y, n) => { for (let i = 0; i < n; i++) fx.clouds.add(SMOKE, x * U, y * U, (fx.clouds.rng() - 0.5) * 12, -22, 3, 9, 1.1, 0.35); },
  shard: (x, y, dx, dy) => fx.particles.sparks(x * U, y * U, dx, dy - 0.6, 2, 260, 2.4),
  dust: (x, y, v) => fx.clouds.add(DUST, x * U, y * U, 0, -14, 5 + v / 60, 26, 0.6, 0.3),
});

export function createFigure(state, fx) {
  return { frame: state.mech.frame, leftArm: state.mech.leftArm, rightArm: state.mech.rightArm, list: partList(state.mech.frame, state.mech.leftArm, state.mech.rightArm), motion: createMotion(state.mech.frame, state.mech.leftArm, state.mech.rightArm), damage: new PartDamage(hostOf(fx)), shields: {}, broke: {}, flash: 0, hits: 0 };
}

// The end of the painted barrel of an arm in body units, unless it is still on its way up.
export function muzzleOf({ motion }, x, y, arm = 0) { const tip = arm ? motion.tip1 : motion.tip; return Math.hypot(tip.x * U - x, tip.y * U - y) < 110 ? [tip.x * U, tip.y * U] : [x, y]; }

const placedNow = (figure, body) => placeParts(figure, body.pose, body, body.facing >= 0 ? 1 : -1);

// The part of a slot that takes the blow, and where: { placed, part, x, y }.
function spotOf(figure, body, slot, dx, dy) {
  const placed = placedNow(figure, body), all = placed.filter(p => SLOTS[slot].mark.test(p.q.key) && !figure.damage.missing.has(p.q.key)), part = all[figure.hits++ % all.length];
  if (!part) return null;
  const [x, y] = figure.damage.facing(part, dx, dy, 0.9);
  return { placed, part, x, y };
}
// The arms answer what they fire. e: SHOT or BEAM of the mech; the shots of elites and drones have no arm and no source.
export function workArm({ motion }, e, mass) {
  if (e.arm == null && !e.from && e.type !== 'BEAM') return;
  const power = e.type === 'BEAM' ? 1800 : PROJECTILES[e.kind].momentum;
  motion.shot = Math.min(motion.shot, 0.12);
  jolt(motion.gait, 1 - Math.exp(-(power + 330) / mass / 30)); // it is thrown back by what it fires
  if (e.type !== 'BEAM') recoil(motion.gait, e.arm === 1 && !motion.lends ? 1 : 0, Math.min(1, (power / 5600) ** 0.5));
  if (e.arm !== 0) { motion.act = 1; motion.used = true; motion.way = e.from || 'core'; if (motion.twin || motion.lends) motion.kick1 = 1; }
}
// Lights the shield of the slot where the blow came from; the wave runs on over every other shield that is up. left: 0 = it
// bursts. Returns the place in body units.
function light(figure, { body, slots }, slot, left, dx, dy) {
  const at = spotOf(figure, body, slot, dx, dy), { mid } = body.pose;
  if (!at) return null;
  const groups = left > 0 ? Object.keys(SLOTS).filter(k => k === slot || slots[k].shield > 0).flatMap(k => SLOTS[k].groups) : SLOTS[slot].groups;
  figure.shields[slot] = { x: at.x, y: at.y, ox: at.x - mid.x * SCALE, oy: at.y - mid.y * SCALE, t: 0, left, groups, seed: figure.hits };
  return [at.x * U, at.y * U];
}
// e: MECH_HIT or SHIELD_BROKEN. A shield lights up, bare armor takes a mark. Returns where it landed, in body units.
export function hitSlot(fx, e, state) {
  const { figure } = fx, { body } = state.mech;
  jolt(figure.motion.gait, -Math.sign(e.dx || -body.facing) * body.facing * Math.min(1, 0.34 + (e.amount || 20) / 45) * (e.layer === 'shield' ? 0.6 : 1), e.slot); // the blow goes through the whole machine
  if (e.type === 'SHIELD_BROKEN') return light(figure, state.mech, e.slot, 0, e.dx, e.dy);
  if (e.layer === 'shield') return e.left > 0 ? light(figure, state.mech, e.slot, e.left, e.dx, e.dy) : null;
  const at = spotOf(figure, body, e.slot, e.dx, e.dy);
  if (!at) return null;
  figure.damage.hit(e.by, at.placed, at.x, at.y, e.dx, e.dy, { part: at.part, whole: true });
  return [at.x * U, at.y * U];
}
// e: PART_BROKEN. quiet: the part was broken before (new frame parts were mounted).
export function breakSlot(fx, e, state, quiet = false) {
  const { figure } = fx, body = state.mech.body, slot = SLOTS[e.slot];
  if (!slot) return null;
  const at = spotOf(figure, body, e.slot, e.dx, e.dy);
  if (!quiet) jolt(figure.motion.gait, -Math.sign(e.dx || -body.facing) * body.facing, e.slot);
  if (slot.whole && !quiet) { figure.end = e; return at && [at.x * U, at.y * U]; } // the chest: it falls first, see blowUp()
  figure.broke[e.slot] = { by: e.by, dx: e.dx, dy: e.dy, slot: e.slot };
  figure.damage.breach(e.by, placedNow(figure, body), { ...slot, whole: true }, e.dx, e.dy);
  if (quiet) figure.damage.bodies.length = 0;
  return at && [at.x * U, at.y * U];
}
// These slots were repaired in the hangar.
export function mendFigure({ figure }, slots) {
  for (const slot of slots) { const { lose, groups } = SLOTS[slot]; delete figure.broke[slot]; figure.damage.mend(k => (slot === 'chest' ? groups.includes(k.split(':')[0]) : lose.test(k))); }
}
// What is left of a machine that has fallen.
export function blowUp(fx, { mech }) {
  const { figure } = fx, e = figure.end || { by: 'blast', dx: 0, dy: -1 }, placed = placedNow(figure, mech.body), torso = placed.find(p => p.q.key === 'torso:torso');
  figure.damage.breach('blast', placed, SLOTS.chest, 0, -1);
  return [torso.x * U, torso.y * U, e.by];
}
// It goes down: dust where its knees and its body meet the street, sparks and smoke from the core.
function goDown(fx, { motion, damage }, body) {
  const { down } = motion, torso = motion.at['torso:torso'], r = fx.clouds.rng;
  if (!torso) return;
  if (down.hits) { const hard = down.hits === 'body', x = (hard ? torso.x + body.facing * 26 : down.pose.pivot.x) * U, y = down.pose.ground * U; fx.shake.add(hard ? 0.34 : 0.2); fx.particles.add({ kind: 'wave', x, y: y - 3, r: 20, grow: hard ? 520 : 320, life: 0.28 }); for (let i = 0; i < (hard ? 14 : 8); i++) fx.clouds.add(DUST, x + (r() - 0.5) * 90, y - 6, (r() - 0.5) * 360, -20 - r() * 50, 12, 56, 0.7 + r() * 0.5, 0.4); }
  if (r() < (down.t < FALL.blast ? 0.3 : 0.06)) { const p = [torso.x + (r() - 0.5) * 34, torso.y - r() * 40]; damage.host.spark(...p, r() - 0.5, -1, 5, 260); if (r() < 0.6) damage.host.smoke(...p, 2); }
}
// After a swap of frame parts the new ones are clean; what was broken stays broken.
export function remountFigure(fx, state) {
  const { figure } = fx, { mech } = state;
  figure.frame = mech.frame; figure.leftArm = mech.leftArm; figure.rightArm = mech.rightArm; figure.list = partList(mech.frame, mech.leftArm, mech.rightArm); remountMotion(figure.motion, mech.frame, mech.leftArm, mech.rightArm); figure.damage.reset(); figure.shields = {};
  for (const slot in SLOTS) if (mech.slots[slot].broken) breakSlot(fx, figure.broke[slot] || { slot, by: 'crush', dx: 1, dy: 0 }, state, true);
}

export function stepFigure(fx, state, h) {
  const { figure } = fx, { mech } = state, { mid } = mech.body.pose, { damage, motion } = figure;
  motion.alert = mech.swing != null || state.enemies.some(e => Math.abs(e.x - mech.x) < NEAR); motion.reloading = mech.slots.leftArm.reload > 0; motion.beam = !!mech.beam; motion.charging = readiness(mech, 'rightArm') < 1;
  motion.spin.forEach((a, i) => { motion.spin[i] = a + mech.slots[i ? 'rightArm' : 'leftArm'].spin * h * 46; });
  stepMotion(motion, mech.body, h);
  if (motion.down) goDown(fx, figure, mech.body);
  figure.flash = Math.max(0, figure.flash - h);
  for (const k in figure.shields) {
    const s = figure.shields[k];
    s.t += h; s.x = mid.x * SCALE + s.ox; s.y = mid.y * SCALE + s.oy; // it moves with the mech
    if (s.t > (s.left > 0 ? SHIELD.time : SHIELD.burst)) delete figure.shields[k];
  }
  if (damage.maps.size || damage.bodies.length) damage.step(h, placedNow(figure, state.mech.body), (x, y) => fx.floorAt(x * U, y * U) * SCALE);
}
