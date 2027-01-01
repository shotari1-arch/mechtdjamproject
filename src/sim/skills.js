// sim/skills.js - what the skills of the Cores do: one function per `kind` of data/cores.js, the same for the mech and for an
// elite. Each gets the skill as its data has it, and the fact that set it off (see sim/cores.js), or none for an active one.
// Returns false when it cannot start.
import { UNIT } from '../data/kits.js';
import { foesOf, goalOf, has, heart, hitFoe, muzzleOf, nearestFoe, shove, throwSelf } from './actors.js';
import { charge as dashAlong } from './body/flight.js';
import { refill } from './body/drive.js';
import { muzzle } from './gunner.js';
import { ignite } from './hurt.js';
import { PROJECTILES } from '../data/projectiles.js';
import { rocketTarget, spawnProjectile } from './projectiles.js';

const headed = (state, who) => (who.slots ? state.input.right - state.input.left : 0) || who.facing;

export const EFFECTS = {
  boost(state, who, { time, gain }) { // the same one again only starts over
    who.gear.boosts = who.gear.boosts.filter(b => b.gain !== gain);
    who.gear.boosts.push({ t: time, gain });
  },
  riposte(state, who) { who.gear.ready = true; state.events.push({ type: 'RIPOSTE', ...heart(who), who }); },
  charge(state, who, { energy, refresh }) {
    if (!who.slots) return;
    refill(who.body, energy);
    if (refresh) who.body.drive.dashCd = 0;
  },
  wave(state, who, skill) {
    const c = heart(who), low = skill.look === 'ground', at = low ? { x: who.x, y: who.y } : c;
    state.events.push({ type: 'WAVE', ...at, look: skill.look, radius: skill.radius });
    for (const foe of foesOf(state, who)) {
      const dx = foe.x - at.x, dy = low ? foe.y - at.y : foe.y - foe.h / 2 - at.y, d = Math.hypot(dx, dy), dir = Math.sign(dx) || who.facing;
      if (d > skill.radius + foe.w / 2) continue;
      const fade = 1 - 0.5 * Math.min(1, d / skill.radius);
      if (skill.damage || skill.burn) hitFoe(state, who, foe, { damage: skill.damage * fade, by: skill.by, burn: skill.burn, dx: dir, dy: -0.3, x: foe.x - dir * foe.w / 2 });
      if (skill.speed) shove(state, foe, dir * skill.speed * fade, -skill.speed * 0.3);
    }
  },
  lunge(state, who, skill) {
    const goal = goalOf(state, who), dir = Math.sign(goal.x - who.x) || who.facing;
    who.gear.rush = { skill, dir, t: skill.time, hits: new Set() };
    if (who.slots) dashAlong(who.body, dir, skill.speed / UNIT, skill.time); else who.vx = dir * skill.speed;
  },
  leap(state, who, { speed, rise }) { throwSelf(who, headed(state, who) * speed, rise); },
  hop(state, who, { speed, rise }, fact) { throwSelf(who, (Math.sign(fact.dx) || -who.facing) * speed, rise); },
  slam(state, who, skill) {
    const dir = headed(state, who), up = who.slots && who.grounded ? skill.rise : skill.rise * 0.25;
    throwSelf(who, dir * skill.speed, up);
    if (who.slots) dashAlong(who.body, dir, skill.speed / UNIT, skill.time);
    who.gear.slam = skill.wave;
  },
  volley(state, who, data) { const skill = who.slots ? data : { ...data, ...data.elite }; who.gear.volley = { skill, left: skill.shots, t: 0 }; },
  trail(state, who, skill) { who.gear.trails.push({ skill, t: skill.time, x: null, y: 0 }); },
  spread(state, who, { radius, chance, burn, by }, { foe }) {
    for (const e of foesOf(state, who)) {
      if (e === foe || e.burn || Math.hypot(e.x - foe.x, e.y - foe.y) > radius || Math.random() > chance) continue;
      ignite(e, burn, by); state.events.push({ type: 'IGNITE', x: e.x, y: e.y - e.h / 2 });
    }
  },
  focus(state, who, { time, fireRate }) {
    const { x, y } = goalOf(state, who), enemy = rocketTarget(state, x, y).enemy || nearestFoe(state, who, x, y);
    if (!enemy || !state.drones.length) return false;
    state.focus = { enemy, t: time, fireRate };
    return true;
  },
  drone(state, who, { delay, energy }) { who.gear.spares.push({ t: delay, energy }); },
};

// One shot of a volley: an elite uses the gun it is aiming, the mech its left arm, or both in turn. n: which shot it is.
export function fireVolley(state, who, { round, spread, nearest, both }, n = 0) {
  const own = !who.slots, aimed = own && !nearest && who.gun, arm = both && !own ? n & 1 : 0, from = aimed ? muzzle(who) : muzzleOf(state, who, arm);
  const goal = nearest ? nearestFoe(state, who) : null, to = goal ? heart(goal) : goalOf(state, who), kind = aimed ? who.gun.kind : own && !has(who, 'leftArm') ? 'bolt' : own ? 'slug' : round;
  const angle = (aimed ? who.aim : Math.atan2(to.y - from.y, to.x - from.x)) + (Math.random() - 0.5) * 2 * spread;
  if (nearest && !goal) return;
  spawnProjectile(state, kind, from.x, from.y, angle, {}, { hostile: own, from: who });
  state.events.push({ type: 'SHOT', ...from, kind, angle, arm: own ? null : arm });
  if (who.slots && PROJECTILES[kind].momentum) who.body.drive.kickV += both ? 1.6 : 5;
}
