// sim/cores.js - runs the Cores (data/cores.js) of the mech and of the elites: the active skill of the head, the automatic
// skill of the chest and the rules of the passive. Rules answer the events of the simulation, never a clock.
import { CORES } from '../data/cores.js';
import { canWalk, foesOf, has, hitFoe, moving } from './actors.js';
import { releaseDrone } from './drones.js';
import { spend } from './body/drive.js';
import { CELL, cellLeftX, colAtX, isSolid, rowAtY } from './buildings.js';
import { addHazard } from './hazards.js';
import { EFFECTS, fireVolley } from './skills.js';

export const TRIGGERS = ['breach', 'lost', 'hit', 'kill', 'dash', 'landing', 'drone', 'series'];

// What one actor keeps for its Core. series: one counter per rule; boosts, trails, spares: what is running.
export const createGear = (core, cooldown = 0) => ({ core, cooldown, ready: false, series: new Map(), boosts: [], trails: [], spares: [], volley: null, rush: null, slam: null });

export const canUseSkill = who => { const { active } = CORES[who.gear.core]; return who.gear.cooldown <= 0 && has(who, 'head') && (active.needs !== 'legs' || canWalk(who)); };
// The active skill. Returns whether it started.
export function useSkill(state, who) {
  const { active } = CORES[who.gear.core];
  if (!canUseSkill(who) || EFFECTS[active.kind](state, who, active) === false) return false;
  who.gear.cooldown = active.cooldown;
  state.events.push({ type: 'SKILL', x: who.x, y: who.y - who.h / 2, kind: active.kind, who });
  return true;
}

// What an event means for an actor: [{ who, event, part, amount, foe, dx, blade, burning }].
function factsOf(state, e) {
  const { mech } = state, who = e.enemy || mech;
  switch (e.type) {
    case 'MECH_HIT': return [{ who: mech, event: 'hit', part: e.slot, amount: e.amount, dx: e.dx }, ...(e.from ? [{ who: e.from, event: 'strike', part: e.slot, foe: mech, blade: e.by === 'crush' }] : [])];
    case 'PART_HIT': return [{ who, event: 'hit', part: e.part, amount: e.amount, dx: e.dx }];
    case 'SHIELD_BROKEN': return [{ who, event: 'breach', part: e.slot || e.part, dx: e.dx }];
    case 'PART_BROKEN': return [{ who: mech, event: 'lost', part: e.slot, dx: e.dx }];
    case 'PART_LOST': return [{ who, event: 'lost', part: e.part, dx: e.dx }];
    case 'HIT_ENEMY': return e.from ? [{ who: e.from, event: 'strike', part: e.part, foe: e.enemy, blade: !!e.blade }] : [];
    case 'DEATH': return e.tower ? [] : [{ who: mech, event: 'kill', foe: e.enemy, burning: !!e.enemy.burn }];
    case 'LAND': return [{ who: mech, event: 'landing', amount: e.speed }];
    case 'DASH': return [{ who: mech, event: 'dash' }];
    case 'DRONE_LOST': return [{ who: mech, event: 'drone' }];
    default: return [];
  }
}

// Hits in a row: a break that is too long, or another part, starts over.
function counts(state, gear, rule, fact) {
  const { hits, within, samePart, blade } = rule.on, old = gear.series.get(rule);
  if (blade && !fact.blade) return false;
  const goes = old && state.time - old.time <= within && (!samePart || (old.foe === fact.foe && old.part === fact.part)), n = goes ? old.n + 1 : 1;
  gear.series.set(rule, { n: n >= hits ? 0 : n, time: state.time, foe: fact.foe, part: fact.part });
  return n >= hits;
}
function answers(state, gear, rule, fact) {
  const { event, parts, least = 0, burning } = rule.on;
  if (event === 'series') return fact.event === 'strike' && counts(state, gear, rule, fact);
  return event === fact.event && (!parts || parts.includes(fact.part)) && (fact.amount ?? least) >= least && (!burning || fact.burning);
}

function respond(state, fact) {
  const { who } = fact;
  if (!who || !who.gear || (who.slots && state.defeat)) return;
  const core = CORES[who.gear.core];
  for (const rule of core.passive.rules) if (answers(state, who.gear, rule, fact)) EFFECTS[rule.kind](state, who, rule, fact);
  if (fact.event === 'landing' && who.gear.slam) { EFFECTS.wave(state, who, who.gear.slam); who.gear.slam = null; }
  if (!has(who, 'chest') || !answers(state, who.gear, core.auto, fact) || (core.auto.needs === 'legs' && !canWalk(who))) return;
  EFFECTS[core.auto.kind](state, who, core.auto, fact);
  state.events.push({ type: 'AUTO', x: who.x, y: who.y - who.h / 2, kind: core.auto.kind, who });
}

// The multipliers of this moment: the passive, movement and every boost that is running.
function gainOf(who) {
  const gain = { speed: 1, regen: 1, fireRate: 1, reload: 1, dashCost: 1 }, { passive } = CORES[who.gear.core];
  for (const g of [passive.gain, moving(who) && passive.moving, ...who.gear.boosts.map(b => b.gain)]) if (g) for (const k in g) gain[k] *= g[k];
  return gain;
}

function runRush(state, who, dt) {
  const { rush } = who.gear, { skill, dir, hits } = rush;
  for (const foe of foesOf(state, who)) {
    const ahead = (foe.x - who.x) * dir;
    if (hits.has(foe) || ahead < -who.w / 2 || ahead > skill.reach + foe.w / 2 || Math.abs(foe.y - foe.h / 2 - who.y + who.h / 2) > (foe.h + who.h) / 2) continue;
    hits.add(foe);
    hitFoe(state, who, foe, { damage: skill.damage, by: skill.by, dx: dir, x: foe.x - dir * foe.w / 2, blade: true, clash: { canClash: true, clashBonusKnockback: skill.knockback } });
  }
  if ((rush.t -= dt) <= 0) who.gear.rush = null;
}

function run(state, who, dt) {
  const { gear } = who;
  gear.cooldown = Math.max(0, gear.cooldown - dt);
  for (const b of gear.boosts) b.t -= dt;
  gear.boosts = gear.boosts.filter(b => b.t > 0);
  if (gear.rush) runRush(state, who, dt);
  const v = gear.volley;
  if (v && (v.t -= dt) <= 0) { fireVolley(state, who, v.skill, v.left); v.t += v.skill.interval; if (--v.left <= 0) gear.volley = null; }
  for (const t of gear.trails) {
    t.t -= dt;
    if (t.x !== null && Math.hypot(who.x - t.x, who.y - t.y) < t.skill.gap) continue;
    t.x = who.x; t.y = who.y;
    addHazard(state, who, who.x - who.facing * who.w * 0.4, t.skill.hazard.look === 'fire' ? who.y - 4 : who.y - who.h * 0.35, t.skill.hazard);
  }
  gear.trails = gear.trails.filter(t => t.t > 0);
  for (const s of gear.spares) if ((s.t -= dt) <= 0 && who.body.drive.energy >= s.energy && releaseDrone(state, who)) spend(who.body, s.energy);
  gear.spares = gear.spares.filter(s => s.t > 0); // without the energy the spare is not sent
  const gain = gainOf(who);
  if (who.slots) who.body.gain = gain; else who.gain = gain;
}

// An enemy that was shoved slides until it stops or meets a wall.
function stepShove(state, e, dt) {
  const grid = state.grid, x = e.x + e.shove * dt, c = colAtX(x + Math.sign(e.shove) * e.w / 2);
  for (let r = rowAtY(grid, e.y - 1); r <= rowAtY(grid, e.y - e.h + 1); r++) if (isSolid(grid, c, r)) { e.x = e.shove > 0 ? cellLeftX(c) - e.w / 2 : cellLeftX(c) + CELL + e.w / 2; e.shove = 0; return; }
  e.x = Math.max(e.w / 2, Math.min(grid.worldWidth - e.w / 2, x));
  e.shove *= Math.exp(-5 * dt);
  if (Math.abs(e.shove) < 20) e.shove = 0;
}

export function updateCores(state, dt, slow = dt) {
  const { mech, events } = state, elites = state.enemies.filter(e => e.gear);
  if (mech && !state.defeat) { if (state.input.skillPressed) useSkill(state, mech); run(state, mech, dt); }
  for (const e of elites) run(state, e, slow);
  for (const e of state.enemies) if (e.shove) stepShove(state, e, slow);
  for (let i = events.lastIndexOf(state.heard) + 1; i < events.length; i++) for (const fact of factsOf(state, events[i])) respond(state, fact); // answers can cause more events
  state.heard = events.at(-1) || null;
}
