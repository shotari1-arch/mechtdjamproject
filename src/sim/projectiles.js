// sim/projectiles.js - the projectile pool: cannon shells, guided rockets, plain rounds, and blasts.
import { CANNON, LAUNCHER, UNIT, WEAPON_EFFECT } from '../data/kits.js';
import { damageCell, isSolid, colAtX, rowAtY, CELL, cellLeftX, cellTopY } from './buildings.js';
import { eliteInClashWindow, triggerClash } from './clash.js';

const POOL_SIZE = 160;

export function initProjectiles(state) {
  state.projectiles.length = 0;
  for (let i = 0; i < POOL_SIZE; i++) {
    state.projectiles.push({
      active: false, kind: 'rifle', x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 0, index: 0, target: null,
      damage: 0, buildingDamageMult: 1, canClash: false, clashBonusKnockback: 0,
    });
  }
}

// kind: 'cannon', 'rocket' or the archetype of a plain weapon. target: { x, y, enemy? } for rockets.
export function spawnProjectile(state, kind, x, y, angle, weapon, { index = 0, target = null } = {}) {
  const p = state.projectiles.find(q => !q.active);
  if (!p) return null;
  const speed = kind === 'cannon' ? CANNON.launchSpeed * UNIT : kind === 'rocket' ? LAUNCHER.launchSpeed * UNIT : weapon.projectileSpeed;
  return Object.assign(p, {
    active: true, kind, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, t: 0, index, target,
    life: kind === 'cannon' ? Infinity : kind === 'rocket' ? LAUNCHER.life : weapon.range / speed,
    damage: weapon.damage || 0, buildingDamageMult: weapon.buildingDamageMult || 1,
    canClash: weapon.canClash, clashBonusKnockback: weapon.clashBonusKnockback,
  });
}

// What a rocket flies at: the living enemy nearest to the cursor, or the point under the cursor.
export function rocketTarget(state, x, y) {
  let enemy = null, best = LAUNCHER.lockRange * UNIT;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - x, e.y - e.h / 2 - y);
    if (e.hp > 0 && d < best) { best = d; enemy = e; }
  }
  return { x, y, enemy };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Rockets leave slowly, speed up, and after guideAfter turn toward their target.
function guide(p, dt) {
  const t = p.target, speed = Math.hypot(p.vx, p.vy);
  let angle = Math.atan2(p.vy, p.vx);
  if (t && p.t > LAUNCHER.guideAfter) {
    if (t.enemy && t.enemy.hp > 0) { t.x = t.enemy.x; t.y = t.enemy.y - t.enemy.h / 2; }
    const fan = (p.index - (LAUNCHER.salvo - 1) / 2) * UNIT;
    const want = Math.atan2(t.y + fan * LAUNCHER.spread[1] - p.y, t.x + fan * LAUNCHER.spread[0] - p.x), d = want - angle;
    angle += clamp(Math.atan2(Math.sin(d), Math.cos(d)), -LAUNCHER.turnRate * dt, LAUNCHER.turnRate * dt);
  } else if (!t) angle += LAUNCHER.sag * dt * Math.sign(p.vx);
  const v = speed + clamp(LAUNCHER.speed * UNIT - speed, -LAUNCHER.accel * UNIT * dt, LAUNCHER.accel * UNIT * dt);
  p.vx = Math.cos(angle) * v; p.vy = Math.sin(angle) * v;
}

function enemyAt(state, x, y, r) {
  for (const e of state.enemies) {
    if (e.hp > 0 && Math.abs(x - e.x) < e.w / 2 + r && y < e.y + r && y > e.y - e.h - r) return e;
  }
  return null;
}

// A hit on an enemy. Inside the clash window a canClash weapon launches it.
function strike(state, p, e, damage) {
  if (p.canClash && eliteInClashWindow(e)) triggerClash(state, e, Math.sign(p.vx) || 1, p.clashBonusKnockback);
  else state.events.push({ type: 'HIT_ENEMY', x: p.x, y: p.y, kind: e.kind });
  e.hp -= damage;
}

// Blast of a shell or rocket: cells lose health linearly to zero at the radius; the enemy hit
// directly takes most of the damage, others near the blast a share that fades with distance.
function explode(state, p, victim) {
  const weapon = p.kind === 'cannon' ? CANNON : LAUNCHER, R = weapon.blast * UNIT, { x, y } = p, grid = state.grid, E = WEAPON_EFFECT;
  p.active = false;
  state.events.push({ type: 'BLAST', x, y, vx: p.vx, vy: p.vy, kind: p.kind });
  const hits = [];
  for (let c = colAtX(x - R - CELL); c <= colAtX(x + R + CELL); c++) {
    for (let r = rowAtY(grid, y + R + CELL); r <= rowAtY(grid, y - R - CELL); r++) {
      if (!isSolid(grid, c, r)) continue;
      const d = Math.max(0, Math.hypot(cellLeftX(c) + CELL / 2 - x, cellTopY(grid, r) + CELL / 2 - y) - CELL * 0.45);
      if (d < R) hits.push([c, r, weapon.damage * (1 - d / R) * E.cells]);
    }
  }
  const push = weapon.force * 0.02 / UNIT; // shards fly away from the blast
  for (const [c, r, damage] of hits) {
    damageCell(state, c, r, damage, (cellLeftX(c) + CELL / 2 - x) * push, (cellTopY(grid, r) + CELL / 2 - y) * push);
  }
  if (victim) strike(state, p, victim, weapon.damage * E.direct * E.enemies);
  for (const e of state.enemies) {
    if (e === victim || e.hp <= 0) continue;
    const d = Math.hypot(e.x - x, e.y - e.h / 2 - y), reach = R * E.splashRadius;
    if (d < reach) e.hp -= weapon.damage * E.splash * E.enemies * (1 - d / reach);
  }
}

// Flies one step in short substeps, so nothing tunnels through a cell or an enemy.
function fly(state, p, dt) {
  const grid = state.grid, heavy = p.kind === 'cannon' || p.kind === 'rocket';
  const n = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) * dt / (15 * UNIT)));
  for (let i = 0; i < n; i++) {
    p.x += p.vx * dt / n; p.y += p.vy * dt / n;
    const e = enemyAt(state, p.x, p.y, heavy ? WEAPON_EFFECT.hitRadius * UNIT : 0);
    if (e) {
      if (heavy) explode(state, p, e);
      else { strike(state, p, e, p.damage); p.active = false; }
      return;
    }
    const col = colAtX(p.x), row = rowAtY(grid, p.y);
    if (!isSolid(grid, col, row) && !(heavy && p.y > grid.groundY)) continue;
    if (heavy) explode(state, p, null);
    else {
      damageCell(state, col, row, p.damage * p.buildingDamageMult);
      state.events.push({ type: 'HIT_CELL', x: p.x, y: p.y });
      p.active = false;
    }
    return;
  }
}

export function updateProjectiles(state, dt) {
  for (const p of state.projectiles) {
    if (!p.active) continue;
    p.t += dt;
    if (p.t > p.life) {
      if (p.kind === 'rocket') explode(state, p, null);
      p.active = false;
      continue;
    }
    if (p.kind === 'rocket') guide(p, dt);
    else if (p.kind === 'cannon') p.vy += CANNON.drop * UNIT * dt;
    fly(state, p, dt);
    if (p.x < -210 || p.x > state.grid.worldWidth + 210 || p.y < state.grid.groundY - 2240) p.active = false;
  }
}
