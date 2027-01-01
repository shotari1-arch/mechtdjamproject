// sim/mechHurt.js - the mech takes damage: slot HP, loss of function, the shove and the fall.
import { applyHit, freeze, hitTest, knockDown } from './body/hits.js';
import { airborne } from './body/status.js';
import { syncMech, toBodyX, toBodyY } from './mechWorld.js';

export const SLOT_KEYS = ['leftArm', 'rightArm', 'legs', 'torso', 'booster'];

// impulse: optional momentum { x, y } of the hit [t * body units / s]; the mass decides how far it throws.
// wound: { by, dx, dy } - the kind of damage (data/damage.js) and its direction, for the marks it leaves.
// A slot's HP is its energy shield: MECH_HIT.left is what remains of it, and the hit that breaks it reaches the part.
export function damageMechSlot(state, slotKey, dmg, impulse = null, wound = { by: 'crush', dx: 0, dy: 0 }) {
  const mech = state.mech;
  if (!mech || state.defeat) return;
  const slot = mech.slots[slotKey], body = mech.body;
  if (!slot || slot.broken) return;
  const J = impulse && { x: impulse.x / mech.mass, y: impulse.y / mech.mass };
  slot.hp -= dmg;
  state.events.push({ type: 'MECH_HIT', x: mech.x, y: mech.y - mech.h / 2, slot: slotKey, heavy: !!J, left: Math.max(0, slot.hp) / slot.maxHp, ...wound });
  if (slot.hp <= 0) {
    slot.hp = 0;
    slot.broken = true;
    state.events.push({ type: 'PART_BROKEN', x: mech.x, y: mech.y - mech.h / 2, slot: slotKey, partId: slot.part.id, facing: mech.facing, ...wound });
    body.disabled.legs = mech.slots.legs.broken;
    body.disabled.thrusters = mech.slots.booster.broken;
    if (slotKey === 'leftArm') body.drive.salvo = 0; // the rest of a salvo goes down with the launcher
    if (slotKey === 'torso') {
      state.defeat = true;
      state.events.push({ type: 'MECH_DOWN', x: mech.x, y: mech.y - mech.h / 2, ...wound });
      const push = J || { x: -body.facing * 60, y: 0 };
      knockDown(body, { x: push.x * 2.2 + body.moveV * 0.4, y: push.y - 120 });
      syncMech(state);
      return;
    }
  }
  if (!J) return;
  applyHit(body, J);
  if (airborne(body)) body.vy -= J.y * 0.5;
  freeze(body, 0.045);
}

// The slot a shot reaches at this joint of the body (see BONES in data/rig.js). back: it came from behind.
function slotAt(mech, joint, back) {
  const limb = /^(elbow|hand)0/.test(joint) ? 'rightArm' : /^(elbow|hand)1/.test(joint) ? 'leftArm' : /^(knee|ankle|toe)/.test(joint) ? 'legs' : back && joint !== 'head' ? 'booster' : 'torso';
  return mech.slots[limb].broken ? 'torso' : limb; // what is broken no longer stops a shot
}

// A shot on its way from a to b, in street pixels. Returns whether it hit the mech.
export function shootMech(state, type, a, b) {
  const mech = state.mech;
  if (!mech || state.defeat || Math.abs(b.x - mech.x) > mech.h || Math.abs(b.y - mech.y + mech.h / 2) > mech.h) return false;
  const at = p => ({ x: toBodyX(p.x), y: toBodyY(state, p.y) }), hit = hitTest(mech.body, at(a), at(b));
  if (!hit) return false;
  const n = Math.hypot(b.x - a.x, b.y - a.y) || 1, dx = (b.x - a.x) / n, dy = (b.y - a.y) / n;
  damageMechSlot(state, slotAt(mech, hit.joint, dx * mech.facing > 0), type.harm, { x: dx * type.momentum, y: dy * type.momentum }, { by: type.by, dx, dy });
  return true;
}
