// sim/body/drive.js - energy, cooldowns and the movement orders.
// orders: { move: -1..1, up, down }. disabled: { legs, thrusters } - set when those parts break.
import { ENERGY, HANDLING } from '../../data/kits.js';
import { emit } from './events.js';
import { clamp } from './math.js';
import { face } from './root.js';
import { airborne, operational } from './status.js';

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
  const d = body.drive;
  if (d.overheat > 0) {
    d.overheat -= h;
    if (d.overheat <= 0) { d.overheat = 0; d.energy = Math.max(d.energy, ENERGY.restart); }
  } else if (d.regenDelay > 0) d.regenDelay -= h;
  else d.energy = Math.min(ENERGY.max, d.energy + (airborne(body) ? ENERGY.regenAir : ENERGY.regenGround) * h);
}

export function stepDrive(body, h) {
  const d = body.drive, kit = body.kit, { orders, disabled } = body;
  for (const cd of ['dashCd', 'cannonCd', 'rocketCd']) d[cd] = Math.max(0, d[cd] - h);
  recharge(body, h);
  if (!operational(body)) {
    d.dash = null; d.hover = false; d.landing = null; body.moveTarget = 0;
    return;
  }
  if (d.dash && (d.dash.t += h) > kit.dashTime) d.dash = null;
  if (!d.dash && d.dashCd < kit.dashCd * 0.4) body.springs.turn.set(kit.turnRate, 1, 0);
  if (d.landing && (d.landing.t += h) > d.landing.dur) d.landing = null;
  if (d.target) { if (Math.abs(d.target.x - body.x) > HANDLING.turnDeadZone * body.H) face(body, d.target.x - body.x); }
  else face(body, orders.move);
  const speed = kit.walk * (disabled.legs ? HANDLING.brokenLegs : 1);
  body.moveTarget = clamp(orders.move, -1, 1) * (airborne(body) ? HANDLING.airSpeed : 1) * speed * body.H;
  if (orders.up && body.base === 'ground' && !d.landing && d.overheat <= 0 && !disabled.legs) crouchForJump(body);
  if (orders.up || orders.down) d.hover = false;
}

function crouchForJump(body) {
  Object.assign(body, { base: 'jump', phaseName: 'crouch', phaseT: 0, jumpPower: body.kit.jump, blend: body.tuning.blendAction });
}
