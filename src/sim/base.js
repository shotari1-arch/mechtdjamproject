// sim/base.js - the hangar: its gate, where the mech is served, and the carrier that brings it there.
// state.carrier: { t: [s] since the call, x, y, lift: where it lifts from or null, armor: of the mech at the call } or null.
import { CARRIER, HANGAR } from '../data/economy.js';
import { LINE } from '../data/towers.js';
import { SANDBOX } from '../data/waves.js';
import { teleport } from './body/body.js';
import { energyMax } from './body/drive.js';
import { towTo } from './line.js';
import { SLOT_KEYS } from './mechHurt.js';
import { syncMech, toBodyX } from './mechWorld.js';

const armorOf = mech => SLOT_KEYS.reduce((sum, k) => sum + mech.slots[k].hp, 0);

// A raider gets in.
export function breachGate(state, e) {
  state.events.push({ type: 'REACH_BASE', x: e.x, y: e.y - e.h / 2 });
  if (state.training || state.defeat) return;
  state.hangar.hp = Math.max(0, state.hangar.hp - HANGAR.breach);
  if (state.hangar.hp > 0) return;
  state.defeat = 'hangar'; state.carrier = null; state.mech.line = null;
  state.events.push({ type: 'HANGAR_LOST', x: HANGAR.zone / 2, y: SANDBOX.groundY - 80 });
}

export const atHangar = ({ mech, training, defeat, carrier }) => !training && !defeat && !carrier && mech.x < HANGAR.zone && mech.grounded;

// The hangar opens: the shields are charged, everything else is up to the player (ui/garageUI.js).
function dock(state) {
  const { mech } = state;
  for (const key of SLOT_KEYS) { const slot = mech.slots[key]; if (!slot.broken) { slot.shield = slot.maxShield; slot.calm = 0; } }
  mech.body.drive.energy = energyMax(mech.body); mech.body.drive.overheat = 0;
  state.events.push({ type: 'DOCKED', x: mech.x, y: mech.y });
}

function endCarrier(state, type, wait) {
  const { x, y } = state.carrier;
  state.carrier = null; state.carrierWait = wait;
  state.events.push({ type, x, y });
}

function stepCarrier(state, dt) {
  const { mech, carrier: c } = state;
  c.t += dt;
  if (armorOf(mech) < c.armor) { endCarrier(state, 'CARRIER_GONE', CARRIER.retry); return; }
  if (!c.lift) { c.x = mech.x; c.y = mech.y - mech.h - CARRIER.height; }
  if (c.t >= CARRIER.arrive && !c.lift) { c.lift = { x: mech.x, y: mech.y }; mech.line = null; state.events.push({ type: 'CARRIER_LIFT', x: c.x, y: c.y }); }
  if (c.lift) towTo(mech.body, state, c.lift.x, c.lift.y - CARRIER.pull, CARRIER.pull / CARRIER.lift * 1.5, LINE, dt);
  if (c.t < CARRIER.arrive + CARRIER.lift) return;
  state.events.push({ type: 'CARRIER_TOOK', x: mech.x, y: mech.y - mech.h / 2 });
  teleport(mech.body, toBodyX(HANGAR.zone / 2)); syncMech(state);
  endCarrier(state, 'CARRIER_HOME', CARRIER.cooldown);
  dock(state);
}

export function updateBase(state, dt) {
  const { mech, input } = state;
  if (!mech || state.training) return;
  state.carrierWait = Math.max(0, state.carrierWait - dt);
  if (state.defeat) { state.carrier = null; return; }
  if (input.hoverPressed && atHangar(state)) { input.hoverPressed = false; dock(state); }
  if (input.callPressed && !state.carrier && state.carrierWait <= 0) {
    state.carrier = { t: 0, x: mech.x, y: mech.y - mech.h - CARRIER.height, lift: null, armor: armorOf(mech) };
    state.events.push({ type: 'CARRIER_CALLED', x: mech.x, y: mech.y - mech.h });
  }
  if (state.carrier) stepCarrier(state, dt);
}
