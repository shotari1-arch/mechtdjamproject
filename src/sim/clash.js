// sim/clash.js - the clash (DESIGN.md section 9): an elite enters TELEGRAPH (0.45 s); a dash or a canClash
// weapon hit inside the window triggers hit-stop and a CLASH event (the camera zooms on it), the elite loses
// one random machine part and is launched; hitting a building destroys a 2x2 cell area (sim/enemies.js).
import { ENEMIES } from '../data/enemies.js';
import { CLASH } from '../data/tuning.js';

export function eliteInClashWindow(e) {
  if (e.kind !== 'elite') return false;
  return e.state === 'telegraph' || (e.state === 'attack' && e.stateT < CLASH.attackWindow);
}

// dirX: launch direction (away from the mech).
export function triggerClash(state, elite, dirX, knockback) {
  state.hitStop = CLASH.hitStop;
  const intact = elite.parts.filter(p => !p.broken);
  if (intact.length > 0) {
    const lost = intact[(Math.random() * intact.length) | 0];
    lost.broken = true;
    elite.hp -= ENEMIES.mauler.clashPartDamage;
    state.events.push({ type: 'PART_LOST', x: elite.x, y: elite.y - elite.h / 2, part: lost.id });
  }
  elite.state = 'launched';
  elite.stateT = 0;
  elite.launchedTimer = CLASH.launchTime;
  elite.vx = dirX * (knockback || CLASH.defaultKnockback);
  elite.vy = CLASH.launchVy;
  state.events.push({ type: 'CLASH', x: elite.x, y: elite.y - elite.h / 2 });
}

// Dashing through a telegraphing elite also triggers the clash.
export function updateDashClash(state) {
  const mech = state.mech;
  if (!mech || state.defeat || !mech.dashing) return;
  for (const e of state.enemies) {
    if (e.hp <= 0 || !eliteInClashWindow(e)) continue;
    const dx = e.x - mech.x, dy = (e.y - e.h / 2) - (mech.y - mech.h / 2);
    if (dx * dx + dy * dy <= CLASH.dashRange * CLASH.dashRange) {
      triggerClash(state, e, Math.sign(dx) || mech.facing, CLASH.dashKnockback);
    }
  }
}
