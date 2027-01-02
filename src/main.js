// main.js - wires the simulation (loop.js) to the renderer, the input and the HUD.
// Contract: sim/ never touches DOM or Canvas; render/ and ui/ only read state and state.events.
import { createState, PHASES, releaseHeldInput } from './state.js';
import { FIXED_DT, MAX_DT, advance } from './loop.js';
import { comingKill } from './sim/foresight.js';
import { buildStreet } from './sim/buildings.js';
import { FIRST_CORE } from './data/cores.js';
import { KILL_CAM } from './data/tuning.js';
import { mountWeapon } from './sim/arsenal.js';
import { changeFrame, spawnMech } from './sim/mech.js';
import { spawnInitial } from './sim/enemies.js';
import { setupTraining } from './sim/training.js';
import { initProjectiles } from './sim/projectiles.js';
import { createKillCam } from './render/killCam.js';
import { createRenderer } from './render/renderer.js';
import { loadPartImages } from './render/pixel/partImages.js';
import { FONT } from './render/pixel/draw.js';
import { loadStreet } from './render/scene/pictures.js';
import { warmSprites } from './render/pixel/sprites.js';
import { BLAST_POOLS } from './render/lights.js';
import { handleAudioEvent } from './render/audio.js';
import { aimPoint, createInput } from './ui/input.js';
import { createGarage } from './ui/garageUI.js';
import { createCinema } from './ui/cinema.js';
import { createHud } from './ui/hud.js';
import { createCorePick } from './ui/corePick.js';
import { createOptions } from './ui/options.js';
import { createTraining } from './ui/training.js';
import { createWorkshopUi } from './ui/workshop.js';

const canvas = document.getElementById('game');
await Promise.all([loadPartImages(), loadStreet(), document.fonts.load(FONT).catch(() => {})]);
warmSprites(BLAST_POOLS);

const renderer = createRenderer(canvas), options = createOptions(() => releaseHeldInput(state.input)), killCam = createKillCam(options.values); // before other windows: its keys come first
let state = null, loadout = { core: FIRST_CORE }; // frame: a build from the workshop in place of the machine of the Core
function setup(training = false) {
  state = createState(state ? state.input : null); // a restart keeps the build, the Core, held keys and the mouse
  if (training) setupTraining(state, loadout);
  else { buildStreet(state); spawnMech(state, loadout); initProjectiles(state); spawnInitial(state); }
  state.phase = PHASES.COMBAT;
  renderer.reset(state); killCam.reset();
}
setup();

const pick = createCorePick((core, training) => { loadout = { core }; setup(training); bench.refresh(); });
const cinema = createCinema(), hud = createHud(), bench = createWorkshopUi(renderer, () => state, {
  changeCore: () => pick.show(loadout.core), // another Core is another run
  mount: id => { loadout = { ...loadout, leftArm: id }; mountWeapon(state.mech, id); },
});
const garage = createGarage(() => state, renderer.towerPicture, () => releaseHeldInput(state.input));
const pointer = createInput(canvas, () => state, {
  KeyC: () => { if (!state.training) bench.toggle(); },
  KeyZ: renderer.nextZoom,
  KeyO: () => { if (!renderer.workshop.open) options.show(); },
  KeyH: () => document.getElementById('help').classList.toggle('hidden'),
  KeyT: () => { pointer.autoAim = !pointer.autoAim; showToggles(); },
  KeyN: () => { renderer.look.skeleton = !renderer.look.skeleton; showToggles(); },
});
function showToggles() {
  for (const [key, on] of [['KeyT', pointer.autoAim], ['KeyN', renderer.look.skeleton]]) document.querySelector(`[data-key="${key}"]`).setAttribute('aria-pressed', on);
}
showToggles();
const training = createTraining(() => state, renderer.worldToScreen, { leave: () => pick.show(loadout.core), fight: () => { setup(); bench.refresh(); } });
pick.show(loadout.core);

// --- Main loop. Hit-stop freezes the sim but not rendering; the workshop, the hangar and the options pause the game. ---
let last = performance.now(), acc = 0;
const onScreen = e => { const p = renderer.worldToScreen(e.x, e.y - e.h / 2); return p.x > 0 && p.x < window.innerWidth && p.y > 0 && p.y < window.innerHeight; };
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(MAX_DT, (now - last) / 1000);
  last = now;
  if (state.input.restartPressed) { setup(!!state.training); bench.refresh(); }
  const frozen = state.training && (state.training.card || state.training.over); // a freeze frame: nothing moves, not even smoke
  if (pick.open || garage.open || options.open || frozen) acc = 0;
  else if (renderer.workshop.open) {
    renderer.workshop.mouse = pointer.mouse || pointer.down ? pointer : null;
    renderer.workshop.range.fire = state.input.fireL;
    if (state.input.frame) { loadout = { ...loadout, frame: state.input.frame }; changeFrame(state, state.input.frame); state.input.frame = null; } // parts are swapped at once
  } else if (state.hitStop > 0) {
    state.hitStop -= dt; acc = 0;
  } else {
    const aim = aimPoint(pointer, state, renderer.screenToWorld, dt);
    state.input.mouseWorldX = aim.x; state.input.mouseWorldY = aim.y;
    acc = advance(state, acc + dt, killCam.pace);
  }
  for (const ev of state.events) { handleAudioEvent(ev); if (ev.type === 'DOCKED') garage.show(); }
  killCam.watch(state.events, onScreen, () => comingKill(state, KILL_CAM.lead));
  if (!options.open && !frozen) killCam.step(dt);
  renderer.render(state, state.events, frozen || options.open ? 0 : dt, acc / FIXED_DT, killCam);
  state.events.length = 0;
  hud(state); training(); cinema(killCam);
}
requestAnimationFrame(frame);
