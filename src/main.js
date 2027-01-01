// main.js - wires the simulation (loop.js) to the renderer, the input and the HUD.
// Contract: sim/ never touches DOM or Canvas; render/ and ui/ only read state and state.events.
import { createState, PHASES } from './state.js';
import { FIXED_DT, MAX_DT, advance } from './loop.js';
import { PRESETS } from './data/kits.js';
import { buildStreet } from './sim/buildings.js';
import { FIRST_CORE } from './data/cores.js';
import { changeFrame, mountWeapon, spawnMech } from './sim/mech.js';
import { spawnInitial } from './sim/enemies.js';
import { initProjectiles } from './sim/projectiles.js';
import { createRenderer } from './render/renderer.js';
import { loadPartImages } from './render/pixel/partImages.js';
import { FONT } from './render/pixel/draw.js';
import { warmSprites } from './render/pixel/sprites.js';
import { BLAST_POOLS } from './render/lights.js';
import { handleAudioEvent } from './render/audio.js';
import { aimPoint, createInput } from './ui/input.js';
import { createHud } from './ui/hud.js';
import { createCorePick } from './ui/corePick.js';
import { createWorkshopUi } from './ui/workshop.js';

const canvas = document.getElementById('game');
await Promise.all([loadPartImages(), document.fonts.load(FONT).catch(() => {})]);
warmSprites(BLAST_POOLS);

const renderer = createRenderer(canvas);
let state = null, loadout = { core: FIRST_CORE };
function setup() {
  const frame = state ? state.mech.frame : PRESETS.medium; // a restart keeps the build, the Core, held keys and the mouse
  state = createState(state ? state.input : null);
  buildStreet(state);
  spawnMech(state, frame, loadout);
  initProjectiles(state);
  spawnInitial(state);
  state.phase = PHASES.COMBAT;
  renderer.reset(state);
}
setup();

const pick = createCorePick(core => { loadout = { core }; setup(); bench.refresh(); });
const hud = createHud(), bench = createWorkshopUi(renderer, () => state, {
  changeCore: () => pick.show(loadout.core), // another Core is another run
  mount: id => { loadout = { ...loadout, leftArm: id }; mountWeapon(state.mech, id); },
});
const pointer = createInput(canvas, () => state, {
  KeyC: bench.toggle,
  KeyZ: renderer.nextZoom,
  KeyH: () => document.getElementById('help').classList.toggle('hidden'),
  KeyT: () => { pointer.autoAim = !pointer.autoAim; showToggles(); },
  KeyB: () => { renderer.look.skeleton = !renderer.look.skeleton; showToggles(); },
  Digit1: () => bench.setFrame(PRESETS.light),
  Digit2: () => bench.setFrame(PRESETS.medium),
  Digit3: () => bench.setFrame(PRESETS.heavy),
});
function showToggles() {
  for (const [key, on] of [['KeyT', pointer.autoAim], ['KeyB', renderer.look.skeleton]]) document.querySelector(`[data-key="${key}"]`).setAttribute('aria-pressed', on);
}
showToggles();
pick.show(loadout.core);

// --- Main loop. Hit-stop freezes the sim but not rendering; the workshop pauses the game. ---
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(MAX_DT, (now - last) / 1000);
  last = now;
  if (state.input.restartPressed) { setup(); bench.refresh(); }
  if (pick.open) acc = 0;
  else if (renderer.workshop.open) {
    renderer.workshop.mouse = pointer.mouse || pointer.down ? pointer : null;
    renderer.workshop.range.fire = state.input.fireL;
    if (state.input.frame) { changeFrame(state, state.input.frame); state.input.frame = null; } // parts are swapped at once
  } else if (state.hitStop > 0) {
    state.hitStop -= dt; acc = 0;
  } else {
    const aim = aimPoint(pointer, state, renderer.screenToWorld, dt);
    state.input.mouseWorldX = aim.x; state.input.mouseWorldY = aim.y;
    acc = advance(state, acc + dt);
  }
  for (const ev of state.events) handleAudioEvent(ev);
  renderer.render(state, state.events, dt, acc / FIXED_DT);
  state.events.length = 0;
  hud(state);
}
requestAnimationFrame(frame);
