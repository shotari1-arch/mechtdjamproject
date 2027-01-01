// ui/input.js - keyboard, mouse and touch. Writes orders into state.input and runs view commands.
import { releaseHeldInput } from '../state.js';
import { unlockAudio } from '../render/audio.js';

const HELD = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', Space: 'up',
  KeyS: 'down', ArrowDown: 'down', KeyJ: 'fireL', KeyK: 'fireR',
};
const PRESSED = { ShiftLeft: 'dashPressed', ShiftRight: 'dashPressed', KeyE: 'hoverPressed', KeyQ: 'hoverPressed', KeyR: 'restartPressed', KeyJ: 'fireLPressed', KeyK: 'fireRPressed' };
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

  const move = e => { pointer.x = e.clientX; pointer.y = e.clientY; if (e.pointerType === 'mouse') pointer.mouse = true; else { pointer.tap = TOUCH_AIM; pointer.spot = null; } };
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || pointer.down) move(e); });
  canvas.addEventListener('pointerdown', e => {
    unlockAudio(); move(e); pointer.down = true;
    const key = e.button === 2 ? 'fireR' : 'fireL';
    input()[key] = input()[key + 'Pressed'] = true;
  });
  window.addEventListener('pointerup', e => { pointer.down = false; input()[e.button === 2 ? 'fireR' : 'fireL'] = false; });
  window.addEventListener('contextmenu', e => e.preventDefault());

  for (const b of document.querySelectorAll('[data-touch]')) { // on-screen buttons
    const k = b.dataset.touch, press = { dash: 'dashPressed', hover: 'hoverPressed' }[k];
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); unlockAudio();
      if (press) { input()[press] = true; return; }
      input()[k] = true;
      if (k.startsWith('fire')) input()[k + 'Pressed'] = true;
    });
    if (!press) for (const end of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(end, () => { input()[k] = false; });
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
  const mech = state.mech, near = e => Math.abs(e.x - mech.x) + (e.kind === 'elite' ? 0 : 1e5);
  const e = state.enemies.reduce((a, b) => (!a || near(b) < near(a) ? b : a), null);
  return e ? { x: e.x, y: e.y - e.h / 2 } : { x: mech.x + mech.facing * 400, y: mech.y - mech.h * 0.6 };
}
