// state.js - fabryka stanu gry i enum faz.
// Cala logika sim/ operuje na tym obiekcie; render/ i ui/ go tylko odczytuja.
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
    events: [], // zdarzenia dla render/audio, np. { type: 'CLASH', x, y }, { type: 'COLLAPSE', cellsCount }
    hitStop: 0,
    camera: { x: 0, y: 0, zoom: 1, zoomTarget: 1, shake: 0 },
  };
}
