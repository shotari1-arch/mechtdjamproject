// data/towerFigures.js - how the towers, the free places and the carrier look: painted pieces of the machines, put together
// like the drones (data/weaponFigures.js). Each piece: its picture, size, place of its middle (of a gun: its breech) from the middle [game px], turn [rad], flip: mirrored,
// aims: it follows the target, level: from this level on (0 is the first). jets: [x, y, length, width] of the flames that hold it up.
export const TOWER_FIGURES = {
  gun: {
    pieces: [
      { id: 'hand-drum', size: 0.95, at: [0, 20], aims: true },
      { id: 'hand-minigun', size: 0.8, at: [-16, 17], aims: true, level: 1 },
      { id: 'duelist/pack:wing1', size: 0.9, at: [-34, -12], turn: 0.5, level: 2 }, { id: 'duelist/pack:wing1', size: 0.9, at: [34, -12], turn: 0.5, flip: true, level: 2 },
      { id: 'incendiary/pack:pack', size: 0.72, at: [0, -4], turn: -0.17 },
    ],
    jets: [[-31, 17, 15, 3], [31, 15, 15, 3]], tip: 26, line: 22,
  },
  arc: {
    pieces: [
      { id: 'hand-vortex', size: 0.8, at: [0, 26], turn: -Math.PI / 2 },
      { id: 'jump/pack:pod0', size: 0.6, at: [-31, -4], turn: 0, level: 1 }, { id: 'jump/pack:pod0', size: 0.6, at: [31, -4], turn: 0, flip: true, level: 1 },
      { id: 'carrier/pack:pod0', size: 0.8, at: [0, -32], turn: 0, level: 2 },
      { id: 'turbine/torso:torso', size: 0.72, at: [0, -2], turn: 0 },
    ],
    jets: [[-22, 22, 13, 3], [22, 22, 13, 3]], tip: 40, line: 40,
  },
  relay: {
    pieces: [
      { id: 'duelist/pack:cloak1', size: 0.62, at: [-25, 4], turn: 0, level: 1 }, { id: 'duelist/pack:cloak1', size: 0.62, at: [25, 4], turn: 0, flip: true, level: 1 },
      { id: 'duelist/pack:wing0', size: 0.62, at: [-27, -14], turn: -0.5, level: 2 }, { id: 'duelist/pack:wing0', size: 0.62, at: [27, -14], turn: -0.5, flip: true, level: 2 },
      { id: 'jump/pack:pod1', size: 0.7, at: [-14, 0], turn: 0 }, { id: 'jump/pack:pod1', size: 0.7, at: [14, 0], turn: 0, flip: true },
      { id: 'carrier/pack:pod1', size: 0.9, at: [0, -6], turn: 0 },
    ],
    jets: [[-14, 20, 14, 3], [14, 20, 14, 3]], tip: 0, line: 22,
  },
  // A place without a tower: a small beacon.
  free: { pieces: [{ id: 'hand-pod', size: 0.8, at: [0, 0], turn: 0 }], jets: [[0, 7, 8, 2]] },
  carrier: {
    pieces: [
      { id: 'duelist/pack:wing0', size: 1.25, at: [-34, -20], turn: 0.35 },
      { id: 'hand-vortex', size: 0.85, at: [-44, 12], turn: -Math.PI / 2 }, { id: 'hand-vortex', size: 0.85, at: [40, 12], turn: -Math.PI / 2 },
      { id: 'gunslinger/pack:pack', size: 1.9, at: [0, 0], turn: 0 },
      { id: 'carrier/head:head', size: 1.25, at: [58, 2], turn: -0.9 },
    ],
    jets: [[-44, 26, 26, 5], [40, 26, 26, 5]],
  },
};
// seconds: of a tracer, of a bolt, of a word that rises from a wreck.
export const TOWER_LOOKS = { tracer: 0.07, bolt: 0.2, note: 1.1, sway: 2.2, bolts: ['#2f86c4', '#84e1ed', '#ffffff'], tracers: ['#e46b26', '#ffd76a'], scrap: '#ffd76a' };
