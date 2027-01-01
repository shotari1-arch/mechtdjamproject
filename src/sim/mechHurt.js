// sim/mechHurt.js - the mech takes damage: shield and armor of its parts, loss of function, the shove and the fall.
import { loseLeg } from './body/drive.js';
import { applyHit, freeze, hitTest, knockDown } from './body/hits.js';
import { airborne } from './body/status.js';
import { syncMech, toBodyX, toBodyY, toStreetX, toStreetY } from './mechWorld.js';
import { ENEMIES } from '../data/enemies.js';
import { RECHARGE } from '../data/tuning.js';
import { wear } from './parts.js';

export const SLOT_KEYS = ['leftArm', 'rightArm', 'head', 'chest', 'leftLeg', 'rightLeg'];
const LEGS = ['leftLeg', 'rightLeg'];
// The joint that stands for each part of the body, and the part of each joint; 0: the near side, which is the left.
const jointOf = { leftArm: 'elbow0', rightArm: 'elbow1', head: 'head', chest: 'chest', leftLeg: 'knee0', rightLeg: 'knee1' };
const limbAt = joint => (/^(elbow|hand)/.test(joint) ? ['leftArm', 'rightArm'] : /^(knee|ankle|toe)/.test(joint) ? LEGS : null);
const slotAt = joint => { const pair = limbAt(joint); return pair ? pair[+joint.at(-1)] : joint === 'head' ? 'head' : 'chest'; };

// What is broken no longer stops a hit: the other leg takes it, then the chest.
function reachedSlot(mech, key) {
  if (!mech.slots[key].broken) return key;
  const other = LEGS.find(k => k !== key && !mech.slots[k].broken);
  return LEGS.includes(key) && other ? other : 'chest';
}

// The part of the mech an elite goes for: the same one until that is off, and first one that has already lost its shield.
export function choosePrey(state, e) {
  const { slots } = state.mech, left = SLOT_KEYS.filter(k => k !== 'chest' && !slots[k].broken), bare = left.filter(k => slots[k].shield <= 0), from = bare.length ? bare : left;
  if (!from.includes(e.prey)) e.prey = from[(Math.random() * from.length) | 0] || 'chest';
  return Math.random() < ENEMIES[e.id].chestBlows ? 'chest' : e.prey;
}

// Where a part of the mech is, in street pixels.
export function placeOf(state, key) {
  const j = state.mech.body.pose[jointOf[key]];
  return { x: toStreetX(j.x), y: toStreetY(state, j.y) };
}

// What losing a part costs beside its weapon or its skill.
function disable(state, key, J, wound) {
  const { mech } = state, { body } = mech;
  if (LEGS.includes(key)) loseLeg(body, LEGS.indexOf(key));
  if (key === 'rightArm') body.drive.salvo = 0; // the rest of a salvo goes down with the launcher
  if (key !== 'chest') return;
  state.defeat = true;
  state.events.push({ type: 'MECH_DOWN', x: mech.x, y: mech.y - mech.h / 2, ...wound });
  const push = J || { x: -body.facing * 60, y: 0 };
  knockDown(body, { x: push.x * 2.2 + body.moveV * 0.4, y: push.y - 120 });
}

// impulse: optional momentum { x, y } of the hit [t * body units / s]; the mass decides how far it throws.
// wound: { by, dx, dy, from } - the kind of damage (data/damage.js), its direction and the elite it came from, if any.
// MECH_HIT.layer: 'shield' or 'armor', left: what remains of it, 0..1. The part itself follows wear() in parts.js.
export function damageMechSlot(state, slotKey, dmg, impulse = null, wound = { by: 'crush', dx: 0, dy: 0 }) {
  const mech = state.mech;
  if (!mech || state.defeat) return;
  const key = reachedSlot(mech, slotKey), slot = mech.slots[key], body = mech.body, met = wear(slot, dmg);
  slot.calm = 0;
  const J = impulse && { x: impulse.x / mech.mass, y: impulse.y / mech.mass }, event = { x: mech.x, y: mech.y - mech.h / 2, slot: key, ...wound };
  const shielded = met === 'shield' || met === 'breach';
  state.events.push({ type: 'MECH_HIT', ...event, amount: dmg, heavy: !!J, layer: shielded ? 'shield' : 'armor', left: shielded ? slot.shield / slot.maxShield : slot.hp / slot.maxHp });
  if (met === 'breach') state.events.push({ type: 'SHIELD_BROKEN', ...event });
  if (met === 'lost') {
    state.events.push({ type: 'PART_BROKEN', ...event, partId: slot.part.id, facing: mech.facing });
    disable(state, key, J, wound);
    syncMech(state);
    if (state.defeat) return;
  }
  if (!J) return;
  applyHit(body, J);
  if (airborne(body)) body.vy -= J.y * 0.5;
  freeze(body, 0.045);
}

// calm: seconds since the last hit on the part.
export function rechargeShields(state, dt) {
  const { slots } = state.mech;
  if (state.defeat) return;
  for (const key of SLOT_KEYS) {
    const slot = slots[key], down = slot.shield <= 0;
    slot.calm += dt;
    if (slot.broken || slot.shield >= slot.maxShield || slot.calm < (down ? RECHARGE.reboot : RECHARGE.delay)) continue;
    slot.shield = Math.min(slot.maxShield, slot.shield + slot.maxShield * RECHARGE.rate * dt);
    if (down) state.events.push({ type: 'SHIELD_UP', ...placeOf(state, key), slot: key });
  }
}

// A shot on its way from a to b, in street pixels. Returns whether it hit the mech.
export function shootMech(state, type, a, b, from = null) {
  const mech = state.mech;
  if (!mech || state.defeat || Math.abs(b.x - mech.x) > mech.h || Math.abs(b.y - mech.y + mech.h / 2) > mech.h) return false;
  const at = p => ({ x: toBodyX(p.x), y: toBodyY(state, p.y) }), hit = hitTest(mech.body, at(a), at(b));
  if (!hit) return false;
  const n = Math.hypot(b.x - a.x, b.y - a.y) || 1, dx = (b.x - a.x) / n, dy = (b.y - a.y) / n;
  damageMechSlot(state, slotAt(hit.joint), type.harm, { x: dx * type.momentum, y: dy * type.momentum }, { by: type.by, dx, dy, from });
  return true;
}
