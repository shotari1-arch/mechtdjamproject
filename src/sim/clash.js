// sim/clash.js - the clash (DESIGN.md section 9): an elite enters TELEGRAPH (0.45 s); a dash or a canClash
// weapon launched close by (or hitting) inside the window triggers hit-stop and a CLASH event (the camera zooms
// on it), the elite loses one random part, never the chest, and is launched; hitting a building destroys a 2x2 cell area
// (sim/elites.js). An elite that has only its chest left does not survive the flight.
import { ENEMIES } from '../data/enemies.js';
import { hurtEnemy, losePart } from './hurt.js';
import { CLASH } from '../data/tuning.js';
import { CORES } from '../data/cores.js';
import { vitalOf } from './parts.js';

export function eliteInClashWindow(e) {
  if (e.kind !== 'elite') return false;
  return e.state === 'telegraph' || (e.state === 'attack' && e.stateT < CLASH.attackWindow);
}

// dirX: launch direction (away from the mech).
export function triggerClash(state, elite, dirX, knockback) {
  const { gear } = state.mech, edge = gear.ready ? CORES[gear.core].passive.clash || 0 : 0; // a riposte
  gear.ready = false;
  state.hitStop = CLASH.hitStop;
  const loose = elite.parts.filter(p => !p.broken && !p.vital), blow = { by: 'crush', dx: dirX };
  if (loose.length > 0) {
    losePart(state, elite, loose[(Math.random() * loose.length) | 0], blow);
    hurtEnemy(state, elite, ENEMIES[elite.id].clashPartDamage + edge, { ...blow, part: vitalOf(elite) });
  } else elite.doomed = true;
  elite.state = 'launched';
  elite.stateT = 0;
  elite.launchedTimer = CLASH.launchTime;
  elite.vx = dirX * (knockback || CLASH.defaultKnockback);
  elite.vy = CLASH.launchVy;
  state.events.push({ type: 'CLASH', x: elite.x, y: elite.y - elite.h / 2 });
}

// Clashes every elite in its window within `range` of the mech, away from the mech.
function clashAround(state, range, knockback) {
  const mech = state.mech;
  for (const e of state.enemies) {
    if (e.hp <= 0 || !eliteInClashWindow(e)) continue;
    const dx = e.x - mech.x, dy = (e.y - e.h / 2) - (mech.y - mech.h / 2);
    if (dx * dx + dy * dy <= range * range) triggerClash(state, e, Math.sign(dx) || mech.facing, knockback);
  }
}

// Dashing through a telegraphing elite also triggers the clash.
export function updateDashClash(state) {
  if (state.mech && !state.defeat && state.mech.dashing) clashAround(state, CLASH.dashRange, CLASH.dashKnockback);
}

// So does launching a canClash weapon: its first blast meets the elite, the rockets follow.
export function launchClash(state, weapon) {
  if (weapon.canClash) clashAround(state, CLASH.launchRange, weapon.clashBonusKnockback);
}
