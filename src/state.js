// state.js - game state factory and phase enum.
// All sim/ logic operates on this object; render/ and ui/ only read it.
import { DASH } from './data/tuning.js';
import { HANGAR, SCRAP } from './data/economy.js';
import { PADS } from './data/towers.js';

export const PHASES = Object.freeze({
  TITLE: 'TITLE',
  INTEL: 'INTEL',
  GARAGE: 'GARAGE',
  COMBAT: 'COMBAT',
  END: 'END',
});

export function createInput() {
  return {
    left: false, right: false, up: false, down: false,
    dashPressed: false, hoverPressed: false, skillPressed: false, ammoPressed: false, restartPressed: false,
    strikePressed: false, callPressed: false, line: false, linePressed: false, fireL: false, fireR: false, fireLPressed: false, fireRPressed: false,
    frame: null, // a new set of frame parts to mount, see FRAMES in data/kits.js
    mouseX: 0, mouseY: 0, mouseWorldX: 0, mouseWorldY: 0,
  };
}

const HELD = ['left', 'right', 'up', 'down', 'fireL', 'fireR', 'line'];
export const PRESSED = ['dashPressed', 'hoverPressed', 'skillPressed', 'ammoPressed', 'restartPressed', 'strikePressed', 'callPressed', 'linePressed', 'fireLPressed', 'fireRPressed'];

// Focus loss: key-up events will not arrive, so let go of everything.
export function releaseHeldInput(input) {
  for (const k of HELD) input[k] = false;
  for (const k of PRESSED) input[k] = false;
}

// A restart passes the previous input: held keys and the mouse carry over, presses do not.
export function createState(previousInput = null) {
  const input = Object.assign(createInput(), previousInput);
  for (const k of PRESSED) input[k] = false;
  input.frame = null;

  return {
    phase: PHASES.TITLE,
    time: 0,
    events: [], // events for render/audio, e.g. { type: 'CLASH', x, y }, { type: 'COLLAPSE', cellsCount }
    hitStop: 0,
    defeat: false, downFor: 0, // true: the mech is down, 'hangar': the hangar is; downFor: [s] since then
    pace: 1, slow: null, dashStyle: DASH.style, // how fast the world around the mech runs, see sim/slowTime.js
    kills: 0,
    scrap: SCRAP.start, hangar: { hp: HANGAR.hp, max: HANGAR.hp }, threat: 0, // level of the pressure, see sim/enemies.js
    towers: PADS.map(() => null), lineGoal: null, // by place, see sim/towers.js; the one that a line would go to
    carrier: null, carrierWait: 0, // see sim/carrier.js
    input,
    mech: null,        // created by sim/mech.js spawnMech()
    layout: null,      // the buildings as they were, and
    grid: null,        // created by sim/buildings.js buildStreet()
    enemies: [],
    wrecks: [],        // what the dead left, oldest first, see sim/wrecks.js
    training: null,    // the training fight, see sim/training.js
    heard: null,       // the last event the Cores have answered, see sim/cores.js
    drones: [], focus: { enemy: null, t: 0 }, // of a Drone Carrier, see sim/drones.js
    hazards: [],       // what burns on the ground, see sim/hazards.js
    projectiles: [],   // pooled by sim/projectiles.js initProjectiles()
    debris: [],        // FallingDebris from sim/buildings.js
    pendingBooms: [],  // scheduled EXPLOSIVE detonations { col, row, t }
    director: { fodderTimer: 0, eliteTimer: 9, elites: 0 },
  };
}
