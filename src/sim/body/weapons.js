// sim/body/weapons.js - firing the arm cannon and the shoulder launcher, and what it does to the body.
import { LAUNCHER } from '../../data/kits.js';
import { PROJECTILES } from '../../data/projectiles.js';
import { emit } from './events.js';
import { PI } from './math.js';
import { airborne, muzzle, operational } from './status.js';

// The arms must be on target: not mid-turn and the aim blended in. armReady: the left one has also recovered from its last use.
export const armUp = body => operational(body) && Math.abs(body.turn) >= .75 && body.drive.aimWeight >= .8;
export const armReady = body => body.drive.cannonCd <= 0 && armUp(body);

// round: key of PROJECTILES. interval [s] to the next shot, spread [rad], kick: of the arm.
export function fireCannon(body, round = 'shell', { interval = PROJECTILES[round].reload, spread = 0, kick = 9 } = {}) {
  const d = body.drive;
  if (!armReady(body)) return false;
  const tip = muzzle(body), { momentum } = PROJECTILES[round];
  d.cannonCd = d.cannonReload = interval;
  recoil(body, -tip.dx, -tip.dy, momentum, 1);
  d.kickV += kick;
  emit(body, 'shot', { weapon: 'cannon', kind: round, x: tip.x, y: tip.y, angle: Math.atan2(tip.dy, tip.dx) + (spread ? (Math.random() - .5) * 2 * spread : 0), index: 0 });
  return true;
}

// Opens the hatch; stepSalvo() then launches the rockets one by one.
export function fireRockets(body) {
  const d = body.drive;
  if (d.rocketCd > 0 || d.salvo > 0 || !operational(body)) return false;
  d.salvo = LAUNCHER.salvo; d.salvoT = LAUNCHER.openTime; d.rocketCd = LAUNCHER.reload;
  return true;
}

export function stepSalvo(body, h) {
  const d = body.drive;
  if (d.salvo <= 0 || !operational(body)) { if (!operational(body)) d.salvo = 0; return; }
  d.salvoT -= h;
  if (d.salvoT > 0) return;
  d.salvoT = LAUNCHER.interval;
  const index = LAUNCHER.salvo - d.salvo, s = Math.sign(body.turn) || body.facing, chest = body.pose.chest;
  const angle = -PI / 2 + s * (.42 + index * .07);
  d.salvo--;
  recoil(body, -Math.cos(angle), -Math.sin(angle), PROJECTILES.rocket.momentum, .8);
  emit(body, 'shot', { weapon: 'launcher', kind: 'rocket', x: chest.x - s * .05 * body.H, y: chest.y - (.13 + .012 * index) * body.H, angle, index });
}

// Velocity change = momentum / mass. On the ground it shoves the feet (friction and a rescue
// step answer it); in the air it goes straight into the flight.
export function recoil(body, dx, dy, momentum, share) {
  const dv = momentum / body.kit.mass, local = dx * body.facing * dv / body.H, hit = body.hitS;
  if (airborne(body)) { body.moveV += dx * dv; body.vy -= dy * dv * .8; }
  else { body.pushV += dx * dv * 1.25; body.compV += Math.abs(dy) * dv * .5 + dv * .35; }
  hit.spine2.v += local * 5.2 * share; hit.spine1.v += local * 2.2 * share;
  hit.head.v -= local * 3 * share; hit.arm1.v += local * 3 * share;
}
