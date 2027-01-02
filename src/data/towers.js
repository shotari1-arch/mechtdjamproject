// data/towers.js - the floating towers: where they can stand, what they do and what they cost. Lengths in street pixels,
// times in seconds, prices in scrap. Pure data, no imports.
//
// How the numbers belong together (docs/DESIGN.md, section 6):
//   a raider with 30 HP walks 62 px/s, so it stays 2 * reach / 62 s above the reach of a tower;
//   the first level of the gun kills one raider while it crosses, and little more;
//   every level adds as much effect for its price as another tower would, so both ways of spending are right.

// The places, over the gaps between the houses: no rubble reaches them and the mech walks below. y: above the street.
export const PADS = [
  { x: 338, y: 236, name: 'Gate' }, { x: 644, y: 246, name: 'Yard' }, { x: 938, y: 240, name: 'Corner' }, { x: 1204, y: 250, name: 'Market' },
  { x: 1526, y: 240, name: 'Arcade' }, { x: 1806, y: 246, name: 'Crossing' }, { x: 2128, y: 238, name: 'Front' },
];

// price: of each level on top of the one before. levels: what the tower does at each of them.
// text: for the hangar, with the numbers of the level in braces.
export const TOWERS = {
  gun: {
    name: 'Sentry', role: 'Raiders', price: [100, 70, 130], by: 'bullet',
    text: '{dps} damage per second on one target, {reach} px to each side',
    levels: [{ damage: 2, interval: 0.4, reach: 230 }, { damage: 2.6, interval: 0.29, reach: 240 }, { damage: 3.3, interval: 0.22, reach: 250 }],
  },
  arc: {
    name: 'Arc coil', role: 'Crowds', price: [120, 84, 156], by: 'plasma',
    text: '{damage} damage to {targets} targets every {interval} s, they move at {slowShare}% for {hold} s, {reach} px to each side',
    levels: [
      { damage: 8, interval: 1.8, reach: 150, targets: 3, jump: 130, slow: 0.5, hold: 1.2 },
      { damage: 11, interval: 1.6, reach: 160, targets: 4, jump: 130, slow: 0.45, hold: 1.4 },
      { damage: 15, interval: 1.4, reach: 170, targets: 5, jump: 140, slow: 0.4, hold: 1.6 },
    ],
  },
  relay: {
    name: 'Relay', role: 'Your mech', price: [80, 56, 104],
    text: 'Your shields come back {calm} times as fast and your energy by {energy} per second, {reach} px to each side',
    levels: [{ reach: 230, calm: 2, energy: 14 }, { reach: 260, calm: 2.6, energy: 20 }, { reach: 290, calm: 3.2, energy: 26 }],
  },
};
export const TOWER_RULES = {
  refund: 0.7,      // share of everything spent on a tower that selling it returns
  eliteShare: 0.5,  // of the damage of a tower that an elite takes: those are for the mech
};

// The energy line: a held key ties the mech to a tower and hauls it there. Let go, and it keeps its speed.
export const LINE = {
  range: 470,       // from the middle of the mech to the tower
  cost: 12,         // energy to fasten it
  hold: 5,          // energy per second while it holds
  speed: 900,       // the haul [px/s]
  grip: 9,          // how fast the mech takes up that speed [1/s]
  ease: 5.5,        // it slows down toward the end: speed per pixel left [1/s]
  hang: 48,         // the head of the mech hangs this far below the middle of the tower
  ahead: 64,        // a wall this close ahead: first over it
  cone: 0.5,        // cosine: the tower lies this close to the aim, or it is the wrong one
};
