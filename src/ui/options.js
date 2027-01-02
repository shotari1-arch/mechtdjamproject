// ui/options.js - the options over the picture. The game stands still behind them. What can be set: data/options.js. The
// choices are kept in this browser; where that is not allowed they last until the page is closed.
import { DEFAULTS, OPTIONS } from '../data/options.js';

const KEY = 'mech-options';

// text: what was stored, or null. Anything that is no longer a choice falls back to its default.
export function readOptions(text) {
  let stored = null;
  try { stored = JSON.parse(text); } catch { /* broken: the defaults */ }
  return Object.fromEntries(OPTIONS.map(({ id, choices }) => [id, choices.some(([v]) => v === stored?.[id]) ? stored[id] : DEFAULTS[id]]));
}
const load = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const save = values => { try { localStorage.setItem(KEY, JSON.stringify(values)); } catch { /* not allowed here */ } };

// onShow: before the fight stops. Returns { open, values, show() }; values changes in place.
export function createOptions(onShow) {
  const root = document.getElementById('options'), options = { open: false, values: readOptions(load()), show }, { values } = options;
  const make = (tag, text, parent, name = '') => { const e = document.createElement(tag); e.textContent = text; e.className = name; parent.append(e); return e; };
  const box = make('section', '', root), marks = [];
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Options');
  make('h1', 'Options', box);
  for (const { id, title, text, choices } of OPTIONS) {
    const row = make('div', '', box, 'option'), words = make('div', '', row), set = make('div', '', row, 'choices');
    make('h2', title, words); make('p', text, words); set.setAttribute('role', 'group'); set.setAttribute('aria-label', title);
    for (const [value, label] of choices) {
      const b = make('button', label, set);
      b.addEventListener('click', () => { values[id] = value; save(values); mark(); });
      marks.push(() => { b.setAttribute('aria-pressed', values[id] === value); b.disabled = id !== 'killCam' && values.killCam === 'off'; });
    }
  }
  const back = make('button', '', box, 'back'); make('kbd', 'Esc', back); back.append('Back to the fight');
  back.addEventListener('click', hide);
  function mark() { for (const m of marks) m(); }
  function show() { onShow(); options.open = true; mark(); root.classList.remove('hidden'); back.focus(); }
  function hide() { options.open = false; root.classList.add('hidden'); document.activeElement?.blur(); }
  window.addEventListener('keydown', e => { // before the keys of the fight
    if (!options.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(Escape|KeyO)$/.test(e.code)) { e.preventDefault(); hide(); }
    if (!/^(Tab|Enter|Space)$/.test(e.code)) e.stopImmediatePropagation(); else if (e.code !== 'Tab') e.stopPropagation();
  }, true);
  return options;
}
