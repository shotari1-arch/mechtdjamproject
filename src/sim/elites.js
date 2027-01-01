// sim/elites.js - elites hunt the mech, climb and jump, announce every attack and can be clashed while they do.
import { ENEMIES } from '../data/enemies.js';
import { SANDBOX } from '../data/waves.js';
import { CLASH, DIRECTOR } from '../data/tuning.js';
import { applyGravity, moveAndCollide, destroyArea2x2, isSolid, colAtX, rowAtY } from './buildings.js';
import { hurtEnemy } from './hurt.js';
import { canShoot, updateGunner } from './gunner.js';
import { damageMechSlot } from './mechHurt.js';

export function spawnElite(state, x, y = SANDBOX.groundY, id = 'mauler') {
  const d = ENEMIES[id];
  state.enemies.push({
    kind: 'elite', id, x, y, vx: 0, vy: 0, w: d.w, h: d.h,
    hp: d.hp, maxHp: d.hp, facing: -1,
    state: 'hunt', stateT: 0, cooldown: 1.2, hitDone: false,
    launchedTimer: 0, parts: d.parts.map(p => ({ id: p.id, name: p.name, broken: false })),
    seed: Math.random() * 10,
  });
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

function eliteMeleeHit(state, e) {
  const mech = state.mech;
  const d = ENEMIES[e.id];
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

export function updateElite(state, e, dt) {
  const d = ENEMIES[e.id];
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
      hurtEnemy(state, e, e.doomed ? e.hp : d.launchedImpactDamage, { by: 'crush', dx: Math.sign(e.vx || res.wallDir) });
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
  if (canShoot(e)) { updateGunner(state, e, dt); return; }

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
