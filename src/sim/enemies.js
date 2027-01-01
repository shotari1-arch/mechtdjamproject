// sim/enemies.js - the sandbox director, the fodder and the death of every enemy. Elites: sim/elites.js.
// Fodder heads for the base and gnaws through building cells in its path.
import { ENEMIES } from '../data/enemies.js';
import { SANDBOX } from '../data/waves.js';
import { DIRECTOR } from '../data/tuning.js';
import { applyGravity, moveAndCollide, damageCell, isSolid, colAtX, rowAtY } from './buildings.js';
import { eliteDropX, spawnElite, updateElite } from './elites.js';
import { SLOT_KEYS, damageMechSlot } from './mechHurt.js';

export function spawnFodder(state, x) {
  const d = ENEMIES.fodder;
  state.enemies.push({
    kind: 'fodder', x, y: SANDBOX.groundY, vx: 0, vy: 0, w: d.w, h: d.h,
    hp: d.hp, maxHp: d.hp, facing: -1, gnawTimer: 0, contactCd: 0, seed: Math.random() * 10,
  });
}

export function spawnInitial(state) {
  // Spawn clear of the last building (it ends at x = 2352).
  for (let i = 0; i < DIRECTOR.initialFodder; i++) spawnFodder(state, SANDBOX.spawnX - i * DIRECTOR.fodderSpacing);
  state.director.fodderTimer = DIRECTOR.fodderInterval;
  state.director.eliteTimer = DIRECTOR.firstElite; // early, so the clash can be tested
}

// Sandbox director: endless fodder trickle (capped), the elites in turn.
function updateDirector(state, dt) {
  const dir = state.director;
  let fodder = 0;
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    if (e.kind === 'fodder') fodder++;
  }
  dir.fodderTimer -= dt;
  if (dir.fodderTimer <= 0) {
    dir.fodderTimer = DIRECTOR.fodderInterval;
    if (fodder < DIRECTOR.maxFodder) spawnFodder(state, SANDBOX.spawnX + Math.random() * DIRECTOR.spawnJitter);
  }
  dir.eliteTimer -= dt;
  if (dir.eliteTimer <= 0) {
    dir.eliteTimer = DIRECTOR.eliteInterval;
    const id = DIRECTOR.eliteOrder[dir.elites++ % DIRECTOR.eliteOrder.length];
    if (!state.enemies.some(e => e.id === id && e.hp > 0)) spawnElite(state, eliteDropX(state), SANDBOX.groundY - DIRECTOR.eliteDropHeight, id);
  }
}

function updateFodder(state, e, dt) {
  const d = ENEMIES.fodder;
  const mech = state.mech;
  e.facing = -1;
  e.vx = -d.speed;
  if (e.contactCd > 0) e.contactCd -= dt;
  const res = moveAndCollide(state, e, dt);
  if (res.hitWall) {
    // Gnaw through the blocking cell at body height (lowest solid cell in front).
    e.vx = 0;
    e.gnawTimer -= dt;
    if (e.gnawTimer <= 0) {
      e.gnawTimer = d.gnawInterval;
      const frontCol = colAtX(e.x - e.w / 2 - 3);
      // Row indices grow upward: scan from the feet row up to the head row.
      const rLo = rowAtY(state.grid, e.y - 1), rHi = rowAtY(state.grid, e.y - e.h + 1);
      for (let r = rLo; r <= rHi; r++) {
        if (isSolid(state.grid, frontCol, r)) {
          damageCell(state, frontCol, r, d.gnawDamage);
          state.events.push({ type: 'GNAW', x: e.x - e.w / 2, y: e.y - e.h / 2 });
          break;
        }
      }
    }
  }
  // Contact damage against the mech.
  if (mech && !state.defeat && e.contactCd <= 0 &&
      Math.abs(e.x - mech.x) < (e.w + mech.w) / 2 && Math.abs((e.y - e.h / 2) - (mech.y - mech.h / 2)) < (e.h + mech.h) / 2) {
    e.contactCd = d.contactInterval;
    damageMechSlot(state, SLOT_KEYS[(Math.random() * SLOT_KEYS.length) | 0], d.contactDamage, null, { by: 'claw', dx: Math.sign(mech.x - e.x) || 1, dy: 0 });
    e.x += 6; // bounced off the mech
  }
  // Reached the hangar: despawn (hangar HP belongs to sim/base.js, out of slice scope).
  if (e.x < SANDBOX.hangarWidth - 30) {
    e.hp = 0; e.reachedBase = true;
    state.events.push({ type: 'REACH_BASE', x: e.x, y: e.y - e.h / 2 });
  }
}

export function updateEnemies(state, dt) {
  updateDirector(state, dt);
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    if (e.kind === 'fodder') { applyGravity(e, dt); updateFodder(state, e, dt); }
    else updateElite(state, e, dt);
  }
  // Death processing: anything at hp <= 0 dies here, whatever damaged it.
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.hp > 0) continue;
    state.enemies.splice(i, 1);
    if (!e.reachedBase) {
      state.kills++;
      state.events.push({ type: 'DEATH', x: e.x, y: e.y - e.h / 2, kind: e.kind, enemy: e, by: 'crush', dx: 0, dy: 0, ...e.wound });
    }
  }
}
