// sim/fodder.js - fodder: small frames that head for the hangar and gnaw through the building cells in their path.
// Losing a part costs its function and never changes the plan: no legs, no steps, and it runs down by
// itself; no arms, no attacks.
import { ENEMIES } from '../data/enemies.js';
import { SANDBOX } from '../data/waves.js';
import { applyGravity, moveAndCollide, damageCell, isSolid, colAtX, rowAtY } from './buildings.js';
import { hurtEnemy } from './hurt.js';
import { SLOT_KEYS, damageMechSlot } from './mechHurt.js';
import { createParts, intact } from './parts.js';

export function spawnFodder(state, x) {
  const d = ENEMIES.fodder, parts = createParts(d.parts), { hp } = parts.find(p => p.vital);
  state.enemies.push({
    kind: 'fodder', x, y: SANDBOX.groundY, vx: 0, vy: 0, w: d.w, h: d.h, parts, sunk: 0,
    hp, maxHp: hp, facing: -1, gnawTimer: 0, contactCd: 0, strikeT: Infinity, seed: Math.random() * 10,
  });
}

// Bites the lowest solid cell in front, at body height.
function gnaw(state, e, d) {
  const col = colAtX(e.x - e.w / 2 - 3), last = rowAtY(state.grid, e.y - e.h + 1); // row indices grow upward
  for (let r = rowAtY(state.grid, e.y - 1); r <= last; r++) {
    if (!isSolid(state.grid, col, r)) continue;
    damageCell(state, col, r, d.gnawDamage);
    state.events.push({ type: 'GNAW', x: e.x - e.w / 2, y: e.y - e.h / 2 });
    return true;
  }
  return false;
}

const touches = (e, mech) => Math.abs(e.x - mech.x) < (e.w + mech.w) / 2 && Math.abs((e.y - e.h / 2) - (mech.y - mech.h / 2)) < (e.h + mech.h) / 2;

export function updateFodder(state, e, dt) {
  const d = ENEMIES.fodder, mech = state.mech, walks = intact(e, 'legs');
  applyGravity(e, dt);
  e.vx = walks ? -d.speed : 0;
  e.strikeT += dt;
  if (e.contactCd > 0) e.contactCd -= dt;
  const { hitWall } = moveAndCollide(state, e, dt);
  if (hitWall) e.vx = 0;
  if (intact(e, 'arms')) {
    if (hitWall || !walks) { // without legs it still reaches the wall right in front
      e.gnawTimer -= dt;
      if (e.gnawTimer <= 0) { e.gnawTimer = d.gnawInterval; if (gnaw(state, e, d)) e.strikeT = 0; }
    }
    if (mech && !state.defeat && e.contactCd <= 0 && touches(e, mech)) {
      e.contactCd = d.contactInterval; e.strikeT = 0;
      damageMechSlot(state, SLOT_KEYS[(Math.random() * SLOT_KEYS.length) | 0], d.contactDamage, null, { by: 'claw', dx: Math.sign(mech.x - e.x) || 1, dy: 0 });
      if (walks) e.x += 6; // bounced off the mech
    }
  }
  if (!walks) hurtEnemy(state, e, e.maxHp / d.runDown * dt, { ...e.wound, part: e.parts.find(p => p.vital), burning: true });
  // Reached the hangar: despawn (hangar HP belongs to sim/base.js, out of slice scope).
  if (e.x < SANDBOX.hangarWidth - 30) {
    e.hp = 0; e.reachedBase = true;
    state.events.push({ type: 'REACH_BASE', x: e.x, y: e.y - e.h / 2 });
  }
}
