// ui/corePick.js - the choice before a run: one of the seven Cores. The street waits behind it.
import { CORES } from '../data/cores.js';
import { partById } from '../data/parts.js';

// onPick(id, training): starts the run, or the training fight. Returns { open, show(current) }.
export function createCorePick(onPick) {
  const root = document.getElementById('garage'), pick = { open: false, show }, ids = Object.keys(CORES);
  const make = (tag, text, parent, name = '') => { const e = document.createElement(tag); e.textContent = text; e.className = name; parent.append(e); return e; };
  const box = make('div', '', root, 'cores');
  make('h1', 'Choose a Core', box);
  const grid = make('div', '', box, 'core-grid'), cards = ids.map((id, i) => {
    const { name, weapon, second, passive, active, auto } = CORES[id], b = make('button', '', grid), title = make('strong', '', b);
    make('kbd', String(i + 1), title); title.append(name);
    for (const [label, text] of [['Left arm', partById(weapon).name], ['Right arm', partById(second).name], ['Passive', passive.text], [active.name, active.text], [auto.name, auto.text]]) { const p = make('p', '', b); make('b', label, p); p.append(' ' + text); }
    b.addEventListener('click', () => choose(id));
    return b;
  });
  const train = make('button', '', make('div', '', box, 'train'));
  grid.before(train.parentNode);
  let last = ids[0]; // the card that had the focus last: training is fought with that Core
  const name = id => { last = id; train.replaceChildren(); make('kbd', 'T', train); train.append(`Training: one elite, step by step, with ${CORES[id].name}`); };
  cards.forEach((b, i) => { b.addEventListener('focus', () => name(ids[i])); b.addEventListener('pointerenter', () => name(ids[i])); });
  train.addEventListener('click', () => choose(last, true));
  function choose(id, training = false) { pick.open = false; root.classList.add('hidden'); document.body.classList.remove('picking'); onPick(id, training); }
  function show(current) {
    pick.open = true; root.classList.remove('hidden'); document.body.classList.add('picking');
    cards[Math.max(0, ids.indexOf(current))].focus();
  }
  window.addEventListener('keydown', e => { // before the keys of the fight
    if (!pick.open || e.ctrlKey || e.metaKey || e.altKey) return;
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code), at = cards.indexOf(document.activeElement), step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code];
    if (n && ids[n[1] - 1]) { e.preventDefault(); choose(ids[n[1] - 1]); }
    if (e.code === 'KeyT') { e.preventDefault(); choose(last, true); }
    if (step) { e.preventDefault(); cards[(at + step + cards.length) % cards.length].focus(); }
    if (!/^(Tab|Enter|Space)$/.test(e.code)) e.stopImmediatePropagation(); else if (e.code !== 'Tab') e.stopPropagation();
  }, true);
  return pick;
}
