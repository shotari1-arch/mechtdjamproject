// state.js - game state factory and phase enum.
// All sim/ logic operates on this object; render/ and ui/ only read it.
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
    jumpPressed: false, dashPressed: false, hoverPressed: false, restartPressed: false,
    fireL: false, fireR: false,
    mouseX: 0, mouseY: 0, mouseWorldX: 0, mouseWorldY: 0,
  };
}

const HELD = ['left', 'right', 'up', 'down', 'fireL', 'fireR'];
const PRESSED = ['jumpPressed', 'dashPressed', 'hoverPressed', 'restartPressed'];

// Focus loss: key-up events will not arrive, so let go of everything.
export function releaseHeldInput(input) {
  for (const k of HELD) input[k] = false;
  for (const k of PRESSED) input[k] = false;
}

// A restart passes the previous input: held keys and the mouse carry over, presses do not.
export function createState(previousInput = null) {
  const input = Object.assign(createInput(), previousInput);
  for (const k of PRESSED) input[k] = false;

  return {
    phase: PHASES.TITLE,
    time: 0,
    events: [], // events for render/audio, e.g. { type: 'CLASH', x, y }, { type: 'COLLAPSE', cellsCount }
    hitStop: 0,
    defeat: false,
    kills: 0,
    camera: { x: 0, y: 0, lift: 0, zoom: 1, zoomTarget: 1, shake: 0, zoomTimer: 0 },
    input,
    mech: null,        // created by sim/mech.js spawnMech()
    grid: null,        // created by sim/buildings.js buildStreet()
    enemies: [],
    projectiles: [],   // pooled by sim/combat.js initProjectiles()
    debris: [],        // FallingDebris from sim/buildings.js
    decals: [],        // settled debris, visual only
    pendingBooms: [],  // scheduled EXPLOSIVE detonations { col, row, t }
    director: { fodderTimer: 0, eliteTimer: 9, fodderAlive: 0 },
  };
}
