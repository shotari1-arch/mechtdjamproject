// ui/hud.js - the panels around the picture. Reads state, touches the DOM only when a value changes.
import { ENERGY } from '../data/kits.js';
import { CORES } from '../data/cores.js';
import { partById } from '../data/parts.js';
import { PROJECTILES } from '../data/projectiles.js';
import { DEFEAT } from '../data/tuning.js';
import { CARRIER } from '../data/economy.js';
import { atHangar } from '../sim/base.js';
import { energyMax } from '../sim/body/drive.js';
import { altitude } from '../sim/body/status.js';
import { canUseSkill } from '../sim/cores.js';
import { droneLimit } from '../sim/drones.js';
import { SLOT_KEYS } from '../sim/mechHurt.js';

const METER = 19; // body units
const HELP_TIME = 25; // [s] of a run: then the keys make room for the towers, H brings them back
const $ = id => document.getElementById(id);

function status(mech, defeat, slow) {
  const body = mech.body, d = body.drive, high = Math.max(0, Math.round(altitude(body) / METER));
  if (defeat) return 'mech down';
  if (d.overheat > 0) return 'thrusters overheated';
  if (d.dash) return 'dash';
  if (mech.line) return 'on the line';
  if (slow) return 'slow time';
  if (d.landing && d.landing.force > 0.3) return 'hard landing';
  if (!mech.grounded) return `${d.hover ? 'hover' : 'flight'} ${high} m`;
  return d.slide > 0.3 ? 'slide' : Math.abs(body.moveV) > 12 ? 'walking' : 'standing';
}

// What an arm holds and how much of it is left.
function armed(mech, drones, key) {
  const { weapon, broken, left, reload, round } = mech.slots[key], name = partById(mech[key]).name;
  if (broken) return 'lost';
  if (weapon.archetype === 'drones') return `${name} ${drones.length}/${droneLimit(mech)}`;
  if (weapon.magazine) return reload > 0 ? `${name} reloading` : `${name} ${left}/${weapon.magazine}`;
  return weapon.rounds && weapon.rounds.length > 1 ? PROJECTILES[round].name : name;
}

export function createHud() {
  const shown = new Map();
  const set = (key, value, apply) => { if (shown.get(key) !== value) { shown.set(key, value); apply(value); } };
  const bar = (id, part, mood = '') => {
    const el = $(id);
    set(id, Math.round(part * 200) / 200, v => { el.style.transform = `scaleX(${v})`; });
    set(id + '?', mood, v => { el.parentNode.dataset.state = v; });
  };
  return function update(state) {
    const mech = state.mech, d = mech.body.drive;
    bar('energy', d.energy / ENERGY.max, d.overheat > 0 || !energyMax(mech.body) ? 'bad' : d.energy < 30 ? 'low' : '');
    bar('dash', Math.max(0, 1 - d.dashCd / mech.body.kit.dashCd));
    for (const k of SLOT_KEYS) { const s = mech.slots[k]; bar('shield-' + k, s.shield / s.maxShield); bar('slot-' + k, s.hp / s.maxHp, s.broken ? 'bad' : s.shield <= 0 ? 'low' : ''); }
    set('status', status(mech, state.defeat, !!state.slow), v => { $('status').textContent = v; });
    set('round', armed(mech, state.drones, 'leftArm'), v => { $('round').textContent = v; $('round').dataset.round = mech.slots.leftArm.round; });
    set('second', armed(mech, state.drones, 'rightArm'), v => { $('second').textContent = v; });
    const { gear } = mech, core = CORES[gear.core];
    bar('skill', 1 - gear.cooldown / core.active.cooldown, mech.slots.head.broken ? 'bad' : canUseSkill(mech) ? '' : 'low');
    set('core', core.name, v => { $('core').textContent = v; $('skill-name').textContent = core.active.name; });
    set('scrap', state.scrap, v => { $('scrap').textContent = v; });
    set('threat', state.threat + 1, v => { $('threat').textContent = v; });
    bar('hangar-hp', state.hangar.hp / state.hangar.max, state.hangar.hp < state.hangar.max * 0.35 ? 'bad' : '');
    bar('carrier', state.carrier ? state.carrier.t / (CARRIER.arrive + CARRIER.lift) : 1 - state.carrierWait / CARRIER.cooldown, state.carrier || state.carrierWait > 0 ? 'low' : '');
    set('help-state', state.carrier ? 'on its way' : state.carrierWait > 0 ? `in ${Math.ceil(state.carrierWait)} s` : 'ready', v => { $('help-state').textContent = v; });
    set('dock', atHangar(state), v => $('dock').classList.toggle('hidden', !v));
    set('cause', state.defeat, v => { $('end-cause').textContent = v === 'hangar' ? 'Hangar lost' : 'Mech down'; });
    set('help', state.time > HELP_TIME, v => { if (v) $('help').classList.add('hidden'); });
    set('kills', state.kills, v => { $('kills').textContent = v; });
    set('end', state.defeat && state.downFor > DEFEAT.screen, v => $('end-screen').classList.toggle('hidden', !v));
  };
}
