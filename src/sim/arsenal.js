// sim/arsenal.js - what the two arms of the mech hold and how each kind of weapon works. A weapon is data (data/parts.js);
// its archetype picks the function here. State of an arm, on its slot: weapon, round: loaded, left: shots before a reload,
// reload, cd: [s] until it is ready, spin: 0..1 of turning barrels, salvo: shots still to come.
import { FIRE_BUFFER, LAUNCHER, UNIT } from '../data/kits.js';
import { partById } from '../data/parts.js';
import { PROJECTILES } from '../data/projectiles.js';
import { hitFoe } from './actors.js';
import { noBlow } from './body/drive.js';
import { muzzle } from './body/status.js';
import { armReady, armUp, fireCannon, fireRockets, recoil } from './body/weapons.js';
import { colAtX, damageCell, isSolid, rowAtY } from './buildings.js';
import { launchClash } from './clash.js';
import { releaseDrone } from './drones.js';
import { hitHulk, hulkAt } from './hulks.js';
import { startSwing } from './melee.js';
import { toStreetX, toStreetY } from './mechWorld.js';
import { spawnProjectile } from './projectiles.js';

export const ARMS = { leftArm: 'fireL', rightArm: 'fireR' }; // slot: its input
const LAUNCHED = new Set(['rockets', 'volley', 'beam']); // these can answer a telegraph the moment they are fired

export function mountWeapon(mech, id, key = 'leftArm') {
  const { weapon } = partById(id), { rounds = [], magazine = Infinity } = weapon;
  mech[key] = id;
  Object.assign(mech.slots[key], { weapon, round: rounds[0], left: magazine, reload: 0, cd: 0, spin: 0, salvo: null });
  if (key === 'leftArm') { mech.swing = null; Object.assign(mech.body.drive.swing, noBlow); mech.body.drive.commit = null; } else mech.beam = null;
}

// 0..1: how close an arm is to its next use, for the gauges.
export function readiness(mech, key) {
  const { weapon, reload, cd, broken, salvo } = mech.slots[key], d = mech.body.drive;
  if (broken) return 0;
  if (reload > 0) return 1 - reload / weapon.reload;
  if (weapon.archetype === 'rockets') return 1 - d.rocketCd / LAUNCHER.reload;
  if (key === 'leftArm') return 1 - d.cannonCd / d.cannonReload;
  return salvo || mech.beam ? 0 : 1 - cd / (weapon.interval ? Math.max(weapon.interval, cd) : weapon.reload);
}

// Where a shot of the right arm starts, in street pixels. from: see data/parts.js.
export function origin(state, mech, from) {
  const { chest } = mech.body.pose, H = mech.body.H, side = mech.facing, tip = from === 'hand' ? muzzle(mech.body, 1) : { x: chest.x + side * (from === 'core' ? 0.04 : -0.08) * H, y: chest.y - (from === 'shoulder' ? 0.16 : from === 'back' ? 0.06 : 0) * H };
  return { x: toStreetX(tip.x), y: toStreetY(state, tip.y) };
}
export const aimFrom = (state, { x, y }) => Math.atan2(state.input.mouseWorldY - y, state.input.mouseWorldX - x);

// One shot of the right arm. angle: off the aim, lob: the speed of a shell on its arc instead of a straight shot.
function launch(state, mech, slot, { from, round }, angle, index, lob = null) {
  const at = origin(state, mech, from), a = lob ? Math.atan2(lob.vy, lob.vx) : aimFrom(state, at) + angle, p = spawnProjectile(state, round, at.x, at.y, a, slot.weapon, { index, from: mech });
  if (p && lob) Object.assign(p, lob);
  recoil(mech.body, -Math.cos(a), -Math.sin(a), PROJECTILES[round].momentum, 0.8);
  state.events.push({ type: 'SHOT', ...at, kind: round, angle: a, arm: from === 'hand' ? 1 : null, from, index });
}
// The speed that takes a shell to the cursor: higher and longer, the farther it goes. i: which one of the salvo.
function arc(state, mech, weapon, i) {
  const at = origin(state, mech, weapon.from), { fast, least, most, gap } = weapon.lob, dx = state.input.mouseWorldX + (i - (weapon.shots - 1) / 2) * gap - at.x, dy = Math.min(state.input.mouseWorldY, state.grid.groundY) - at.y;
  const t = Math.max(least, Math.min(most, Math.hypot(dx, dy) / fast)), g = PROJECTILES[weapon.rounds[0]].drop * UNIT;
  return { vx: dx / t, vy: dy / t - g * t / 2 };
}

// Fires what an arm holds, each archetype in its own way. Returns whether it did.
const TRIGGER = {
  gun(state, mech, slot, key) {
    const { weapon, round } = slot, right = key === 'rightArm', interval = (weapon.interval || PROJECTILES[round].reload) * (weapon.spin ? 2 - slot.spin : 1);
    if (slot.reload > 0 || (weapon.spin && slot.spin < weapon.catches)) return false;
    if (right) {
      if (slot.cd > 0 || !armUp(mech.body)) return false;
      slot.cd += interval; // what is left of the last step counts, so the rate is exact
      launch(state, mech, slot, { from: 'hand', round }, (Math.random() - 0.5) * 2 * (weapon.spread || 0), 0);
    } else if (!fireCannon(mech.body, round, { ...weapon, interval })) return false;
    if (--slot.left <= 0) { slot.reload = weapon.reload; state.events.push({ type: 'RELOAD', x: mech.x, y: mech.y - mech.h / 2 }); }
    return true;
  },
  rockets: (state, mech) => fireRockets(mech.body),
  melee: (state, mech, slot) => startSwing(state, mech, slot.weapon),
  drones(state, mech, { weapon }) {
    if (!armReady(mech.body) || !releaseDrone(state, mech)) return false;
    mech.body.drive.cannonCd = mech.body.drive.cannonReload = weapon.interval;
    return true;
  },
  volley(state, mech, slot) {
    if (slot.cd > 0 || slot.salvo || !armUp(mech.body)) return false;
    slot.salvo = { n: 0, t: 0 };
    return true;
  },
  beam(state, mech, slot) {
    if (slot.cd > 0 || mech.beam || !armUp(mech.body)) return false;
    const at = origin(state, mech, 'core');
    mech.beam = { t: 0, tick: 0, angle: aimFrom(state, at), x0: at.x, y0: at.y, x1: at.x, y1: at.y, met: false };
    state.events.push({ type: 'BEAM', ...at, time: slot.weapon.beam.time });
    return true;
  },
};

function stepSalvo(state, mech, slot, dt) {
  const { salvo, weapon } = slot, { shots, gap = 0, fan = 0, from, rounds, lob } = weapon;
  for (salvo.t -= dt; salvo.t <= 0 && salvo.n < shots; salvo.t += gap) {
    const i = salvo.n++;
    launch(state, mech, slot, { from, round: rounds[0] }, shots > 1 ? (i / (shots - 1) - 0.5) * fan : 0, i, lob && arc(state, mech, weapon, i));
    if (!gap) salvo.t = 0;
  }
  if (salvo.n >= shots) { slot.salvo = null; slot.cd = weapon.reload; }
}

// A beam follows the aim slowly, goes through every enemy and ends at the first wall, which it burns.
function stepBeam(state, mech, slot, dt) {
  const { beam } = mech, { time, tick, turn, range, width, damage, cells, by } = slot.weapon.beam, { grid } = state, at = origin(state, mech, 'core');
  if ((beam.t += dt) >= time) { mech.beam = null; slot.cd = slot.weapon.reload; return; }
  const d = aimFrom(state, at) - beam.angle; beam.angle += Math.max(-turn * dt, Math.min(turn * dt, Math.atan2(Math.sin(d), Math.cos(d))));
  const dx = Math.cos(beam.angle), dy = Math.sin(beam.angle), bites = (beam.tick -= dt) <= 0, met = new Set();
  let far = 0, x = at.x, y = at.y;
  beam.met = false;
  for (; far < range && !beam.met; far += 5) {
    x = at.x + dx * far; y = at.y + dy * far;
    if (bites) for (const e of state.enemies) if (e.hp > 0 && !met.has(e) && Math.abs(x - e.x) < e.w / 2 + width && y < e.y + width && y > e.y - e.h - width) { met.add(e); hitFoe(state, mech, e, { damage, by, dx, dy, x, y }); }
    const hulk = bites && hulkAt(state, x, y, width, met);
    if (hulk) { met.add(hulk); hitHulk(state, hulk, damage, { by, dx, dy, x, y }); }
    const c = colAtX(x), r = rowAtY(grid, y);
    if (isSolid(grid, c, r)) { beam.met = true; if (bites) damageCell(state, c, r, cells, dx * 90, dy * 90); } else if (y > grid.groundY) beam.met = true;
  }
  if (bites) { beam.tick += tick; recoil(mech.body, -dx, -dy, slot.weapon.beam.momentum, 0.5); }
  Object.assign(beam, { x0: at.x, y0: at.y, x1: x, y1: y });
}

// One step of both arms: barrels, reloads, what is still being fired, and the triggers.
export function stepArms(state, mech, input, dt) {
  const { gain } = mech.body;
  for (const key in ARMS) {
    const slot = mech.slots[key], { weapon } = slot, trigger = ARMS[key], held = input[trigger];
    slot.buffer = input[trigger + 'Pressed'] ? FIRE_BUFFER : slot.buffer - dt; // a short click is not lost
    if (slot.broken) { slot.salvo = null; slot.spin = 0; if (key === 'rightArm') mech.beam = null; continue; }
    const pulled = held || slot.buffer > 0;
    slot.cd = Math.max(pulled ? -dt : 0, slot.cd - dt * gain.fireRate);
    if (slot.reload > 0 && (slot.reload -= dt * gain.reload) <= 0) { slot.reload = 0; slot.left = weapon.magazine; }
    if (weapon.spin) slot.spin = Math.max(0, Math.min(1, slot.spin + (pulled && slot.reload <= 0 ? dt / weapon.spin : -dt / (weapon.spin * 2))));
    if (slot.salvo) stepSalvo(state, mech, slot, dt);
    if (key === 'rightArm' && mech.beam) stepBeam(state, mech, slot, dt);
    if (!pulled || !TRIGGER[weapon.archetype](state, mech, slot, key)) continue;
    if (slot.buffer > 0 && LAUNCHED.has(weapon.archetype)) launchClash(state, weapon); // a fresh press: holding the trigger is no answer
    slot.buffer = 0;
  }
}
