// state.js - game state factory and phase enum.
// All sim/ logic operates on this object; render/ and ui/ only read it.
export const PHASES = Object.freeze({
  TITLE: 'TITLE',
  INTEL: 'INTEL',
  GARAGE: 'GARAGE',
  COMBAT: 'COMBAT',
  END: 'END',
});

export function createState() {
  return {
    phase: PHASES.TITLE,
    events: [], // events for render/audio, e.g. { type: 'CLASH', x, y }, { type: 'COLLAPSE', cellsCount }
    hitStop: 0,
    camera: { x: 0, y: 0, zoom: 1, zoomTarget: 1, shake: 0 },
  };
}
