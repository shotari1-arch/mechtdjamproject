// ui/input.js - keyboard, mouse and touch. Writes orders into state.input and runs view commands.
import { releaseHeldInput } from '../state.js';
import { unlockAudio } from '../render/audio.js';

const HELD = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', Space: 'up',
  KeyS: 'down', ArrowDown: 'down', KeyJ: 'fireL', KeyK: 'fireR', KeyQ: 'line',
};
// Dash has a second key and the side mouse buttons: pressing Shift five times opens a dialog on Windows.
const PRESSED = { ShiftLeft: 'dashPressed', ShiftRight: 'dashPressed', KeyF: 'dashPressed', KeyE: 'hoverPressed', KeyQ: 'linePressed', KeyB: 'callPressed', KeyX: 'ammoPressed', KeyV: 'skillPressed', KeyG: 'strikePressed', KeyL: 'strikePressed', KeyR: 'restartPressed', KeyJ: 'fireLPressed', KeyK: 'fireRPressed' };
const TOUCH_AIM = 1.2; // [s] a tap keeps its target this long after the finger leaves

// getState: the running state (it changes on a restart). commands: { code: fn } for the view.
export function createInput(canvas, getState, commands) {
  const pointer = { x: 0, y: 0, mouse: false, tap: 0, spot: null, down: false, autoAim: matchMedia('(pointer: coarse)').matches };
  const input = () => getState().input, held = new Set();
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    unlockAudio();
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    held.add(e.code);
    if (HELD[e.code]) input()[HELD[e.code]] = true;
    if (e.repeat) return;
    if (PRESSED[e.code]) input()[PRESSED[e.code]] = true;
    if (commands[e.code]) commands[e.code]();
  });
  window.addEventListener('keyup', e => { // W and the up arrow drive the same order: release it with the last key
    held.delete(e.code);
    const order = HELD[e.code];
    if (order && ![...held].some(k => HELD[k] === order)) input()[order] = false;
  });
  window.addEventListener('blur', () => { held.clear(); pointer.down = false; releaseHeldInput(input()); });

  // Touch uses pointer events; the mouse uses mouse events, which report every button even while another is held.
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') pointer.mouse = true;
    else if (!pointer.down) return;
    else markTap();
    pointer.x = e.clientX; pointer.y = e.clientY;
  });
  const markTap = () => { pointer.tap = TOUCH_AIM; pointer.spot = null; };
  const press = key => { input()[key] = input()[key + 'Pressed'] = true; };
  canvas.addEventListener('pointerdown', e => {
    unlockAudio(); pointer.x = e.clientX; pointer.y = e.clientY;
    if (e.pointerType === 'mouse') return;
    pointer.down = true; markTap(); press('fireL');
  });
  for (const end of ['pointerup', 'pointercancel']) {
    window.addEventListener(end, e => { if (e.pointerType !== 'mouse' && pointer.down) { pointer.down = false; input().fireL = false; } });
  }
  const BUTTONS = ['fireL', null, 'fireR'];
  canvas.addEventListener('mousedown', e => {
    if (!pointer.mouse) return; // a tap also sends mouse events
    pointer.x = e.clientX; pointer.y = e.clientY;
    if (e.button > 2) { e.preventDefault(); input().dashPressed = true; } else if (e.button === 1) { e.preventDefault(); input().skillPressed = true; } else if (BUTTONS[e.button]) press(BUTTONS[e.button]);
  });
  window.addEventListener('mouseup', e => {
    if (e.button > 2) e.preventDefault(); // no step back in the history
    else if (BUTTONS[e.button]) input()[BUTTONS[e.button]] = false;
  });
  window.addEventListener('contextmenu', e => e.preventDefault());

  for (const b of document.querySelectorAll('[data-touch]')) { // on-screen buttons
    const k = b.dataset.touch, order = { dash: 'dashPressed', hover: 'hoverPressed', skill: 'skillPressed', strike: 'strikePressed', ammo: 'ammoPressed', call: 'callPressed' }[k];
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); unlockAudio();
      if (order) { input()[order] = true; return; }
      input()[k] = true;
      if (k === 'line' || k.startsWith('fire')) input()[k + 'Pressed'] = true;
    });
    if (!order) for (const end of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(end, () => { input()[k] = false; });
  }
  for (const b of document.querySelectorAll('[data-key]')) {
    b.addEventListener('click', () => { const k = b.dataset.key; if (commands[k]) commands[k](); else input()[PRESSED[k]] = true; b.blur(); });
  }
  return pointer;
}

// Where the mech aims: the cursor, a recent tap, or - with auto aim - the closest elite, then the closest enemy.
export function aimPoint(pointer, state, toWorld, dt) {
  if (pointer.tap > 0 && !pointer.down) pointer.tap -= dt;
  if (pointer.tap > 0) return pointer.spot || (pointer.spot = toWorld(pointer.x, pointer.y)); // a tap marks a place in the street
  if (pointer.mouse && !pointer.autoAim) return toWorld(pointer.x, pointer.y);
  if (state.training && state.training.mark) return state.training.mark;
  const mech = state.mech, near = e => Math.abs(e.x - mech.x) + (e.kind === 'elite' ? 0 : 1e5);
  const e = state.enemies.reduce((a, b) => (!a || near(b) < near(a) ? b : a), null);
  return e ? { x: e.x, y: e.y - e.h / 2 } : { x: mech.x + mech.facing * 400, y: mech.y - mech.h * 0.6 };
}
