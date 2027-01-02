// ui/garageUI.js - the hangar: build towers, repair the mech and the gate. The game stands still behind it. Everything it
// shows is read from the state, every click calls a function of sim/economy.js.
import { PADS, TOWERS } from '../data/towers.js';
import { REPAIR } from '../data/economy.js';
import { buildTower, nextPrice, refundOf, repairAll, repairPart, repairPrice, repairWall, sellTower, upgradeTower, wallPrice } from '../sim/economy.js';

const PART_NAMES = { leftLeg: 'Left leg', rightLeg: 'Right leg', chest: 'Chest', leftArm: 'Left arm', rightArm: 'Right arm', head: 'Head' };
const FIRST = 3; // the place that is chosen at the start: the middle of the street
const round = n => Math.round(n * 10) / 10;

// What a tower does at a level, in words and numbers.
export function describe(type, level) {
  const l = TOWERS[type].levels[level], values = { ...l, dps: round(l.damage / l.interval), slowShare: Math.round(l.slow * 100) };
  return TOWERS[type].text.replace(/\{(\w+)\}/g, (_, k) => values[k]);
}

const make = (tag, text, parent, name = '') => { const e = document.createElement(tag); if (text) e.textContent = text; if (name) e.className = name; if (parent) parent.append(e); return e; };

// picture(type, level): a canvas with the tower. onLeave: after it has closed. Returns { open, show() }.
export function createGarage(getState, picture, onLeave) {
  const root = document.getElementById('hangar'), garage = { open: false, show };
  let pad = FIRST;

  function button(parent, text, price, act, { key = '', name = '', able = true } = {}) {
    const b = make('button', '', parent, name);
    if (key) make('kbd', key, b);
    b.append(text);
    if (price !== null) { b.append(' '); make('span', String(price), b, 'price'); }
    b.disabled = !able;
    b.addEventListener('click', () => { act(getState()); draw(); });
    return b;
  }

  function drawRepair(box, state) {
    const { mech, scrap, hangar } = state, all = repairPrice(state);
    make('h2', 'Repair', box);
    for (const key of REPAIR.order) {
      const slot = mech.slots[key], price = repairPrice(state, key), row = make('div', '', box, 'mend'), share = slot.hp / slot.maxHp;
      make('span', PART_NAMES[key], row);
      const bar = make('div', '', row, 'bar hp');
      make('i', '', bar).style.transform = `scaleX(${share})`;
      if (slot.broken) bar.dataset.state = 'bad';
      if (share < 1) button(row, slot.broken ? 'lost' : '', price, s => repairPart(s, key), { able: scrap > 0 || (slot.broken && key.endsWith('Leg')) }); else make('span', 'whole', row);
    }
    if (all) button(box, scrap < all ? 'Repair what the scrap allows' : 'Repair everything', all, repairAll, { key: 'R', name: 'wide' });
    else make('p', 'The mech is in order. Shields charge here for free.', box);
    if (all > scrap) make('p', 'The legs come first, and a lost leg comes back even without scrap.', box);
    make('h2', 'Hangar', box).style.marginTop = '14px';
    const row = make('div', '', box, 'mend'), wall = wallPrice(state);
    make('span', 'Gate', row); make('i', '', make('div', '', row, 'bar')).style.transform = `scaleX(${hangar.hp / hangar.max})`;
    if (wall) button(row, '', wall, repairWall, { able: scrap > 0 }); else make('span', 'whole', row);
  }

  function drawPlaces(box, state) {
    make('h2', 'Towers', box);
    const row = make('div', '', box, 'places'), way = make('div', '', box, 'way');
    PADS.forEach(({ name }, i) => {
      const tower = state.towers[i], b = make('button', '', row);
      if (tower) b.append(picture(tower.type, tower.level));
      make('i', tower ? '\u25CF'.repeat(tower.level + 1) : 'free', b); b.append(name);
      b.setAttribute('aria-pressed', i === pad); b.setAttribute('aria-label', `${name}: ${tower ? `${TOWERS[tower.type].name}, level ${tower.level + 1}` : 'free'}`);
      b.addEventListener('click', () => { pad = i; draw(); });
    });
    make('span', '\u2190 hangar', way); make('span', 'raiders come from here \u2192', way);
  }

  function card(parent, type, level, title) {
    const c = make('div', '', parent, 'tower');
    c.append(picture(type, level));
    make('h3', title, c); make('p', describe(type, level), c);
    return c;
  }
  function drawChoice(box, state) {
    const tower = state.towers[pad], row = make('div', '', box, 'towers'), { scrap } = state;
    if (!tower) {
      Object.entries(TOWERS).forEach(([type, { name, role, price }], i) => {
        const c = card(row, type, 0, name);
        c.querySelector('h3').append(make('small', ' ' + role.toLowerCase()));
        button(c, 'Build', price[0], s => buildTower(s, pad, type), { key: String(i + 1), able: scrap >= price[0] });
      });
      return;
    }
    const { name } = TOWERS[tower.type], next = nextPrice(tower), now = card(row, tower.type, tower.level, `${name}, level ${tower.level + 1}`);
    button(now, 'Sell, returns', refundOf(tower), s => sellTower(s, pad), { key: 'X' });
    if (next !== null) button(card(row, tower.type, tower.level + 1, `Level ${tower.level + 2}`), 'Upgrade', next, s => upgradeTower(s, pad), { key: 'U', able: scrap >= next });
  }

  function draw() {
    const state = getState(), bay = make('div', '', null, 'bay'), head = make('header', '', bay);
    make('h1', 'Hangar', head);
    make('b', String(state.scrap), make('div', 'Scrap ', head, 'purse'));
    const out = make('button', '', head); make('kbd', 'E', out); out.append('Back to the street'); out.addEventListener('click', leave);
    drawRepair(make('section', '', bay), state);
    const build = make('section', '', bay, 'build');
    drawPlaces(build, state); drawChoice(build, state);
    make('p', 'Every tower also holds the energy line: keep Q (Line) pressed in the street and it pulls the mech there.', build);
    root.replaceChildren(bay);
  }
  function show() { garage.open = true; draw(); root.classList.remove('hidden'); document.body.classList.add('docked'); }
  function leave() { garage.open = false; root.classList.add('hidden'); document.body.classList.remove('docked'); onLeave(); }

  window.addEventListener('keydown', e => { // before the keys of the fight
    if (!garage.open || e.ctrlKey || e.metaKey || e.altKey) return;
    const state = getState(), tower = state.towers[pad], types = Object.keys(TOWERS), n = /^(?:Digit|Numpad)([1-3])$/.exec(e.code), step = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code];
    if (/^(Tab|Enter|Space)$/.test(e.code)) { e.stopPropagation(); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'KeyE' || e.code === 'Escape') { leave(); return; }
    if (step) pad = (pad + step + PADS.length) % PADS.length;
    else if (n && !tower) buildTower(state, pad, types[n[1] - 1]);
    else if (e.code === 'KeyR') repairAll(state);
    else if (e.code === 'KeyU' && tower) upgradeTower(state, pad);
    else if (e.code === 'KeyX' && tower) sellTower(state, pad);
    else return;
    draw();
  }, true);
  return garage;
}
