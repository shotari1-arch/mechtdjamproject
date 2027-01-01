// main.js - main loop (rAF + FIXED_DT), input (keyboard + mouse), bridge to the UI.
// Contract: sim/ never touches DOM or Canvas; render/ and ui/ only read state and state.events.
import { createState, PHASES } from './state.js';
import { buildStreet, updateBuildings } from './sim/buildings.js';
import { spawnMech, updateMech, SLOT_KEYS } from './sim/mech.js';
import { spawnInitial, updateEnemies } from './sim/enemies.js';
import { initProjectiles, updateCombat } from './sim/combat.js';
import { createRenderer } from './render/renderer.js';
import { unlockAudio, handleAudioEvent } from './render/audio.js';

export const FIXED_DT = 1 / 60;
export const MAX_DT = 0.05;

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);

let state = null;
function setup() {
  state = createState();
  buildStreet(state);
  spawnMech(state);
  initProjectiles(state);
  spawnInitial(state);
  state.phase = PHASES.COMBAT;
  state.camera.x = state.mech.x;
}
setup();

// --- Input: written into state.input; the sim never touches the DOM. ---
const KEYMAP = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
};
window.addEventListener('keydown', (e) => {
  unlockAudio();
  if (KEYMAP[e.code]) {
    state.input[KEYMAP[e.code]] = true;
    if (e.code === 'KeyW' && !e.repeat) state.input.jumpPressed = true;
    if (e.code.startsWith('Arrow')) e.preventDefault();
  }
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') && !e.repeat) {
    state.input.dashPressed = true;
    if (e.code === 'Space') e.preventDefault();
  }
  if (e.code === 'KeyR' && !e.repeat) state.input.restartPressed = true;
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) state.input[KEYMAP[e.code]] = false;
});
window.addEventListener('mousemove', (e) => {
  state.input.mouseX = e.clientX;
  state.input.mouseY = e.clientY;
});
window.addEventListener('mousedown', (e) => {
  unlockAudio();
  if (e.button === 0) state.input.fireL = true;
  if (e.button === 2) state.input.fireR = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) state.input.fireL = false;
  if (e.button === 2) state.input.fireR = false;
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('blur', () => {
  state.input.fireL = false;
  state.input.fireR = false;
});

// --- HUD: slot bars + kill counter, updated only when values change. ---
const hudFills = {};
for (const k of SLOT_KEYS) hudFills[k] = document.getElementById('slot-' + k);
const hudKills = document.getElementById('kills-value');
const hudEnergy = document.getElementById('energy-fill');
const hudPrev = { kills: -1, energy: -1 };
function updateHUD() {
  const mech = state.mech;
  if (!mech) return;
  for (const k of SLOT_KEYS) {
    const s = mech.slots[k];
    const pct = Math.round((s.hp / s.maxHp) * 100);
    if (hudPrev[k] !== pct) {
      hudPrev[k] = pct;
      const el = hudFills[k];
      if (el) {
        el.style.width = pct + '%';
        el.style.background = s.broken ? '#ff5a4e' : pct > 50 ? '#7dd069' : pct > 25 ? '#ffb347' : '#ff5a4e';
      }
    }
  }
  const energyPct = Math.round(mech.energy);
  if (hudPrev.energy !== energyPct) {
    hudPrev.energy = energyPct;
    if (hudEnergy) hudEnergy.style.width = energyPct + '%';
  }
  if (hudPrev.kills !== state.kills) {
    hudPrev.kills = state.kills;
    if (hudKills) hudKills.textContent = String(state.kills);
  }
}

// --- Fixed-step loop. Hit-stop freezes the sim but not rendering. ---
function step(dt) {
  state.time += dt;
  updateMech(state, dt);
  updateEnemies(state, dt);
  updateCombat(state, dt);
  updateBuildings(state, dt);
}

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let rdt = (now - last) / 1000;
  last = now;
  if (rdt > MAX_DT) rdt = MAX_DT;

  if (state.input.restartPressed) {
    setup();
  } else if (state.hitStop > 0) {
    state.hitStop -= rdt;
    acc = 0;
  } else {
    const w = renderer.screenToWorld(state.input.mouseX, state.input.mouseY);
    state.input.mouseWorldX = w.x;
    state.input.mouseWorldY = w.y;
    acc += rdt;
    let steps = 0;
    while (acc >= FIXED_DT && steps < 5) {
      step(FIXED_DT);
      acc -= FIXED_DT;
      steps++;
    }
    if (steps === 5) acc = 0;
    // Edge-triggered inputs are consumed by the first step that ran.
    if (steps > 0) {
      state.input.jumpPressed = false;
      state.input.dashPressed = false;
    }
  }

  for (const ev of state.events) handleAudioEvent(ev);
  renderer.render(state, state.events, rdt);
  state.events.length = 0;
  updateHUD();
}
requestAnimationFrame(frame);
