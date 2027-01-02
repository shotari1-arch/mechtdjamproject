// ui/training.js - the training fight on screen: the freeze frames with their spotlight, the task, and the summary. Reads
// state.training (sim/training.js); the texts come from data/training.js. commands: { leave(), fight() }.
import { TRAINING } from '../data/training.js';
import { closeCard } from '../sim/training.js';
import { middle } from '../sim/parts.js';
import { placeOf } from '../sim/mechHurt.js';

const KEYS = { fire: 'left mouse', second: 'right mouse', dash: 'Shift', strike: 'G', skill: 'V' }, BUTTONS = { fire: 'Left', second: 'Right', dash: 'Dash', strike: 'Strike', skill: 'Skill' };
// A freeze frame that asks for an action is closed by the action itself as well.
const ACTIONS = { telegraph: ['ShiftLeft', 'ShiftRight', 'KeyF'], strike: ['KeyG', 'KeyL'] };

export function createTraining(getState, toScreen, commands) {
  const make = (tag, name, parent, text = '') => { const e = document.createElement(tag); e.className = name; e.textContent = text; parent.append(e); return e; };
  const root = make('div', 'training-view hidden', document.body), light = make('div', 'spotlight', root), task = make('div', 'task', root), card = make('section', 'freeze', root);
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-live', 'polite');
  const count = make('small', '', card), title = make('h2', '', card), text = make('p', '', card), row = make('div', 'choices', card), go = make('button', '', row), other = make('button', '', row), skip = make('button', 'skip', root);
  const key = (b, k, label) => { b.replaceChildren(); make('kbd', '', b, k); b.append(label); };
  key(skip, 'Esc', 'Skip training');
  const touch = matchMedia('(pointer: coarse)').matches, names = touch ? BUTTONS : KEYS;
  let shown = null, since = 0, line = null;

  // Text with its keys set apart.
  const write = (e, s) => { e.replaceChildren(); for (const bit of s.split(/(\{\w+\})/)) { const k = /^\{(\w+)\}$/.exec(bit); if (k) make('b', '', e, names[k[1]]); else e.append(bit); } };
  const active = () => { const t = getState().training; return t && !root.classList.contains('hidden') ? t : null; };
  const ready = () => performance.now() - since > TRAINING.guard * 1000;
  const close = () => { const t = active(); if (!t || !shown || !ready()) return false; if (t.over) commands.fight(); else closeCard(getState()); return true; };
  go.addEventListener('click', close); other.addEventListener('click', () => commands.leave()); skip.addEventListener('click', () => commands.leave());
  window.addEventListener('keydown', e => { // before the keys of the fight
    const t = active();
    if (!t || e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('picking')) return;
    if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); commands.leave(); return; }
    if (!shown) return;
    if (!e.repeat && t.card && (ACTIONS[t.card.id] || []).includes(e.code) && close()) return; // and it goes on to the fight
    if (/^(Enter|NumpadEnter|Space)$/.test(e.code)) { e.preventDefault(); if (!e.repeat) close(); }
    if (e.code !== 'Tab') e.stopImmediatePropagation();
  }, true);

  // What the card points at: { x, y, r } in CSS pixels.
  function target(state, t, { spot, part, aside }) {
    const e = state.enemies.find(q => q.kind === 'elite'), { mech } = state, edge = toScreen(0, 0), unit = toScreen(1, 0).x - edge.x, on = (x, y, r) => ({ ...toScreen(x, y), r: r * unit });
    if (spot === 'mech' || !e) { if (aside && part) { const p = placeOf(state, part); return on(p.x, p.y, 54); } return on(mech.x, mech.y - mech.h * 0.5, mech.h * 0.72); }
    if (spot === 'pips') return on(e.x, e.y - e.h * 0.62, e.h * 0.95);
    if (spot === 'part') { const p = middle(e, e.parts.find(q => q.id === part)); return on(p.x, p.y, 62); }
    return on(e.x, e.y - e.h * 0.5, e.h * 0.8);
  }

  function open(state, t, c) {
    shown = c; since = performance.now(); card.classList.remove('hidden'); light.classList.toggle('hidden', !c.spot);
    const own = c.aside, number = TRAINING.steps.findIndex(q => q.id === c.id) + 1;
    count.textContent = own ? 'Freeze frame' : number ? `Freeze frame ${number} of ${TRAINING.steps.length}` : '';
    title.textContent = c.title; write(text, c.text.replace('{lost}', (TRAINING.loss[c.part] || ['', ''])[own ? 1 : 0]));
    const words = ACTIONS[c.id] && !touch ? names[c.id === 'telegraph' ? 'dash' : 'strike'] : 'Enter';
    key(go, words, c.id === 'end' ? 'Start a run' : ACTIONS[c.id] && !touch ? 'Do it' : 'Continue'); other.classList.toggle('hidden', c.id !== 'end'); other.textContent = 'Choose a Core'; skip.classList.toggle('hidden', c.id === 'end');
    let low = true;
    if (c.spot) {
      const q = target(state, t, c), w = window.innerWidth, h = window.innerHeight;
      Object.assign(light.style, { left: q.x - q.r + 'px', top: q.y - q.r + 'px', width: 2 * q.r + 'px', height: 2 * q.r + 'px' });
      const wide = card.offsetWidth, tall = card.offsetHeight, right = q.x + q.r + 24 + wide < w, left = q.x - q.r - 24 - wide > 0; // beside what it is about, else at the top
      low = !(right || left);
      if (!low) Object.assign(card.style, { left: (right && (q.x > w / 2 || !left) ? q.x + q.r + 24 : left ? q.x - q.r - 24 - wide : q.x + q.r + 24) + 'px', top: Math.max(14, Math.min(h - tall - 14, q.y - tall * 0.6)) + 'px', transform: 'none' });
    }
    if (low) Object.assign(card.style, { left: '50%', top: c.spot ? '14px' : '30%', transform: 'translateX(-50%)' });
    go.focus({ preventScroll: true });
  }

  return function update() {
    const state = getState(), t = state.training, on = !!t && !document.body.classList.contains('picking');
    root.classList.toggle('hidden', !on); document.body.classList.toggle('training', on);
    if (!on) { shown = null; line = null; return; }
    const c = t.over ? (shown && shown.id === 'end' ? shown : { id: 'end', ...TRAINING.end }) : t.card;
    root.classList.toggle('frozen', !!c);
    if (c && c !== shown) open(state, t, c);
    if (!c) { shown = null; card.classList.add('hidden'); light.classList.add('hidden'); }
    const step = TRAINING.steps[t.step], say = c || !step ? '' : t.task ? step.task + (t.task === 'strike' ? ` (${t.count}/${TRAINING.blows})` : '') : step.lead || '';
    if (say !== line) { line = say; write(task, say); task.classList.toggle('hidden', !say); }
  };
}
