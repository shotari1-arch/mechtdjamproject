// data/towerFigures.js - how the towers, the free places and the carrier are put together. Lengths in game pixels from the middle.
// body, barrel: the picture of every level (data/placeholders.js); breech: what the barrel turns around. tip: where its shots leave it,
// from the breech or below the middle. line: where the energy line holds on. jets: [x, y, length, width] of the flames that hold it up.
export const TOWER_FIGURES = {
  gun: { body: ['tower-gun-1', 'tower-gun-2', 'tower-gun-3'], barrel: ['tower-gun-barrel-1', 'tower-gun-barrel-2', 'tower-gun-barrel-3'], breech: [0, 18], jets: [[-29, 11, 15, 3], [29, 11, 15, 3]], tip: 38, line: 26 },
  arc: { body: ['tower-arc-1', 'tower-arc-2', 'tower-arc-3'], jets: [[-27, 16, 13, 3], [27, 16, 13, 3]], tip: 40, line: 42 },
  relay: { body: ['tower-relay-1', 'tower-relay-2', 'tower-relay-3'], jets: [[-5, 27, 14, 3], [5, 27, 14, 3]], tip: 0, line: 27 },
  free: { body: ['tower-free'], jets: [[0, 7, 8, 2]] }, // a place without a tower: a small beacon
  carrier: { body: ['carrier'], jets: [[-44, 30, 26, 5], [38, 30, 26, 5]] },
};
// seconds: of a tracer, of a bolt, of a word that rises from a wreck.
export const TOWER_LOOKS = { tracer: 0.07, bolt: 0.2, note: 1.1, sway: 2.2, bolts: ['#2f86c4', '#84e1ed', '#ffffff'], tracers: ['#e46b26', '#ffd76a'], scrap: '#ffd76a' };
