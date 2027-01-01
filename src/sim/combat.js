// sim/combat.js - projectiles, hitboxes, the clash window, hit-stop, debris damage.
// Clash: an elite enters TELEGRAPH (0.45 s); a dash or a canClash weapon attack inside the window triggers
// hitStop 0.30, camera zoom 1.18 for 0.4 s, the elite loses 1 random machine part and takes
// clashBonusKnockback; launchedTimer 0.6: hitting a building destroys a 2x2 cell area and fires recomputeSupport().
import { ENEMIES } from '../data/enemies.js';
import { damageCell, isSolid, colAtX, rowAtY } from './buildings.js';

const POOL_SIZE = 160;
const HITSTOP_TIME = 0.30;
const CLASH_ZOOM_TIME = 0.4;
const CLASH_DASH_RANGE = 135;
const ATTACK_CLASH_WINDOW = 0.15; // early attack frames still count as clashable

export function initProjectiles(state) {
  state.projectiles.length = 0;
  for (let i = 0; i < POOL_SIZE; i++) {
    state.projectiles.push({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0,
      damage: 0, buildingDamageMult: 1, canClash: false, clashBonusKnockback: 0,
    });
  }
}

function spawnProjectile(state, x, y, angle, weapon) {
  for (const p of state.projectiles) {
    if (p.active) continue;
    p.active = true;
    p.x = x; p.y = y;
    p.vx = Math.cos(angle) * weapon.projectileSpeed;
    p.vy = Math.sin(angle) * weapon.projectileSpeed;
    p.life = weapon.range / weapon.projectileSpeed;
    p.damage = weapon.damage;
    p.buildingDamageMult = weapon.buildingDamageMult;
    p.canClash = weapon.canClash;
    p.clashBonusKnockback = weapon.clashBonusKnockback;
    return p;
  }
  return null;
}

export function eliteInClashWindow(e) {
  if (e.kind !== 'elite') return false;
  if (e.state === 'telegraph') return true;
  if (e.state === 'attack' && e.stateT < ATTACK_CLASH_WINDOW) return true;
  return false;
}

// The clash itself (DESIGN.md section 9). dirX: launch direction (away from the mech).
export function triggerClash(state, elite, dirX, knockback) {
  const d = ENEMIES.mauler;
  state.hitStop = HITSTOP_TIME;
  state.camera.zoomTimer = CLASH_ZOOM_TIME;
  const intact = elite.parts.filter(p => !p.broken);
  if (intact.length > 0) {
    const lost = intact[(Math.random() * intact.length) | 0];
    lost.broken = true;
    elite.hp -= d.clashPartDamage;
    state.events.push({ type: 'PART_LOST', x: elite.x, y: elite.y - elite.h / 2, part: lost.id });
  }
  elite.state = 'launched';
  elite.stateT = 0;
  elite.launchedTimer = 0.6;
  elite.launchDirX = dirX;
  elite.vx = dirX * (knockback || 640);
  elite.vy = -430;
  state.events.push({ type: 'CLASH', x: elite.x, y: elite.y - elite.h / 2 });
}

function fireWeapons(state) {
  const mech = state.mech;
  if (!mech || state.defeat) return;
  const arms = [
    { slot: mech.slots.rightArm, firing: state.input.fireL },
    { slot: mech.slots.leftArm, firing: state.input.fireR },
  ];
  for (const { slot, firing } of arms) {
    if (!firing || slot.broken || slot.cd > 0) continue;
    const weapon = slot.part.weapon;
    if (!weapon) continue;
    slot.cd = weapon.cooldown;
    const mx = mech.x + Math.cos(mech.aim) * 26;
    const my = (mech.y - 74) + Math.sin(mech.aim) * 26;
    spawnProjectile(state, mx, my, mech.aim, weapon);
    // Fixed recoil momentum: the velocity change depends on the mech's mass
    // (a cannon-class weapon kicks light / medium / heavy builds at ~262 / 196 / 134 px/s).
    const dv = weapon.momentum / mech.mass;
    mech.vx -= Math.cos(mech.aim) * dv;
    mech.vy -= Math.sin(mech.aim) * dv * 0.45;
    state.events.push({ type: 'SHOT', x: mx, y: my, angle: mech.aim, archetype: weapon.archetype });
  }
}

function pointHitsEnemy(p, e) {
  return p.x > e.x - e.w / 2 && p.x < e.x + e.w / 2 && p.y < e.y && p.y > e.y - e.h;
}

function updateProjectiles(state, dt) {
  const grid = state.grid;
  for (const p of state.projectiles) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) { p.active = false; continue; }
    // Step in two substeps so fast projectiles do not tunnel through cells.
    let consumed = false;
    for (let s = 0; s < 2 && !consumed; s++) {
      p.x += p.vx * dt / 2;
      p.y += p.vy * dt / 2;
      const col = colAtX(p.x), row = rowAtY(grid, p.y);
      if (isSolid(grid, col, row)) {
        damageCell(state, col, row, p.damage * p.buildingDamageMult);
        state.events.push({ type: 'HIT_CELL', x: p.x, y: p.y });
        consumed = true;
        break;
      }
      for (const e of state.enemies) {
        if (e.hp <= 0 || !pointHitsEnemy(p, e)) continue;
        if (p.canClash && eliteInClashWindow(e)) {
          triggerClash(state, e, Math.sign(p.vx) || 1, p.clashBonusKnockback);
          e.hp -= p.damage;
        } else {
          e.hp -= p.damage;
          state.events.push({ type: 'HIT_ENEMY', x: p.x, y: p.y, kind: e.kind });
        }
        consumed = true;
        break;
      }
    }
    if (consumed) p.active = false;
  }
}

// Dashing through a telegraphing elite also triggers the clash.
function updateDashClash(state) {
  const mech = state.mech;
  if (!mech || state.defeat || mech.dashTimer <= 0) return;
  for (const e of state.enemies) {
    if (e.hp <= 0 || !eliteInClashWindow(e)) continue;
    const dx = e.x - mech.x, dy = (e.y - e.h / 2) - (mech.y - mech.h / 2);
    if (dx * dx + dy * dy <= CLASH_DASH_RANGE * CLASH_DASH_RANGE) {
      triggerClash(state, e, Math.sign(dx) || mech.facing, 680);
    }
  }
}

export function updateCombat(state, dt) {
  fireWeapons(state);
  updateProjectiles(state, dt);
  updateDashClash(state);
}
