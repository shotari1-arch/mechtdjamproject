// render/pixel/mechFigure.js - from the skeleton of the mech body to its parts.
import { PAINTS } from '../../data/paints.js';
import { airborne } from '../../sim/body/status.js';
import { groupRamps } from './materials.js';
import { drawShield } from './shields.js';
import { RAMPS, SCALE, clamp, lerp } from './palette.js';
import { PART_SPRITES } from '../../data/partSprites.js';
import { figureOf } from '../../data/weaponFigures.js';

const HEADS = { scout: 'visor', assault: 'antenna', fortress: 'dome' };
const LEVEL = ['forward']; // pictures built from shapes
const AXIS = { forward: 0, up: -Math.PI / 2, down: Math.PI / 2 };

// Every part of a build in drawing order: { id, joint a -> joint b, group, far, key }.
// leftArm: the id of the weapon it holds.
export function partList({ legs, torso, arms, thrusters }, leftArm = 'arm-cannon') {
  const { body, barrel } = figureOf(leftArm);
  const leg = (i, group) => [[`thigh-${legs}`, 'hip' + i, 'knee' + i, group], [`shin-${legs}`, 'knee' + i, 'ankle' + i, group], [`foot-${legs}`, 'ankle' + i, 'toe' + i, group]];
  return [
    [`hand-${arms}`, 'hand1', null, 'arm1'], [`forearm-${arms}`, 'elbow1', 'hand1', 'arm1'], [`shoulder-${arms}`, 'shoulder1', 'elbow1', 'arm1'],
    ...leg(1, 'leg1'),
    [`thruster-${thrusters}`, 'mid', 'chest', 'pack'], ['launcher', 'chest', null, 'launcher'], [`head-${HEADS[torso]}`, 'neck', 'head', 'head'],
    [`hips-${torso}`, 'pelvis', 'mid', 'torso'], [`torso-${torso}`, 'mid', 'chest', 'torso'],
    ...leg(0, 'leg0'),
    [barrel, 'hand0', 'tip', 'arm0'], [`forearm-${arms}`, 'elbow0', 'hand0', 'arm0'], [body, 'hand0', 'tip', 'arm0'], [`shoulder-${arms}`, 'shoulder0', 'elbow0', 'arm0'],
  ].map(([id, a, b, group]) => ({ id, a, b, group, far: group.endsWith('1'), key: group + ':' + id }));
}

// Position (game px) and angle of a part in pose V (body units).
export function placePart(q, V, body, side, out) {
  const A = V[q.a], drive = body.base === 'wreck' ? null : body.drive;
  let { x, y } = A, dx, dy;
  if (q.group === 'launcher') {
    const c = V.chest, d = V.mid, ux = c.x - d.x, uy = c.y - d.y, n = Math.hypot(ux, uy) || 1, tilt = 0.10 + body.drive.hatch * 0.72;
    x = c.x + ux / n * 13 - side * 15; y = c.y + uy / n * 13; dx = side * Math.cos(tilt); dy = -Math.sin(tilt);
  } else {
    const B = q.b ? V[q.b] : { x: V.hand1.x * 2 - V.elbow1.x, y: V.hand1.y * 2 - V.elbow1.y };
    dx = B.x - A.x; dy = B.y - A.y;
    const n = Math.hypot(dx, dy) || 1;
    if (q.a.startsWith('ankle')) { const heel = V['heel' + q.a.slice(5)]; dx = B.x - heel.x; dy = B.y - heel.y; }
    if (q.group === 'pack') { x += dx * 0.62 + dy / n * 17 * side; y += dy * 0.62 - dx / n * 17 * side; }
    if (q.group === 'head') { x += dx / n * 5 + side * 3; y += dy / n * 5; }
    if (q.id.startsWith('barrel') && drive) { const back = Math.max(0, body.drive.kick) * 9; x -= dx / n * back; y -= dy / n * back; }
  }
  if (Math.hypot(dx, dy) < 1) { dx = side; dy = 0; }
  out.x = x * SCALE; out.y = y * SCALE; out.angle = Math.atan2(-dy, side * dx) + AXIS[(PART_SPRITES.parts[q.id] || LEVEL)[0]];
  return out;
}

// Every part of the figure where it is now, in drawing order: [{ q, x, y, angle, side }].
export const placeParts = (list, V, body, side) => list.map(q => ({ q, side, ...placePart(q, V, body, side, {}) }));

function glowPower(q, body, drive) {
  if (q.group === 'pack' || q.id.startsWith('shin')) return 0.25 + (drive ? drive.power : 0);
  if (!drive) return 0.2 + 0.2 * Math.sin(body.time * 22);
  if (q.id.startsWith('cannon') || q.id.startsWith('barrel')) return clamp(1 - drive.cannonCd / drive.cannonReload, 0.2, 1);
  return drive.overheat > 0 ? 0.5 + 0.5 * Math.sin(body.time * 30) : 1;
}

// Draws the mech into the buffer and places the buffer around it.
// o: { paints: { part: paint, see PAINTED in data/paints.js }, list, wear: { group: 0..1 }, missing: Set of part keys, lights, damage: PartDamage,
//   shields: { slot: see drawShield, with the `groups` it covers }, veil: the buffer for the shields, if not this one }
export function drawMechFigure(buffer, V, body, o) {
  const side = body.facing >= 0 ? 1 : -1, drive = body.base === 'wreck' ? null : body.drive, t = body.time; // a wreck has no thrust
  const { paints, list, damage, veil = buffer } = o, missing = damage ? damage.missing : o.missing, lights = [...o.lights], flames = [], colors = RAMPS[PAINTS[paints.chest].flame], calves = RAMPS[PAINTS[paints.legs].flame], parts = body.kit.parts, ramps = groupRamps(paints);
  buffer.ox = Math.round(V.mid.x * SCALE) - (buffer.w >> 1); buffer.oy = Math.round(V.mid.y * SCALE) - (buffer.h >> 1); buffer.clear();
  const at = { x: 0, y: 0, angle: 0 };
  if (drive && drive.power > 0.05) { // the pack: flame along the thrust and its light on the back
    const u = placePart(list.find(q => q.group === 'pack'), V, body, side, at), k = parts.thrusters.bulk, dx = drive.plumeX - side * 0.12, dy = drive.plumeY * 0.9 + 0.1;
    flames.push([u.x, u.y + 12 * k, dx, dy, 46 * drive.power * k, 5.2 * k]);
    lights.push({ x: u.x + dx * 12, y: u.y + 20 * k, z: 12, r: 92, power: drive.power, kind: 2 });
  }
  const drawn = {}, shields = Object.values(o.shields || {});
  let packDrawn = false;
  for (const q of list) {
    if (q.group === 'pack' && !packDrawn) { packDrawn = true; for (const f of flames) buffer.flame(...f, colors, t); }
    if (q.id.startsWith('shin') && !(missing && missing.has(q.key)) && drive && airborne(body) && drive.power > 0.1) { // calf jets
      const i = q.far ? 1 : 0, a = V['knee' + i], b = V['ankle' + i], n = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = parts.legs.bulk;
      buffer.flame(lerp(a.x, b.x, 0.72) * SCALE - side * (b.y - a.y) / n * 9 * k, lerp(a.y, b.y, 0.72) * SCALE + side * (b.x - a.x) / n * 9 * k,
        drive.plumeX * 0.7, 0.6 + drive.plumeY, 22 * drive.power * k, 3 * k, calves, t + i);
    }
    const gone = missing && missing.has(q.key), u = gone && !shields.length ? null : placePart(q, V, body, side, at);
    if (shields.length) (drawn[q.group] || (drawn[q.group] = [])).push(buffer.locate(q.id, u.x, u.y, u.angle, { side })); // a shield keeps its shape while the part falls
    if (gone) continue;
    buffer.part(q.id, u.x, u.y, u.angle, { ramps: ramps[q.group], side, far: q.far, wear: o.wear ? o.wear[q.group] : 0, flash: o.flash, power: glowPower(q, body, drive), damage: damage && damage.maps.get(q.key), now: damage && damage.now }, lights);
  }
  for (const s of shields) drawShield(veil, s.groups.flatMap(k => drawn[k] || []).map(c => ({ ...c, X: c.X + buffer.ox - veil.ox, Y: c.Y + buffer.oy - veil.oy })), s);
  if (drive && drive.slide > 0.1) for (const i of [0, 1]) { // heel jets of a slide
    if (!body.legs[i]) continue;
    buffer.flame(V['heel' + i].x * SCALE, V['heel' + i].y * SCALE - 3, -Math.sign(body.moveV || 1), 0.08, 30 * drive.slide * (drive.dash ? 1 : 0.35), 3 * parts.legs.bulk, calves, t + i);
  }
}
