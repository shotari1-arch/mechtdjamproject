// sim/mech.js - mech movement, energy, boost/hover, recoil, slot HP and loss of function.
// 5 slots: leftArm, rightArm, legs, torso, booster. Each slot has hp and broken (hp === 0).
// broken arm -> that slot's weapon cannot fire. broken legs -> 35% speed, no jump.
// broken booster -> no flight/hover and no dash. broken torso -> defeat.
// Pure logic: no Canvas, document or window. Imports only data/ and sim/.
import { partById } from '../data/parts.js';
import { SANDBOX } from '../data/waves.js';
import { LANDING, MASS, MOVEMENT } from '../data/tuning.js';
import { moveAndCollide, damageCell, colAtX } from './buildings.js';

export const SLOT_KEYS = ['leftArm', 'rightArm', 'legs', 'torso', 'booster'];

// Walk speed multiplier on top of the legs' own speed.
export function walkFactorForMass(mass) {
  const a = MASS.walkFactor;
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
  return mass < MASS.lightBelow ? 'light' : mass <= MASS.heavyAbove ? 'medium' : 'heavy';
}
export function dashCooldownForMass(mass) {
  const c = MASS.dashCooldown;
  const t = Math.min(1, Math.max(0, (mass - c.lightMass) / (c.heavyMass - c.lightMass)));
  return c.light + t * (c.heavy - c.light);
}

// Everything the mass number decides. Called whenever the loadout changes.
export function applyMass(mech, mass) {
  const { legs, booster } = mech.slots;
  mech.mass = mass;
  mech.massClass = massClassForMass(mass);
  mech.walkSpeed = legs.part.stats.speed * walkFactorForMass(mass);
  mech.dashSpeed = booster.part.stats.dashImpulse / mass;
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
  state.mech = {
    x: SANDBOX.mechStartX, y: SANDBOX.groundY, vx: 0, vy: 0, w: 40, h: 92,
    facing: 1, aim: 0, grounded: true, boosting: false, hovering: false, hoverY: null,
    energy: partById('ion-booster').stats.energy,
    overheated: false, moveLock: 0, landLock: 0,
    dashTimer: 0, dashCd: 0, dashBuffer: 0, dashDirX: 1, dashDirY: 0,
    landTimer: 0, gaitPhase: 0, skidding: false,
    slots,
  };
  applyMass(state.mech, mass);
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
    state.events.push({ type: 'PART_BROKEN', x: mech.x, y: mech.y - mech.h / 2, slot: slotKey, partId: slot.part.id, facing: mech.facing });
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

// Dash direction: the held movement keys, or the aim when none are held.
function setDashDirection(mech, input) {
  let x = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let y = (input.down && !mech.grounded ? 1 : 0) - (input.up ? 1 : 0);
  if (x === 0 && y === 0) { x = Math.cos(mech.aim); y = Math.sin(mech.aim); }
  const len = Math.hypot(x, y);
  mech.dashDirX = x / len;
  mech.dashDirY = y / len;
}

// Dash: Shift or Space, booster-dependent. It may be started on less energy than
// it costs - at the price of an overheat.
function tryDash(state, mech, input, dt) {
  const booster = mech.slots.booster, stats = booster.part.stats;
  if (input.dashPressed) mech.dashBuffer = MOVEMENT.dashBuffer;
  if (mech.dashBuffer <= 0) return;
  mech.dashBuffer -= dt;
  const absorbing = mech.moveLock > mech.landLock * (1 - LANDING.dashAfter);
  const able = !state.defeat && !absorbing && !booster.broken && !mech.overheated;
  if (!able || mech.dashCd > 0 || mech.energy < stats.dashMinEnergy) return;
  spendEnergy(state, mech, stats.dashCost);
  mech.dashBuffer = 0;
  mech.hoverY = null; // a hover re-anchors where the dash ends
  mech.dashTimer = stats.dashTime;
  mech.dashCd = dashCooldownForMass(mech.mass);
  setDashDirection(mech, input);
  state.events.push({ type: 'DASH', x: mech.x, y: mech.y - mech.h / 2 });
}

// Booster flight. W ascends: thrust only tops up the climb, so it never brakes a
// jump. Hover (toggle) first sheds vertical speed, then holds that altitude.
function thrust(state, mech, input, dt) {
  const booster = mech.slots.booster, stats = booster.part.stats;
  const able = !mech.grounded && !booster.broken && !mech.overheated && !state.defeat;
  mech.boosting = false;
  if (input.hoverPressed) { mech.hovering = !mech.hovering; mech.hoverY = null; }
  if (!able || input.up || input.down) mech.hovering = false;
  if (able && input.up && mech.vy > -stats.ascendVel) {
    mech.vy = approach(mech.vy, -stats.ascendVel, MOVEMENT.thrustAccel * dt);
    spendEnergy(state, mech, stats.ascendDrain * dt);
    mech.boosting = true;
  } else if (mech.hovering) {
    if (mech.hoverY === null && Math.abs(mech.vy) < 40) mech.hoverY = mech.y;
    const drift = mech.hoverY === null ? 0 : mech.hoverY - mech.y;
    const climb = Math.max(-stats.ascendVel, Math.min(stats.ascendVel, drift * MOVEMENT.hoverStiffness));
    mech.vy = approach(mech.vy, climb, MOVEMENT.thrustAccel * dt);
    spendEnergy(state, mech, stats.hoverDrain * dt);
    mech.boosting = true;
  }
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

  tryDash(state, mech, input, dt);

  const walkSpeed = mech.walkSpeed * (legs.broken ? MOVEMENT.brokenLegsSpeed : 1);
  if (mech.dashTimer > 0) {
    mech.dashTimer -= dt;
    mech.vx = mech.dashDirX * mech.dashSpeed;
    mech.vy = mech.dashDirY * mech.dashSpeed;
  } else {
    const locked = mech.moveLock > 0; // heavy-landing recovery: no drive, no jump
    const dir = locked ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (mech.grounded) {
      mech.vx = approach(mech.vx, dir * walkSpeed, legStats.accel * dt);
    } else {
      // In the air momentum carries on; only speed above the jets' limit is shed quickly.
      const limit = walkSpeed * MOVEMENT.airSpeedFactor;
      const over = Math.abs(mech.vx) > limit;
      const target = over && !dir ? Math.sign(mech.vx) * limit : dir * limit;
      const rate = over ? legStats.accel : dir ? MOVEMENT.airAccel : MOVEMENT.airGlide;
      mech.vx = approach(mech.vx, target, rate * dt);
    }
    // Jump (W edge). Broken legs: no jump.
    if (input.jumpPressed && mech.grounded && !legs.broken && !locked) {
      mech.vy = -legStats.jumpVel;
      mech.grounded = false;
    }
    // Gravity, with S as fast-fall.
    mech.vy += g * dt * (input.down && !mech.grounded ? MOVEMENT.fastFall : 1);
    if (mech.vy > MOVEMENT.fallCap) mech.vy = MOVEMENT.fallCap;
    thrust(state, mech, input, dt);
  }
  if (mech.grounded) mech.energy = Math.min(boostStats.energy, mech.energy + boostStats.regen * dt);

  const wasGrounded = mech.grounded, fromX = mech.x;
  const res = moveAndCollide(state, mech, dt);
  mech.grounded = res.grounded;
  if (res.grounded && !wasGrounded) {
    mech.landTimer = 0.28;
    state.events.push({ type: 'LAND', x: mech.x, y: mech.y, vy: res.landedVy });
    if (res.landedVy > LANDING.heavyVy) {
      const force = (res.landedVy - LANDING.heavyVy) / (MOVEMENT.fallCap - LANDING.heavyVy);
      const share = LANDING.lockFloor + (1 - LANDING.lockFloor) * Math.min(1, force);
      mech.moveLock = mech.landLock = LANDING.lock[mech.massClass] * share;
      state.events.push({ type: 'HEAVY_LAND', x: mech.x, y: mech.y, vy: res.landedVy });
      // Heavy landing damages the cells under the mech's feet (DESIGN.md section 4).
      if (res.groundRow >= 0) {
        const cL = colAtX(mech.x - mech.w / 2 + 1), cR = colAtX(mech.x + mech.w / 2 - 1);
        for (let c = cL; c <= cR; c++) damageCell(state, c, res.groundRow, LANDING.heavyCellDamage);
      }
    }
  }

  // Walk cycle: the phase (0..1) advances with the distance covered, signed by
  // direction. The left foot lands at phase 0, the right foot at phase 0.5.
  mech.skidding = mech.grounded && Math.abs(mech.vx) > walkSpeed * MOVEMENT.skidFactor;
  if (mech.grounded && !mech.skidding) {
    const before = Math.floor(mech.gaitPhase * 2);
    mech.gaitPhase = (mech.gaitPhase + (mech.x - fromX) / legStats.strideLength + 1) % 1;
    if (Math.abs(mech.vx) > 20 && Math.floor(mech.gaitPhase * 2) !== before) {
      state.events.push({ type: 'FOOTSTEP', x: mech.x, y: mech.y });
    }
  }
}
