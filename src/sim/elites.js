// sim/elites.js - elites hunt the mech, climb and jump, announce every attack and can be clashed while they do. They have the
// parts of the mech and lose the same with them: an arm its weapon, a leg half of the speed.
import { CORES } from '../data/cores.js';
import { ENEMIES } from '../data/enemies.js';
import { SANDBOX } from '../data/waves.js';
import { CLASH, DIRECTOR } from '../data/tuning.js';
import { applyGravity, moveAndCollide, destroyArea2x2, isSolid, colAtX, rowAtY } from './buildings.js';
import { finish, hurtEnemy } from './hurt.js';
import { canShoot, updateGunner } from './gunner.js';
import { canUseSkill, createGear, useSkill } from './cores.js';
import { choosePrey, damageMechSlot } from './mechHurt.js';
import { createParts, intact, vitalOf } from './parts.js';

export function spawnElite(state, x, y = SANDBOX.groundY, id = 'mauler') {
  const d = ENEMIES[id], parts = createParts(d.parts), { hp } = vitalOf({ parts });
  state.enemies.push({
    kind: 'elite', id, x, y, vx: 0, vy: 0, w: d.w, h: d.h,
    hp, maxHp: hp, facing: -1, parts, sunk: 0, arm: null, prey: null,
    state: 'hunt', stateT: 0, cooldown: 1.2, hitDone: false,
    launchedTimer: 0, gear: createGear(d.core, d.firstSkill), gain: { reload: 1, fireRate: 1, speed: 1 }, special: false, // special: it announces its skill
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

export const legsOf = e => (intact(e, 'leftLeg') + intact(e, 'rightLeg')) / 2; // share of its speed

// The arm it strikes with next, or none: then it rams.
function nextArm(e) {
  const arms = ENEMIES[e.id].melee.filter(m => intact(e, m.part));
  return arms[(arms.findIndex(m => m.part === e.arm) + 1) % arms.length]?.part || null;
}

function eliteMeleeHit(state, e) {
  const mech = state.mech;
  const d = ENEMIES[e.id];
  if (!mech || state.defeat || e.hitDone) return;
  const dx = mech.x - e.x;
  if (Math.sign(dx) === e.facing && Math.abs(dx) < d.meleeRange + mech.w / 2 &&
      Math.abs(mech.y - e.y) < d.meleeHeight) {
    e.hitDone = true;
    const weapon = d.melee.find(m => m.part === e.arm);
    const edge = e.gear.ready ? CORES[e.gear.core].passive.damage || 1 : 1; // its riposte
    e.gear.ready = false;
    damageMechSlot(state, choosePrey(state, e), (weapon ? weapon.damage : d.ramDamage) * edge, { x: e.facing * d.meleeMomentum, y: 0 }, { by: 'crush', dx: e.facing, dy: 0, from: e });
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
      const blow = { by: 'crush', dx: Math.sign(e.vx || res.wallDir) };
      if (e.doomed) finish(state, e, blow); else hurtEnemy(state, e, d.launchedImpactDamage, { ...blow, part: vitalOf(e) });
      e.launchedTimer = 0;
      e.state = 'recover'; e.stateT = 0;
      e.vx = 0;
    } else if (e.launchedTimer <= 0 && res.grounded) {
      if (e.doomed) finish(state, e, { by: 'crush' });
      e.state = 'hunt'; e.stateT = 0; e.cooldown = d.cooldownTime;
    }
    return;
  }

  if (!mech || state.defeat) { e.vx = 0; moveAndCollide(state, e, dt); return; }
  const dx = mech.x - e.x;
  e.facing = dx >= 0 ? 1 : -1;
  if (canShoot(e)) { updateGunner(state, e, legsOf(e), dt); return; }

  switch (e.state) {
    case 'hunt': {
      // Within reach it holds its ground, and backs off when a lunge ended inside the mech.
      const inReach = Math.abs(mech.y - e.y) < d.telegraphHeight;
      const gap = inReach ? Math.abs(dx) : Infinity, legs = legsOf(e), speed = e.facing * d.speed * legs;
      e.vx = gap > d.standoff ? speed : gap < d.standoff * 0.8 ? -speed : 0;
      if (e.cooldown > 0) e.cooldown -= dt;
      const res = moveAndCollide(state, e, dt);
      if (legs && res.hitWall && res.grounded && gap > d.standoff) e.vy = -d.jumpVel; // climb/jump over obstacles
      const skill = inReach && canUseSkill(e) && gap >= d.skillRange[0] && gap <= d.skillRange[1];
      if (((Math.abs(dx) < d.meleeRange && inReach) || skill) && e.cooldown <= 0 && res.grounded) {
        e.state = 'telegraph'; e.stateT = 0; e.vx = 0; e.arm = nextArm(e); e.special = skill;
        state.events.push({ type: 'TELEGRAPH', x: e.x, y: e.y - e.h, dur: d.telegraphTime });
      }
      break;
    }
    case 'telegraph': {
      e.vx = 0;
      moveAndCollide(state, e, dt);
      if (e.arm && !intact(e, e.arm)) { e.state = 'recover'; e.stateT = 0; break; } // it lost the arm it had raised
      if (e.stateT >= d.telegraphTime) {
        e.hitDone = e.special; // a skill does its own hitting
        if (e.special && !useSkill(state, e)) { e.state = 'recover'; e.stateT = 0; break; } // it lost its head
        e.state = 'attack'; e.stateT = 0;
        if (!e.special) e.vx = legsOf(e) ? e.facing * d.attackLunge : 0;
        state.events.push({ type: 'ELITE_ATTACK', x: e.x, y: e.y - e.h / 2 });
      }
      break;
    }
    case 'attack': {
      if (Math.abs(dx) < d.contact) e.vx = 0;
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
