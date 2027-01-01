// sim/drones.js - the drones of a Drone Carrier: they hover around the mech, pick their own targets and shoot. Elites that
// strike at them, the shots of a gunner and the claws of fodder bring them down.
import { CORES } from '../data/cores.js';
import { ENEMIES } from '../data/enemies.js';
import { partById } from '../data/parts.js';
import { PROJECTILES } from '../data/projectiles.js';
import { nearestFoe } from './actors.js';
import { spawnProjectile } from './projectiles.js';

const POD = partById('drone-pod').weapon;
export const droneLimit = mech => POD.limit + (CORES[mech.gear.core].passive.limit || 0);

// Returns whether there was room for one more.
export function releaseDrone(state, mech) {
  if (state.drones.length >= droneLimit(mech)) return false;
  const x = mech.x + mech.facing * 30, y = mech.y - mech.h * 0.6;
  state.drones.push({ x, y, vx: mech.facing * 120, vy: -160, hp: POD.drone.hp, cd: POD.drone.interval, target: null, facing: mech.facing, seed: Math.random() * 10 });
  state.events.push({ type: 'DRONE_OUT', x, y });
  return true;
}

// The power of a dart: its own, and a share of every weapon the mech still has.
function powerOf(mech) {
  const { share = 0 } = CORES[mech.gear.core].passive;
  let sum = 0;
  for (const { weapon, broken } of Object.values(mech.slots)) if (weapon && !broken) sum += weapon.damage || (weapon.rounds ? PROJECTILES[weapon.rounds[0]].power : 0);
  return POD.drone.power + share * sum;
}

// Over its target in a fight, else around the head of the mech.
function steer(state, d, i, dt) {
  const { mech } = state, sway = Math.sin(state.time * 2.2 + d.seed), t = d.target;
  const goal = t ? { x: t.x + Math.sin(state.time * 0.9 + d.seed * 2) * 90, y: t.y - t.h - 55 - (i % 2) * 22 + sway * 8 }
    : { x: mech.x - mech.facing * (i - 1) * 42, y: mech.y - mech.h - 34 - (i % 2) * 20 + sway * 6 };
  const dx = goal.x - d.x, dy = goal.y - d.y, far = Math.hypot(dx, dy) || 1, v = Math.min(POD.drone.speed, far * 3), k = 1 - Math.exp(-5 * dt);
  d.vx += (dx / far * v - d.vx) * k; d.vy += (dy / far * v - d.vy) * k;
  d.x += d.vx * dt; d.y += d.vy * dt;
}

function takeHits(state, d) {
  for (const p of state.projectiles) {
    if (!p.active || !p.hostile || Math.hypot(p.x - d.x, p.y - d.y) > 16) continue;
    p.active = false; d.hp -= PROJECTILES[p.kind].harm;
    state.events.push({ type: 'BLAST', x: p.x, y: p.y, vx: p.vx, vy: p.vy, kind: p.kind });
  }
  for (const e of state.enemies) {
    if (e.kind === 'elite' && e.state === 'attack' && !e.gun && Math.abs(d.x - e.x - e.facing * 40) < ENEMIES[e.id].meleeRange * 0.5 && d.y > e.y - e.h - 30) d.hp = 0;
    else if (e.kind === 'fodder' && Math.abs(d.x - e.x) < e.w / 2 + 6 && d.y > e.y - e.h - 4) d.hp = 0;
  }
}

export function updateDrones(state, dt) {
  const { mech, drones, focus } = state;
  if (!mech || !drones.length) return;
  if ((focus.t -= dt) <= 0 || !focus.enemy || focus.enemy.hp <= 0) { focus.enemy = null; focus.t = 0; }
  drones.forEach((d, i) => {
    const near = focus.enemy || nearestFoe(state, mech, d.x, d.y), sees = near && !state.defeat && (focus.enemy || Math.abs(near.x - mech.x) < POD.drone.range * 1.6);
    d.target = sees ? near : null;
    steer(state, d, i, dt); takeHits(state, d);
    d.cd -= dt * (focus.enemy ? focus.fireRate : 1);
    if (!d.target) return;
    const dx = d.target.x - d.x, dy = d.target.y - d.target.h * 0.55 - d.y;
    d.facing = Math.sign(dx) || d.facing;
    if (d.cd > 0 || Math.hypot(dx, dy) > POD.drone.range) return;
    d.cd = POD.drone.interval;
    const angle = Math.atan2(dy, dx), x = d.x + Math.cos(angle) * 12, y = d.y + Math.sin(angle) * 12;
    spawnProjectile(state, POD.drone.round, x, y, angle, {}, { from: mech, power: powerOf(mech) });
    state.events.push({ type: 'SHOT', x, y, kind: POD.drone.round, angle });
  });
  for (const d of drones) if (d.hp <= 0) state.events.push({ type: 'DRONE_LOST', x: d.x, y: d.y });
  state.drones = drones.filter(d => d.hp > 0);
}
