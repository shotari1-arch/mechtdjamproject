// sim/economy.js - scrap: what kills pay, what towers and repairs cost. Prices: data/towers.js and data/economy.js.
// The functions that spend are called by the hangar (ui/garageUI.js). Each returns whether something was bought.
import { HANGAR, REPAIR, SCRAP } from '../data/economy.js';
import { PADS, TOWERS, TOWER_RULES } from '../data/towers.js';
import { mountWeapon } from './arsenal.js';
import { growLeg } from './body/drive.js';
import { SLOT_KEYS } from './mechHurt.js';

const LEGS = ['leftLeg', 'rightLeg'];

export function earn(state, e) {
  const amount = state.training ? 0 : SCRAP.bounty[e.kind];
  if (!amount) return;
  state.scrap += amount;
  state.events.push({ type: 'SCRAP', x: e.x, y: e.y - e.h, amount });
}
function pay(state, price) {
  if (price === null || state.scrap < price) return false;
  state.scrap -= price;
  return true;
}

// --- Towers ---
export const nextPrice = tower => TOWERS[tower.type].price[tower.level + 1] ?? null;
export const refundOf = tower => Math.round(tower.spent * TOWER_RULES.refund);

export function buildTower(state, pad, type) {
  const price = TOWERS[type].price[0];
  if (state.towers[pad] || !pay(state, price)) return false;
  const { x, y } = PADS[pad];
  state.towers[pad] = { pad, type, level: 0, spent: price, x, y: state.grid.groundY - y, cd: 0, target: null };
  state.events.push({ type: 'TOWER_BUILT', x, y: state.towers[pad].y });
  return true;
}
export function upgradeTower(state, pad) {
  const tower = state.towers[pad], price = tower && nextPrice(tower);
  if (!tower || !pay(state, price)) return false;
  tower.level++; tower.spent += price;
  state.events.push({ type: 'TOWER_BUILT', x: tower.x, y: tower.y });
  return true;
}
export function sellTower(state, pad) {
  const tower = state.towers[pad];
  if (!tower) return false;
  state.scrap += refundOf(tower);
  state.towers[pad] = null;
  state.events.push({ type: 'TOWER_SOLD', x: tower.x, y: tower.y });
  return true;
}

// --- Repair ---
const partPrice = (slot, key) => Math.round(REPAIR.full[key] * (1 - slot.hp / slot.maxHp)) + (slot.broken ? REPAIR.rebuild[key] : 0);
// Of one part, or of everything.
export const repairPrice = (state, key = null) => (key ? [key] : SLOT_KEYS).reduce((sum, k) => sum + partPrice(state.mech.slots[k], k), 0);

// A part works again: the arm with its weapon, the leg with its half of the speed.
function restore(mech, key) {
  const slot = mech.slots[key];
  slot.broken = false; slot.shield = slot.maxShield; slot.calm = 0;
  if (slot.weapon) mountWeapon(mech, mech[key], key);
  if (LEGS.includes(key)) growLeg(mech.body, LEGS.indexOf(key));
}

// As much of the part as the scrap pays for. Returns whether anything of it is new.
function mend(state, key) {
  const { mech } = state, slot = mech.slots[key], price = partPrice(slot, key), spare = slot.maxHp * REPAIR.spare;
  if (slot.hp >= slot.maxHp) return false;
  if (state.scrap >= price) { state.scrap -= price; slot.hp = slot.maxHp; restore(mech, key); return true; }
  const fee = slot.broken ? REPAIR.rebuild[key] : 0, rest = state.scrap - fee;
  if (slot.broken && LEGS.includes(key) && rest < REPAIR.full[key] * REPAIR.spare) { slot.hp = spare; restore(mech, key); mend(state, key); return true; } // for nothing
  if (rest < 1) return false;
  state.scrap = 0;
  slot.hp = Math.min(slot.maxHp, slot.hp + slot.maxHp * rest / REPAIR.full[key]);
  if (slot.broken) restore(mech, key);
  return true;
}
function repair(state, keys) {
  const slots = keys.filter(key => mend(state, key));
  if (slots.length) state.events.push({ type: 'REPAIRED', x: state.mech.x, y: state.mech.y - state.mech.h / 2, slots });
  return slots.length > 0;
}
export const repairPart = (state, key) => repair(state, [key]);
export const repairAll = state => repair(state, REPAIR.order);

export const wallPrice = ({ hangar }) => Math.ceil((hangar.max - hangar.hp) * HANGAR.wall);
// The gate too is repaired as far as the scrap goes.
export function repairWall(state) {
  const { hangar } = state, price = Math.min(state.scrap, wallPrice(state));
  if (price <= 0) return false;
  state.scrap -= price;
  hangar.hp = Math.min(hangar.max, hangar.hp + price / HANGAR.wall);
  state.events.push({ type: 'REPAIRED', x: 0, y: 0, slots: [] });
  return true;
}
