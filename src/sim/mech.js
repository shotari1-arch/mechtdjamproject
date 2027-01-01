// sim/mech.js - mech movement, energy, boost/hover, recoil, slot HP and loss of function.
// 5 slots: leftArm, rightArm, legs, torso, booster. Each slot has hp and broken (hp === 0).
// broken arm -> that slot's weapon cannot fire. broken legs -> 35% speed, no jump.
// broken booster -> no flight/hover and no dash. broken torso -> defeat.
// Pure logic: no Canvas, document or window. Imports only data/ and sim/.
import { partById } from '../data/parts.js';
import { SANDBOX } from '../data/waves.js';
import { moveAndCollide, damageCell, colAtX } from './buildings.js';

export const SLOT_KEYS = ['leftArm', 'rightArm', 'legs', 'torso', 'booster'];
const HEAVY_LAND_VY = 760;
const HEAVY_LAND_DAMAGE = 45;
const SKID_FACTOR = 1.35; // above this multiple of the walk speed the feet slide
const FALL_CAP = 1450;
const DASH_BUFFER = 0.14; // a dash pressed this long before it is possible still fires

// --- One mass number from the parts steers gait, dash, recoil and landing. ---
// Tuned anchors: gait 1.05 / 0.86 / 0.60 strides/s and dash cooldown 0.63-0.88 s
// for light / medium / heavy builds.
const GAIT_ANCHORS = [[40, 1.05], [59, 0.86], [80, 0.60]];
export const LAND_BEND = { light: 0.17, medium: 0.20, heavy: 0.24 }; // hip bend, fraction of H
const LAND_LOCK = { light: 0.10, medium: 0.16, heavy: 0.22 };

export function gaitHzForMass(mass) {
  const a = GAIT_ANCHORS;
  if (mass <= a[0][0]) return a[0][1];
  for (let i = 1; i < a.length; i++) {
    if (mass <= a[i][0]) {
      const t = (mass - a[i - 1][0]) / (a[i][0] - a[i - 1][0]);
      return a[i - 1][1] + (a[i][1] - a[i - 1][1]) * t;
    }
  }
  return a[a.length - 1][1];
}
export function massClassForMass(mass) {
  return mass < 50 ? 'light' : mass <= 70 ? 'medium' : 'heavy';
}
export function dashCooldownForMass(mass) {
  const t = Math.min(1, Math.max(0, (mass - 40) / 40));
  return 0.63 + t * 0.25; // 0.63 s light -> 0.88 s heavy
}

function makeSlot(partId) {
  const part = partById(partId);
  return { part, hp: part.maxHp, maxHp: part.maxHp, broken: false, cd: 0 };
}

export function spawnMech(state) {
  const slots = {
    leftArm: makeSlot('clash-maul'),
    rightArm: makeSlot('pulse-rifle'),
    legs: makeSlot('servo-legs'),
    torso: makeSlot('plated-torso'),
    booster: makeSlot('ion-booster'),
  };
  let mass = 0;
  for (const k of SLOT_KEYS) mass += slots[k].part.mass;
  const massClass = massClassForMass(mass);
  state.mech = {
    x: SANDBOX.mechStartX, y: SANDBOX.groundY, vx: 0, vy: 0, w: 40, h: 92,
    facing: 1, aim: 0, grounded: true, boosting: false,
    energy: partById('ion-booster').stats.energy,
    overheated: false, moveLock: 0,
    dashTimer: 0, dashCd: 0, dashBuffer: 0, dashDirX: 1, dashDirY: 0,
    landTimer: 0, gaitPhase: 0, skidding: false,
    mass, massClass, gaitHz: gaitHzForMass(mass),
    slots,
  };
  state.defeat = false;
}

export function damageMechSlot(state, slotKey, dmg) {
  const mech = state.mech;
  if (!mech || state.defeat) return;
  const slot = mech.slots[slotKey];
  if (!slot || slot.broken) return;
  slot.hp -= dmg;
  state.events.push({ type: 'MECH_HIT', x: mech.x, y: mech.y - mech.h / 2, slot: slotKey });
  if (slot.hp <= 0) {
    slot.hp = 0;
    slot.broken = true;
    state.events.push({ type: 'PART_BROKEN', x: mech.x, y: mech.y - mech.h / 2, slot: slotKey });
    if (slotKey === 'torso') {
      state.defeat = true;
      mech.dashTimer = 0;
      state.events.push({ type: 'MECH_DOWN', x: mech.x, y: mech.y - mech.h / 2 });
    }
  }
}

// Spend booster energy; hitting exactly 0 overheats the boosters.
function spendEnergy(state, mech, amount) {
  mech.energy -= amount;
  if (mech.energy <= 0) {
    mech.energy = 0;
    if (!mech.overheated) {
      mech.overheated = true;
      state.events.push({ type: 'OVERHEAT', x: mech.x, y: mech.y - mech.h });
    }
  }
}

// A defeated mech is a wreck: it keeps falling and sliding, but takes no orders.
const NO_INPUT = Object.freeze({});

function approach(v, target, delta) {
  if (v < target) return Math.min(v + delta, target);
  if (v > target) return Math.max(v - delta, target);
  return v;
}

export function updateMech(state, dt) {
  const mech = state.mech;
  if (!mech) return;
  const input = state.defeat ? NO_INPUT : state.input;
  const legs = mech.slots.legs, booster = mech.slots.booster;
  const legStats = legs.part.stats, boostStats = booster.part.stats;
  const g = SANDBOX.gravity;

  for (const k of SLOT_KEYS) if (mech.slots[k].cd > 0) mech.slots[k].cd -= dt;
  if (mech.dashCd > 0) mech.dashCd -= dt;
  if (mech.landTimer > 0) mech.landTimer -= dt;
  if (mech.moveLock > 0) mech.moveLock -= dt;

  // Booster overheat: emptying the energy tank overheats the boosters;
  // dash and hover stay locked out until the tank recovers to the reset threshold.
  // The trigger lives in spendEnergy() - regen would lift the tank above 0 within
  // the same step, so a start-of-step check would never see the empty tank.
  if (mech.overheated && mech.energy >= boostStats.overheatReset) mech.overheated = false;

  // Aim and facing follow the mouse (world coords computed in main.js).
  if (!state.defeat) {
    const shoulderY = mech.y - 74;
    mech.aim = Math.atan2(input.mouseWorldY - shoulderY, input.mouseWorldX - mech.x);
    mech.facing = input.mouseWorldX >= mech.x ? 1 : -1;
  }

  // Dash: Shift or Space, toward the aim direction, booster-dependent.
  // The dash vector is the aim vector, so a dash is also a quick turn.
  if (input.dashPressed) mech.dashBuffer = DASH_BUFFER;
  if (mech.dashBuffer > 0 && !state.defeat && !booster.broken && !mech.overheated && mech.dashCd <= 0 && mech.energy >= boostStats.dashCost) {
    spendEnergy(state, mech, boostStats.dashCost);
    mech.dashBuffer = 0;
    mech.dashTimer = boostStats.dashTime;
    mech.dashCd = dashCooldownForMass(mech.mass);
    const len = Math.hypot(Math.cos(mech.aim), Math.sin(mech.aim)) || 1;
    mech.dashDirX = Math.cos(mech.aim) / len;
    mech.dashDirY = Math.sin(mech.aim) / len;
    state.events.push({ type: 'DASH', x: mech.x, y: mech.y - mech.h / 2 });
  }

  if (mech.dashBuffer > 0) mech.dashBuffer -= dt;

  const speedMul = legs.broken ? 0.35 : 1;
  if (mech.dashTimer > 0) {
    mech.dashTimer -= dt;
    mech.vx = mech.dashDirX * boostStats.dashSpeed;
    mech.vy = mech.dashDirY * boostStats.dashSpeed;
  } else {
    const locked = mech.moveLock > 0; // heavy-landing recovery: no drive, no jump
    const dir = locked ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
    mech.vx = approach(mech.vx, dir * legStats.speed * speedMul, legStats.accel * dt);
    // Jump (W edge). Broken legs: no jump.
    if (input.jumpPressed && mech.grounded && !legs.broken && !locked) {
      mech.vy = -legStats.jumpVel;
      mech.grounded = false;
    }
    // Gravity, with S as fast-fall.
    mech.vy += g * dt * (input.down && !mech.grounded ? 1.9 : 1);
    if (mech.vy > FALL_CAP) mech.vy = FALL_CAP;
    // Hover: hold W airborne with a working, non-overheated booster.
    // Note: this is an ascend control, not an altitude hold (see report notes).
    mech.boosting = false;
    if (input.up && !mech.grounded && !booster.broken && !mech.overheated && mech.energy > 0) {
      mech.vy = approach(mech.vy, -boostStats.hoverVel, 2400 * dt);
      spendEnergy(state, mech, boostStats.hoverDrain * dt);
      mech.boosting = true;
    }
  }
  if (mech.grounded) mech.energy = Math.min(boostStats.energy, mech.energy + boostStats.regen * dt);

  const wasGrounded = mech.grounded, fromX = mech.x;
  const res = moveAndCollide(state, mech, dt);
  mech.grounded = res.grounded;
  if (res.grounded && !wasGrounded) {
    mech.landTimer = 0.28;
    state.events.push({ type: 'LAND', x: mech.x, y: mech.y, vy: res.landedVy });
    if (res.landedVy > HEAVY_LAND_VY) {
      mech.moveLock = LAND_LOCK[mech.massClass];
      state.events.push({ type: 'HEAVY_LAND', x: mech.x, y: mech.y, vy: res.landedVy });
      // Heavy landing damages the cells under the mech's feet (DESIGN.md section 4).
      if (res.groundRow >= 0) {
        const cL = colAtX(mech.x - mech.w / 2 + 1), cR = colAtX(mech.x + mech.w / 2 - 1);
        for (let c = cL; c <= cR; c++) damageCell(state, c, res.groundRow, HEAVY_LAND_DAMAGE);
      }
    }
  }

  // Walk cycle: the phase (0..1) advances with the distance covered, signed by
  // direction. The left foot lands at phase 0, the right foot at phase 0.5.
  const walkSpeed = legStats.speed * speedMul;
  mech.skidding = mech.grounded && Math.abs(mech.vx) > walkSpeed * SKID_FACTOR;
  if (mech.grounded && !mech.skidding) {
    const before = Math.floor(mech.gaitPhase * 2);
    mech.gaitPhase = (mech.gaitPhase + (mech.x - fromX) / legStats.strideLength + 1) % 1;
    if (Math.abs(mech.vx) > 20 && Math.floor(mech.gaitPhase * 2) !== before) {
      state.events.push({ type: 'FOOTSTEP', x: mech.x, y: mech.y });
    }
  }
}
