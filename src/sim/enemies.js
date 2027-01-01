// sim/enemies.js - AI for the three tiers.
// Fodder -> heads for the base, gnaws through building cells in its path.
// Elites -> hunt the mech, climb/jump, engage in clashes. Boss -> phases driven by its destroyed parts.
import { ENEMIES } from '../data/enemies.js';
import { SANDBOX } from '../data/waves.js';
import { CLASH, DIRECTOR } from '../data/tuning.js';
import { moveAndCollide, damageCell, destroyArea2x2, isSolid, colAtX, rowAtY } from './buildings.js';
import { hurtEnemy } from './hurt.js';
import { damageMechSlot, SLOT_KEYS } from './mech.js';

export function spawnFodder(state, x) {
  const d = ENEMIES.fodder;
  state.enemies.push({
    kind: 'fodder', x, y: SANDBOX.groundY, vx: 0, vy: 0, w: d.w, h: d.h,
    hp: d.hp, maxHp: d.hp, facing: -1, gnawTimer: 0, contactCd: 0, seed: Math.random() * 10,
  });
}

export function spawnElite(state, x, y = SANDBOX.groundY) {
  const d = ENEMIES.mauler;
  state.enemies.push({
    kind: 'elite', x, y, vx: 0, vy: 0, w: d.w, h: d.h,
    hp: d.hp, maxHp: d.hp, facing: -1,
    state: 'hunt', stateT: 0, cooldown: 1.2, hitDone: false,
    launchedTimer: 0, parts: d.parts.map(p => ({ id: p.id, name: p.name, broken: false })),
    seed: Math.random() * 10,
  });
}

export function spawnInitial(state) {
  // Spawn clear of the last building (it ends at x = 2352).
  for (let i = 0; i < DIRECTOR.initialFodder; i++) spawnFodder(state, SANDBOX.spawnX - i * DIRECTOR.fodderSpacing);
  state.director.fodderTimer = DIRECTOR.fodderInterval;
  state.director.eliteTimer = DIRECTOR.firstElite; // early, so the clash can be tested
}

// Elites drop in from above near the mech: a walk down the whole street would bury
// them under the collapses fodder causes. Picks the first offset from which the
// elite can reach the mech without a wall it cannot jump over.
export function eliteDropX(state) {
  const grid = state.grid, mechX = state.mech.x;
  const height = col => {
    for (let r = grid.rows - 1; r >= 0; r--) if (isSolid(grid, col, r)) return r + 1;
    return 0;
  };
  const margin = ENEMIES.mauler.w;
  let fallback = null;
  for (const offset of DIRECTOR.eliteDropOffsets) {
    const x = mechX + offset;
    if (x < margin || x > grid.worldWidth - margin) continue;
    if (fallback === null) fallback = x;
    const from = colAtX(x), to = colAtX(mechX), dir = Math.sign(to - from);
    let reachable = true;
    for (let c = from, h = height(from); c !== to && reachable; c += dir) {
      const next = height(c + dir);
      reachable = next - h <= DIRECTOR.eliteClimb;
      h = next;
    }
    if (reachable) return x;
  }
  return fallback;
}

// Sandbox director: endless fodder trickle (capped), one elite roughly every 30 s.
function updateDirector(state, dt) {
  const dir = state.director;
  let fodder = 0, eliteAlive = false;
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    if (e.kind === 'fodder') fodder++;
    else if (e.kind === 'elite') eliteAlive = true;
  }
  dir.fodderTimer -= dt;
  if (dir.fodderTimer <= 0) {
    dir.fodderTimer = DIRECTOR.fodderInterval;
    if (fodder < DIRECTOR.maxFodder) spawnFodder(state, SANDBOX.spawnX + Math.random() * DIRECTOR.spawnJitter);
  }
  dir.eliteTimer -= dt;
  if (dir.eliteTimer <= 0) {
    dir.eliteTimer = DIRECTOR.eliteInterval;
    if (!eliteAlive) spawnElite(state, eliteDropX(state), SANDBOX.groundY - DIRECTOR.eliteDropHeight);
  }
}

function applyGravity(e, dt) {
  e.vy += SANDBOX.gravity * dt;
  if (e.vy > 1500) e.vy = 1500;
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

function eliteMeleeHit(state, e) {
  const mech = state.mech;
  const d = ENEMIES.mauler;
  if (!mech || state.defeat || e.hitDone) return;
  const dx = mech.x - e.x;
  if (Math.sign(dx) === e.facing && Math.abs(dx) < d.meleeRange + mech.w / 2 &&
      Math.abs(mech.y - e.y) < d.meleeHeight) {
    e.hitDone = true;
    const slots = ['torso', 'leftArm', 'rightArm', 'legs'];
    damageMechSlot(state, slots[(Math.random() * slots.length) | 0], d.meleeDamage, { x: e.facing * d.meleeMomentum, y: 0 }, { by: 'crush', dx: e.facing, dy: 0 });
  }
}

// Lower index of a pair of adjacent cells [n, n + 1] that holds the solid cell
// nearest to `center` in [lo, hi] and, when there is one, a solid neighbor of it.
function pairStart(solidAt, lo, hi, center) {
  let hit = center, best = Infinity;
  for (let n = lo; n <= hi; n++) {
    const d = Math.abs(n - center);
    if (d < best && solidAt(n)) { best = d; hit = n; }
  }
  return !solidAt(hit + 1) && solidAt(hit - 1) ? hit - 1 : hit;
}

// Bottom-left cell of the 2x2 area a launched elite breaks: into the wall it
// hit, or down into the roof it landed on.
function impactArea(grid, e, res) {
  if (res.hitWall) {
    const wallCol = colAtX(e.x + res.wallDir * (e.w / 2 + 6));
    const row = pairStart(r => isSolid(grid, wallCol, r),
      res.wallRow, rowAtY(grid, e.y - e.h + 1), rowAtY(grid, e.y - e.h / 2));
    return { col: res.wallDir > 0 ? wallCol : wallCol - 1, row };
  }
  const col = pairStart(c => isSolid(grid, c, res.groundRow),
    colAtX(e.x - e.w / 2 + 1), colAtX(e.x + e.w / 2 - 1), colAtX(e.x));
  return { col, row: Math.max(0, res.groundRow - 1) };
}

function updateElite(state, e, dt) {
  const d = ENEMIES.mauler;
  const mech = state.mech;
  e.stateT += dt;
  applyGravity(e, dt);

  if (e.state === 'launched') {
    e.launchedTimer -= dt;
    const res = moveAndCollide(state, e, dt);
    const hitBuilding = res.hitWall || (res.grounded && res.groundRow >= 0 && res.landedVy > CLASH.roofImpactVy);
    if (hitBuilding && e.launchedTimer > 0) {
      const { col, row } = impactArea(state.grid, e, res);
      state.events.push({ type: 'IMPACT', x: e.x, y: e.y - e.h / 2 });
      destroyArea2x2(state, col, row);
      hurtEnemy(e, e.doomed ? e.hp : d.launchedImpactDamage, 'crush', Math.sign(e.vx || res.wallDir), 0);
      e.launchedTimer = 0;
      e.state = 'recover'; e.stateT = 0;
      e.vx = 0;
    } else if (e.launchedTimer <= 0 && res.grounded) {
      if (e.doomed) e.hp = 0;
      e.state = 'hunt'; e.stateT = 0; e.cooldown = d.cooldownTime;
    }
    return;
  }

  if (!mech || state.defeat) { e.vx = 0; moveAndCollide(state, e, dt); return; }
  const dx = mech.x - e.x;
  e.facing = dx >= 0 ? 1 : -1;

  switch (e.state) {
    case 'hunt': {
      // Within reach it holds its ground, and backs off when a lunge ended inside the mech.
      const inReach = Math.abs(mech.y - e.y) < d.telegraphHeight;
      const gap = inReach ? Math.abs(dx) : Infinity;
      e.vx = gap > d.standoff ? e.facing * d.speed : gap < d.standoff * 0.8 ? -e.facing * d.speed : 0;
      if (e.cooldown > 0) e.cooldown -= dt;
      const res = moveAndCollide(state, e, dt);
      if (res.hitWall && res.grounded && gap > d.standoff) e.vy = -d.jumpVel; // climb/jump over obstacles
      if (Math.abs(dx) < d.meleeRange && inReach && e.cooldown <= 0) {
        e.state = 'telegraph'; e.stateT = 0; e.vx = 0;
        state.events.push({ type: 'TELEGRAPH', x: e.x, y: e.y - e.h, dur: d.telegraphTime });
      }
      break;
    }
    case 'telegraph': {
      e.vx = 0;
      moveAndCollide(state, e, dt);
      if (e.stateT >= d.telegraphTime) {
        e.state = 'attack'; e.stateT = 0; e.hitDone = false;
        e.vx = e.facing * d.attackLunge;
        state.events.push({ type: 'ELITE_ATTACK', x: e.x, y: e.y - e.h / 2 });
      }
      break;
    }
    case 'attack': {
      moveAndCollide(state, e, dt);
      eliteMeleeHit(state, e);
      if (e.stateT >= d.attackTime) { e.state = 'recover'; e.stateT = 0; e.vx = 0; }
      break;
    }
    case 'recover': {
      e.vx = 0;
      moveAndCollide(state, e, dt);
      if (e.stateT >= d.recoverTime) { e.state = 'hunt'; e.stateT = 0; e.cooldown = d.cooldownTime; }
      break;
    }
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
