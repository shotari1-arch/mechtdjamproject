// sim/projectiles.js - the projectile pool: flight, guidance and impacts. What a projectile does is data
// (data/projectiles.js): flight and impact only read its entry. A hostile one flies at the mech and through the horde.
import { LAUNCHER, UNIT, WEAPON_EFFECT } from '../data/kits.js';
import { PROJECTILES } from '../data/projectiles.js';
import { damageCell, isSolid, colAtX, rowAtY, CELL, cellLeftX, cellTopY } from './buildings.js';
import { eliteInClashWindow, triggerClash } from './clash.js';
import { hitFoe, shove } from './actors.js';
import { addHazard } from './hazards.js';
import { boxOf, hitHulk, hulkAt } from './hulks.js';
import { hurtEnemy } from './hurt.js';
import { shootMech } from './mechHurt.js';
import { partAt, targetsOf, vitalOf } from './parts.js';

const POOL_SIZE = 160;

export function initProjectiles(state) {
  state.projectiles.length = 0;
  for (let i = 0; i < POOL_SIZE; i++) {
    state.projectiles.push({
      active: false, kind: 'shell', x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 0, index: 0, target: null,
      canClash: false, clashBonusKnockback: 0, hostile: false, from: null, power: 0, met: null,
    });
  }
}

// kind: key of PROJECTILES. weapon: what fired it, for its clash. target: { x, y, enemy? } for guided ones. from: the mech or
// the elite that fired it. power: instead of the one in the data.
export function spawnProjectile(state, kind, x, y, angle, weapon = {}, { index = 0, target = null, hostile = false, from = null, power = PROJECTILES[kind].power } = {}) {
  const p = state.projectiles.find(q => !q.active);
  if (!p) return null;
  const { launchSpeed, life = Infinity } = PROJECTILES[kind], speed = launchSpeed * UNIT;
  return Object.assign(p, {
    active: true, kind, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, t: 0, index, target, life, hostile, from, power, met: PROJECTILES[kind].through ? new Set() : null,
    canClash: !!weapon.canClash, clashBonusKnockback: weapon.clashBonusKnockback || 0,
  });
}

// What a rocket flies at: the living enemy nearest to the cursor, or the point under the cursor.
export function rocketTarget(state, x, y) {
  let enemy = null, best = PROJECTILES.rocket.guided.lockRange * UNIT;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - x, e.y - e.h / 2 - y);
    if (e.hp > 0 && d < best) { best = d; enemy = e; }
  }
  return { x, y, enemy };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Guided ones leave slowly, speed up, and after guideAfter turn toward their target - the harder, the closer it is,
// so that they do not circle a target next to the mech.
export function guide(p, type, dt) {
  const G = type.guided, t = p.target, speed = Math.hypot(p.vx, p.vy);
  let angle = Math.atan2(p.vy, p.vx);
  if (t && p.t > G.after) {
    if (t.enemy && t.enemy.hp > 0) { t.x = t.enemy.x; t.y = t.enemy.y - t.enemy.h / 2; }
    const fan = (p.index - (LAUNCHER.salvo - 1) / 2) * UNIT;
    const dx = t.x + fan * G.spread[0] - p.x, dy = t.y + fan * G.spread[1] - p.y, d = Math.atan2(dy, dx) - angle;
    const turn = clamp(G.closeTurn * speed / Math.hypot(dx, dy), G.turnRate, G.turnRateMax) * dt;
    angle += clamp(Math.atan2(Math.sin(d), Math.cos(d)), -turn, turn);
  } else if (!t) angle += G.sag * dt * Math.sign(p.vx);
  const v = speed + clamp(type.speed * UNIT - speed, -type.accel * UNIT * dt, type.accel * UNIT * dt);
  p.vx = Math.cos(angle) * v; p.vy = Math.sin(angle) * v;
}

export function enemyAt(state, x, y, r, met) {
  for (const e of state.enemies) {
    if (e.hp > 0 && !(met && met.has(e)) && Math.abs(x - e.x) < e.w / 2 + r && y < e.y + r && y > e.y - e.h - r) return e;
  }
  return null;
}

// A hit on an enemy, on the part it meets. Inside the clash window a canClash weapon launches it.
function strike(state, p, e, type, damage) {
  const n = Math.hypot(p.vx, p.vy) || 1, dx = p.vx / n, dy = p.vy / n;
  const part = partAt(e, p.x, p.y), wound = { by: type.by, dx, dy, x: p.x, y: p.y }, clash = p.canClash && eliteInClashWindow(e);
  if (clash) triggerClash(state, e, Math.sign(p.vx) || 1, p.clashBonusKnockback);
  hitFoe(state, p.from || state.mech, e, { ...wound, damage, part, burn: type.burn, quiet: clash });
  if (type.shove) shove(state, e, dx * type.shove, -type.shove * 0.2);
  if (type.pierce && e.kind === 'elite' && !part.vital) hurtEnemy(state, e, damage * type.pierce, { ...wound, part: vitalOf(e) });
}

// The same on what is left of one.
function scar(state, p, hulk, type) {
  const n = Math.hypot(p.vx, p.vy) || 1;
  hitHulk(state, hulk, p.power * WEAPON_EFFECT.direct * WEAPON_EFFECT.enemies, { by: type.by, dx: p.vx / n, dy: p.vy / n, x: p.x, y: p.y });
}

// The impact: cells lose health linearly to zero at the radius; the enemy hit
// directly takes most of the damage, others near the blast a share that fades with distance.
function explode(state, p, victim, hulk = null) {
  const type = PROJECTILES[p.kind], R = type.blast * UNIT, { x, y } = p, grid = state.grid, E = WEAPON_EFFECT;
  p.active = false;
  state.events.push({ type: 'BLAST', x, y, vx: p.vx, vy: p.vy, kind: p.kind });
  const hits = [];
  for (let c = colAtX(x - R - CELL); c <= colAtX(x + R + CELL); c++) {
    for (let r = rowAtY(grid, y + R + CELL); r <= rowAtY(grid, y - R - CELL); r++) {
      if (!isSolid(grid, c, r)) continue;
      const d = Math.max(0, Math.hypot(cellLeftX(c) + CELL / 2 - x, cellTopY(grid, r) + CELL / 2 - y) - CELL * 0.45);
      if (d < R) hits.push([c, r, p.power * (1 - d / R) * E.cells]);
    }
  }
  const push = type.force * 0.02 / UNIT; // shards fly away from the blast
  for (const [c, r, damage] of hits) {
    damageCell(state, c, r, damage, (cellLeftX(c) + CELL / 2 - x) * push, (cellTopY(grid, r) + CELL / 2 - y) * push);
  }
  if (p.hostile) return;
  if (type.leaves) addHazard(state, p.from || state.mech, x, y - 6, type.leaves);
  if (victim) strike(state, p, victim, type, p.power * E.direct * E.enemies);
  if (hulk) scar(state, p, hulk, type);
  for (const q of state.hulks) {
    const b = boxOf(q), dx = b.x - x, dy = b.y - b.h / 2 - y, d = Math.hypot(dx, dy), reach = R * E.splashRadius;
    if (q !== hulk && d < reach) hitHulk(state, q, p.power * E.splash * E.enemies * (1 - d / reach), { by: type.by, dx: dx / (d || 1), dy: dy / (d || 1), x: b.x, y: b.y - b.h / 2 });
  }
  for (const e of state.enemies) {
    if (e === victim || e.hp <= 0) continue;
    for (const t of targetsOf(e)) {
      const dx = t.x - x, dy = t.y - y, d = Math.hypot(dx, dy), reach = R * E.splashRadius;
      if (d < reach) hurtEnemy(state, e, p.power * E.splash * E.enemies * (1 - d / reach), { by: type.by, dx, dy, ...t });
    }
  }
}

// Flies one step in short substeps, so nothing tunnels through a cell or an enemy.
function fly(state, p, dt) {
  const grid = state.grid, type = PROJECTILES[p.kind], r = type.width || WEAPON_EFFECT.hitRadius;
  const n = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) * dt / (15 * UNIT)));
  for (let i = 0; i < n; i++) {
    const from = { x: p.x, y: p.y };
    p.x += p.vx * dt / n; p.y += p.vy * dt / n;
    if (p.hostile && shootMech(state, type, from, p, p.from)) { explode(state, p, null); return; }
    const e = !p.hostile && enemyAt(state, p.x, p.y, r * UNIT, p.met);
    if (e && p.met) { p.met.add(e); strike(state, p, e, type, p.power * WEAPON_EFFECT.direct * WEAPON_EFFECT.enemies); continue; } // it goes on through
    const hulk = !p.hostile && !e && hulkAt(state, p.x, p.y, r * UNIT, p.met);
    if (hulk && p.met) { p.met.add(hulk); scar(state, p, hulk, type); continue; }
    if (e || hulk || isSolid(grid, colAtX(p.x), rowAtY(grid, p.y)) || p.y > grid.groundY) { explode(state, p, e, hulk); return; }
  }
}

export function updateProjectiles(state, dt) {
  for (const p of state.projectiles) {
    if (!p.active) continue;
    const type = PROJECTILES[p.kind];
    p.t += dt;
    if (p.t > p.life) {
      explode(state, p, null);
      continue;
    }
    if (type.guided) guide(p, type, dt);
    else p.vy += type.drop * UNIT * dt;
    fly(state, p, dt);
    if (p.x < -210 || p.x > state.grid.worldWidth + 210 || p.y < state.grid.groundY - 2240) p.active = false;
  }
}
