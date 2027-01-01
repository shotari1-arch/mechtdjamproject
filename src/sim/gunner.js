// sim/gunner.js - an elite with guns (ENEMIES[id].shots): keeps its distance, takes aim where everyone can see it, fires.
// Without its guns it fights like any other elite (sim/elites.js).
import { ENEMIES } from '../data/enemies.js';
import { colAtX, isSolid, moveAndCollide, rowAtY, CELL } from './buildings.js';
import { canUseSkill, useSkill } from './cores.js';
import { choosePrey, placeOf } from './mechHurt.js';
import { spawnProjectile } from './projectiles.js';

const gunsOf = e => (ENEMIES[e.id].shots || []).filter(q => e.parts.some(p => p.id === q.part && !p.broken));
export const canShoot = e => gunsOf(e).length > 0;

const pivotOf = (e, gun) => ({ x: e.x + gun.pivot[0] * e.facing, y: e.y + e.sunk + gun.pivot[1] });
// The muzzle of the gun it aims with, in street pixels.
export function muzzle(e) {
  const p = pivotOf(e, e.gun);
  return { x: p.x + Math.cos(e.aim) * e.gun.length, y: p.y + Math.sin(e.aim) * e.gun.length };
}

// How far it is from (x, y) along `angle` to the first wall or the street, at most `far`.
function clearLine(state, x, y, angle, far) {
  const grid = state.grid, c = Math.cos(angle), s = Math.sin(angle);
  for (let d = 0; d < far; d += CELL / 4) {
    if (y + s * d > grid.groundY || isSolid(grid, colAtX(x + c * d), rowAtY(grid, y + s * d))) return d;
  }
  return far;
}

const change = (e, name) => { e.state = name; e.stateT = 0; };

// Points the gun at the part of the mech it has chosen. Returns the distance.
function takeAim(state, e) {
  const p = pivotOf(e, e.gun), goal = placeOf(state, e.aimAt), dx = goal.x - p.x, dy = goal.y - p.y;
  e.aim = Math.atan2(dy, dx);
  return Math.hypot(dx, dy);
}

function hunt(state, e, d, legs, dt) {
  const guns = gunsOf(e), { mech } = state, gap = Math.abs(mech.x - e.x);
  if (!guns.includes(e.gun)) e.gun = guns[0];
  e.aimAt ??= 'chest';
  const distance = takeAim(state, e), from = pivotOf(e, e.gun), clear = clearLine(state, from.x, from.y, e.aim, distance) >= distance;
  e.blocked = clear ? 0 : (e.blocked || 0) + dt;
  const come = distance > d.range || !clear, back = !come && gap < d.hold * 0.8;
  e.vx = (come ? e.facing : back ? -e.facing : 0) * d.speed * legs;
  if (e.cooldown > 0) e.cooldown -= dt;
  const res = moveAndCollide(state, e, dt);
  if (legs && come && res.hitWall && res.grounded) e.vy = -d.jumpVel;
  if (!res.grounded || e.cooldown > 0 || distance > d.range || !(clear || e.blocked > d.patience)) return;
  e.aimAt = choosePrey(state, e);
  e.special = canUseSkill(e);
  e.vx = 0; change(e, 'telegraph');
  state.events.push({ type: 'TELEGRAPH', x: e.x, y: e.y - e.h, dur: d.telegraphTime });
}

// legs: share of its speed that is left.
export function updateGunner(state, e, legs, dt) {
  const d = ENEMIES[e.id];
  if (e.state === 'hunt') { hunt(state, e, d, legs, dt); return; }
  e.vx = 0; moveAndCollide(state, e, dt);
  if (e.state === 'telegraph' && !gunsOf(e).includes(e.gun)) change(e, 'recover'); // it lost the gun it was aiming
  else if (e.state === 'telegraph') {
    if (e.stateT < d.telegraphTime - d.lockTime) takeAim(state, e);
    else e.facing = Math.cos(e.aim) < 0 ? -1 : 1;
    const m = muzzle(e);
    e.sight = clearLine(state, m.x, m.y, e.aim, d.range * 1.5); // the line of its aim, for the picture
    if (e.stateT < d.telegraphTime) return;
    if (e.special && useSkill(state, e)) { change(e, 'attack'); return; } // the whole chamber instead of one shot
    spawnProjectile(state, e.gun.kind, m.x, m.y, e.aim, {}, { hostile: true, from: e });
    state.events.push({ type: 'SHOT', x: m.x, y: m.y, kind: e.gun.kind, angle: e.aim });
    change(e, 'attack');
  } else if (e.state === 'attack') {
    e.facing = Math.cos(e.aim) < 0 ? -1 : 1;
    if (e.stateT >= d.attackTime) change(e, 'recover');
  } else if (e.stateT >= d.recoverTime) {
    const guns = gunsOf(e);
    e.gun = guns[(guns.indexOf(e.gun) + 1) % guns.length];
    e.cooldown = d.cooldownTime / e.gain.reload; change(e, 'hunt');
  }
}
