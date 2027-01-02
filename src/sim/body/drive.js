// sim/body/drive.js - energy, cooldowns and the movement orders.
// orders: { move: -1..1, up, down }. Every leg gives half of the walking speed and half of the energy pool: on one leg the
// mech is half as fast and dashes half as often, without legs it neither moves nor dashes nor flies.
import { ENERGY, HANDLING } from '../../data/kits.js';
import { emit } from './events.js';
import { clamp } from './math.js';
import { face } from './root.js';
import { airborne, operational } from './status.js';

// What a blow adds to the arm and to the trunk (sim/melee.js): nothing. arm: which fist, see data/combos.js; power: 0..1 of the blow.
export const noBlow = { angle: 0, reach: 0, lean: 0, twist: 0, sink: 0, wide: 0, power: 0, arm: 0 };

export const legShare = body => (body.legs[0] + body.legs[1]) / 2;
export const energyMax = body => ENERGY.max * legShare(body);
// A lost leg takes its half of the pool along, and what was in it.
export function loseLeg(body, i) {
  body.legs[i] = false;
  body.drive.energy = Math.min(body.drive.energy, energyMax(body));
}

export const growLeg = (body, i) => { body.legs[i] = true; };

// Energy back into the tank.
export const refill = (body, amount) => { body.drive.energy = Math.min(energyMax(body), body.drive.energy + amount); };

// Draining the tank overheats the thrusters for a fixed time.
export function spend(body, amount) {
  const d = body.drive;
  d.energy -= amount;
  d.regenDelay = ENERGY.regenDelay;
  if (d.energy <= 0) {
    d.energy = 0; d.overheat = ENERGY.overheatTime; d.hover = false;
    emit(body, 'overheat');
  }
}

function recharge(body, h) {
  const d = body.drive, max = energyMax(body);
  if (d.overheat > 0) {
    d.overheat -= h;
    if (d.overheat <= 0) { d.overheat = 0; d.energy = Math.max(d.energy, Math.min(max, ENERGY.restart)); }
  } else if (d.regenDelay > 0) d.regenDelay -= h;
  else d.energy = Math.min(max, d.energy + (airborne(body) ? ENERGY.regenAir : ENERGY.regenGround) * body.gain.regen * h);
}

export function stepDrive(body, h) {
  const d = body.drive, kit = body.kit, { orders } = body, legs = legShare(body);
  d.dashCd = Math.max(0, d.dashCd - h);
  for (const cd of ['cannonCd', 'rocketCd']) d[cd] = Math.max(0, d[cd] - h * body.gain.fireRate);
  recharge(body, h);
  if (!operational(body)) {
    d.dash = null; d.hover = false; d.landing = null; body.moveTarget = 0;
    return;
  }
  if (d.dash && (d.dash.t += h) > (d.dash.time || kit.dashTime)) d.dash = null;
  if (!d.dash && d.dashCd < kit.dashCd * 0.4) body.springs.turn.set(kit.turnRate, 1, 0);
  if (d.landing && (d.landing.t += h) > d.landing.dur) d.landing = null;
  if (d.commit); // in the middle of a blow it does not turn
  else if (d.target) { if (Math.abs(d.target.x - body.x) > HANDLING.turnDeadZone * body.H) face(body, d.target.x - body.x); }
  else face(body, orders.move);
  const speed = kit.walk * legs * body.gain.speed;
  body.moveTarget = clamp(orders.move, -1, 1) * (airborne(body) ? HANDLING.airSpeed : 1) * speed * body.H;
  if (orders.up && body.base === 'ground' && !d.landing && d.overheat <= 0 && legs > 0) crouchForJump(body);
  if (orders.up || orders.down) d.hover = false;
}

function crouchForJump(body) {
  Object.assign(body, { base: 'jump', phaseName: 'crouch', phaseT: 0, jumpPower: body.kit.jump, blend: body.tuning.blendAction });
}
