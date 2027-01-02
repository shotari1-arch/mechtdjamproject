// render/pixel/mechFigure.js - the player's mech: which pictures it is made of, where they are, and how they are drawn.
import { PAINTS } from '../../data/paints.js';
import { RIGS } from '../../data/rigs.js';
import { SPUN, figureOf } from '../../data/weaponFigures.js';
import { airborne } from '../../sim/body/status.js';
import { groupRamps } from './materials.js';
import { RAMPS, SCALE, clamp } from './palette.js';
import { drawStabilizer, stabilizers } from './stabilizer.js';
import { pointOf, poseRig } from './rigPose.js';
import { drawShield } from './shields.js';

export const FIGURE_SIZE = [440, 300]; // of a buffer that holds every machine with its longest weapon
const LIMB = /^(arm|leg)[01]$/;

// Every part of a build in drawing order: { id: of its picture, group, key: group:part, far: it lies in the shade }. leftArm, rightArm: the ids of the weapons.
export function partList({ legs, torso, arms }, leftArm = 'arm-cannon', rightArm = 'shoulder-launcher') {
  const from = { arm: arms, leg: legs }, list = [], done = new Set(), [behind, front] = figureOf(leftArm, arms), other = figureOf(rightArm, arms).flat();
  const add = (rig, key) => list.push({ id: rig + '/' + key, group: key.split(':')[0], key, far: key.startsWith('pack:cloak') }), hold = (ids, group = 'arm0') => { for (const id of ids) list.push({ id, group, key: group + ':' + id }); };
  const leg = i => { for (const k of Object.keys(RIGS[legs].parts)) if (k.startsWith('leg1')) list.push({ id: legs + '/' + k, group: 'leg' + i, key: k.replace('leg1', 'leg' + i), far: i === 1 }); }; // a pair of the one seen from the side
  const put = (rig, key) => {
    if (key === 'arm0:hand-pike' && leftArm !== 'pike') return;
    if (key === 'arm0:forearm' && !done.has('pike')) hold(behind);
    if (key === 'arm0:hand-pike') { hold(behind); done.add('pike'); }
    add(rig, key);
    if (key === 'arm0:forearm') hold(front);
    if (key === 'arm1:forearm') hold(other, 'arm1');
  };
  if (rightArm === 'shoulder-launcher') list.push({ id: 'launcher', group: 'launcher', key: 'launcher:launcher' });
  for (const key of Object.keys(RIGS[torso].parts)) {
    const group = key.split(':')[0], rig = LIMB.test(group) ? from[group.slice(0, 3)] : torso;
    if (group.startsWith('leg')) { if (!done.has(group)) { leg(done.has('leg') ? 0 : 1); done.add(group).add('leg'); } } // the far one first
    else if (rig === torso) put(rig, key);
    else if (!done.has(group)) { done.add(group); for (const k of Object.keys(RIGS[rig].parts)) if (k.startsWith(group)) put(rig, k); } // a limb of another machine keeps its own order
  }
  return list;
}

// Every part of the figure where it is now, in drawing order: [{ q, x, y, angle, side }]. figure: { list, motion }, V: the skeleton.
export function placeParts({ list, motion }, V, body, side) {
  const at = poseRig(motion, V, body, side), kick = body.base === 'wreck' ? 0 : Math.max(0, body.drive.kick) * 7;
  return list.map(q => {
    let p = at[q.key];
    if (q.id === 'launcher') p = launcherAt(at['torso:torso'], motion.fit.chest, body.drive.hatch, side);
    else if (!p) { const hand = at[q.group + ':hand'], back = q.id !== 'hand-minigun' ? 0 : q.group === 'arm1' ? motion.kick1 * 5 : kick; // barrels slide back into their drum
      p = { x: hand.x - side * Math.cos(hand.a) * back, y: hand.y + Math.sin(hand.a) * back, a: hand.a }; }
    return { q, side, x: p.x, y: p.y, angle: p.a };
  });
}
// The rocket launcher waits behind the torso and comes up to fire.
function launcherAt(torso, chest, hatch, side) { const p = pointOf(torso, [chest[0] - 12, chest[1] * 0.62 - 26 * hatch], side); return { ...p, a: torso.a + 0.1 + hatch * 0.72 }; }
const hidden = (q, body) => q.id === 'launcher' && body.drive.hatch < 0.06;

function glowPower(q, body, drive) {
  if (!drive) return 0.2 + 0.2 * Math.sin(body.time * 22);
  if (q.id === 'hand-vortex') return clamp(1 - drive.cannonCd / drive.cannonReload, 0.2, 1);
  const low = q.id === 'hand-saber' ? 0.6 : 0; // the blade flickers, but never goes dark
  return drive.overheat > 0 ? Math.max(low, 0.5 + 0.5 * Math.sin(body.time * 30)) : 1;
}

// Draws the mech into the buffer and places the buffer around it.
// o: { paints: { part: paint, see PAINTED in data/paints.js }, list, motion: see rigPose.js, wear: { group: 0..1 }, missing: Set of part keys,
//   lights, damage: PartDamage, shields: { slot: see drawShield, with the `groups` it covers }, veil: the buffer for the shields, if not this one }
export function drawMechFigure(buffer, V, body, o) {
  const side = body.facing >= 0 ? 1 : -1, drive = body.base === 'wreck' ? null : body.drive, t = body.time; // a wreck has no thrust
  const { paints, motion, damage, veil = buffer } = o, missing = (damage ? damage.missing : o.missing) || new Set(), lights = [...o.lights], ramps = groupRamps(paints), { parts } = body.kit;
  const colors = RAMPS[PAINTS[paints.chest].flame], calves = RAMPS[PAINTS[paints.legs].flame], placed = placeParts(o, V, body, side), { at, fit } = motion;
  buffer.ox = Math.round(V.mid.x * SCALE) - (buffer.w >> 1); buffer.oy = Math.round(V.mid.y * SCALE) - (buffer.h >> 1); buffer.clear();
  if (drive && drive.power > 0.05) fit.torso.jets.forEach(([x, y, dx, dy], i, { length }) => { // flames along the thrust and their light on the back
    const key = 'pack:pod' + i, pod = length > 1, base = pod ? at[key] : at['torso:torso'], [px, py] = pod ? fit.torso.parts[key] : [0, 0], k = parts.thrusters.bulk / (pod ? 1.25 : 1);
    if (pod && missing.has(key)) return;
    const p = pointOf(base, [x - px, y - py], side), turn = pod ? pointOf({ x: 0, y: 0, a: base.a }, [dx, dy], side) : { x: drive.plumeX + side * dx, y: drive.plumeY * 0.9 + 0.1 };
    buffer.flame(p.x, p.y, turn.x, turn.y, 50 * drive.power * k, 5.4 * k, colors, t + i);
    lights.push({ x: p.x + turn.x * 12, y: p.y + 14, z: -6, r: 80, power: drive.power / length, kind: 2 });
  });
  if (drive && airborne(body) && drive.power > 0.1) for (const i of [0, 1]) { // calf jets
    const shin = at[`leg${i}:shin`], limb = fit.legs[i].shin, p = pointOf(shin, [limb[0] * 0.7 - 9, limb[1] * 0.7], side);
    if (!missing.has(`leg${i}:shin`)) buffer.flame(p.x, p.y, drive.plumeX * 0.7, 0.6 + drive.plumeY, 22 * drive.power, 3.2, calves, t + i);
  }
  const hips = stabilizers(body, at, body.drive.feetY * SCALE), engine = i => { for (const j of hips) if (j.leg === i) drawStabilizer(buffer, j, calves, t, lights); };
  engine(1); // the far one goes behind the machine
  const drawn = {}, shields = Object.values(o.shields || {});
  for (const p of placed) {
    const { q } = p, gone = missing.has(q.key);
    if (hidden(q, body)) continue;
    if (shields.length) (drawn[q.group] || (drawn[q.group] = [])).push(buffer.locate(q.id, p.x, p.y, p.angle, { side })); // a shield keeps its shape while the part falls
    const spun = SPUN[q.id], id = spun && !(damage && damage.maps.get(q.key)) ? spun[(motion.spin[q.group === 'arm1' ? 1 : 0] | 0) % spun.length] : q.id; // barrels turn
    if (!gone) buffer.part(id, p.x, p.y, p.angle, { ramps: ramps[q.group], side, far: q.far, crisp: true, wear: o.wear ? o.wear[q.group] : 0, flash: o.flash, power: glowPower(q, body, drive), damage: damage && damage.maps.get(q.key), now: damage && damage.now }, lights);
  }
  engine(0);
  const cellsOf = groups => groups.flatMap(k => drawn[k] || []).map(c => ({ ...c, X: c.X + buffer.ox - veil.ox, Y: c.Y + buffer.oy - veil.oy }));
  for (const s of shields) drawShield(veil, cellsOf(s.groups), s);
  if (!drive) return;
  if (o.leftArm === 'flamer' && !missing.has('arm0:forearm')) buffer.flame(motion.tip.x, motion.tip.y, side * Math.cos(motion.aim), -Math.sin(motion.aim), 9 + motion.muzzle * 12, 2.6, RAMPS.ember, t); // the pilot flame
  if (o.leftArm === 'jet-gauntlets' && drive.swing.reach > 0.02 && !missing.has('arm0:forearm')) { const e = at['arm0:forearm']; buffer.flame(e.x, e.y, -side * Math.cos(motion.aim), Math.sin(motion.aim), 34, 4.4, colors, t); } // the punch has a jet of its own
  if (drive.slide > 0.1) for (const i of [0, 1]) { // heel jets of a slide
    if (body.legs[i]) buffer.flame(motion.feet[i].x - side * 4, motion.feet[i].y - 4, -Math.sign(body.moveV || 1), 0.08, 30 * drive.slide * (drive.dash ? 1 : 0.35), 4, calves, t + i);
  }
}
