// sim/actors.js - the mech and the elites as the skills of their Cores see them: who fights whom, where they aim, how one
// hurts or moves the other. An actor is state.mech or an elite.
import { ENEMIES } from '../data/enemies.js';
import { UNIT } from '../data/kits.js';
import { eliteInClashWindow, triggerClash } from './clash.js';
import { legShare } from './body/drive.js';
import { jumpAway } from './body/flight.js';
import { applyHit } from './body/hits.js';
import { muzzle as armMuzzle } from './body/status.js';
import { hurtEnemy, ignite } from './hurt.js';
import { choosePrey, damageMechSlot, placeOf } from './mechHurt.js';
import { toStreetX, toStreetY } from './mechWorld.js';
import { intact, partAt } from './parts.js';

export const heart = who => ({ x: who.x, y: who.y - who.h / 2 });
export const has = (who, part) => (who.slots ? !who.slots[part].broken : intact(who, part));
export const canWalk = who => (who.slots ? legShare(who.body) > 0 : has(who, 'leftLeg') || has(who, 'rightLeg'));
export const foesOf = (state, who) => (who.slots ? state.enemies.filter(e => e.hp > 0) : state.defeat ? [] : [state.mech]);
export const moving = who => (who.slots ? Math.abs(who.body.moveV) > 20 : who.vx !== 0);

export function nearestFoe(state, who, x = who.x, y = who.y - who.h / 2) {
  const far = e => Math.hypot(e.x - x, e.y - e.h / 2 - y);
  return foesOf(state, who).reduce((a, b) => (!a || far(b) < far(a) ? b : a), null);
}
// What it aims at, and where its shots leave it: the left arm, or the head once that is gone.
export const goalOf = (state, who) => (who.slots ? { x: state.input.mouseWorldX, y: state.input.mouseWorldY } : heart(state.mech));
export function muzzleOf(state, who, arm = 0) {
  if (!who.slots) return { x: who.x + who.facing * who.w / 2, y: who.y - who.h * 0.7 };
  if (!has(who, arm ? 'rightArm' : 'leftArm')) return placeOf(state, has(who, 'head') ? 'head' : 'chest');
  const tip = armMuzzle(who.body, arm);
  return { x: toStreetX(tip.x), y: toStreetY(state, tip.y) };
}

// One hit of `who` on `foe` at (x, y). blow: { damage, by, dx, dy, x, y, part?, burn?, blade?, strike?, heavy?, clash?: the weapon that can
// answer a telegraph, quiet: no hit of its own to count, a fire for example }.
export function hitFoe(state, who, foe, blow) {
  const { damage, by, dx = 0, dy = 0, x = foe.x, y = foe.y - foe.h / 2, burn = null, blade = false, clash = null, quiet = false, heavy = false, strike = false } = blow;
  if (foe === state.mech) { damageMechSlot(state, choosePrey(state, who), damage * ENEMIES[who.id].skillShare, null, { by, dx, dy, from: who }); return; }
  if (clash && clash.canClash && eliteInClashWindow(foe)) triggerClash(state, foe, Math.sign(dx) || who.facing, clash.clashBonusKnockback);
  const part = blow.part || partAt(foe, x, y);
  if (!quiet) state.events.push({ type: 'HIT_ENEMY', x, y, kind: foe.kind, enemy: foe, part: part.id, by, dx, dy, blade, strike, heavy, from: who });
  if (damage > 0) hurtEnemy(state, foe, damage, { by, dx, dy, x, y, part });
  if (burn) ignite(foe, burn, by, part);
}

// A shove at this speed [px/s]. Enemies slide to a stop on their own: see stepShove().
export function shove(state, foe, vx, vy = 0) {
  if (foe === state.mech) { applyHit(foe.body, { x: vx / UNIT, y: vy / UNIT }); return; }
  foe.shove = vx;
  if (vy) foe.vy = Math.min(foe.vy, vy);
}
// Throws the actor itself. up [px/s].
export function throwSelf(who, vx, up) {
  if (who.slots) jumpAway(who.body, vx / UNIT, up / UNIT); else { who.vx = vx; who.vy = -up; }
}
