// data/eliteFigures.js - the elites as pictures: machines put together from the painted parts of data/rigs.js and
// data/figures/weapons.js, smaller than the mech and on the same legs. Pure data, no imports.
//   frame   whose legs, torso and arms it has      scale   its size, 1 = that of the mech      stride  length of two steps [px of the mech]
//   without parts of those machines it does not have
//   add     pieces of its own: id of the picture, key (group:part), on: the part it is drawn after ('' = behind everything), grow: times
//           its size, tip: how far it reaches past its grip [px of its picture], at: [x, y] from that part, not from the hand
//   owns    which parts of its machine belong to which part of the enemy (data/enemies.js); the first one that fits
//   aims    a gun for an arm: the part that is held, the piece that fires          mount   a gun on its back: its piece and what carries it
export const ELITE_FIGURES = {
  mauler: { // a brute with one huge fist and one long claw
    frame: { legs: 'turbine', torso: 'gunslinger', arms: 'jump' }, scale: 0.68, stride: 118, without: ['torso:pad1'],
    add: [{ id: 'hand-gauntlet', key: 'arm0:maul', on: 'arm0:forearm', grow: 1.55 }],
    owns: { leftArm: /^(arm0|torso:pad0)/, rightArm: /^arm1/, leftLeg: /^leg0/, rightLeg: /^leg1/, head: /^head/, chest: /./ },
  },
  gunner: { // a light body on legs that bend backwards, built around two guns
    frame: { legs: 'grasshopper', torso: 'carrier', arms: 'gunslinger' }, scale: 0.68, stride: 124, without: ['pack:pod0', 'pack:pod1', 'arm1:shoulder', 'arm1:forearm'],
    add: [
      { id: 'hand-minigun', key: 'arm0:barrels', on: 'arm0:forearm', tip: 44 },
      { id: 'gunslinger/torso:pad1', key: 'arm1:mount', on: '', grow: 1.1 }, { id: 'hand-vortex', key: 'arm1:cannon', on: 'arm1:mount', grow: 1.1, tip: 31 },
    ],
    owns: { leftArm: /^arm0/, rightArm: /^arm1/, leftLeg: /^leg0/, rightLeg: /^leg1/, head: /^head/, chest: /./ },
    guns: { leftArm: 'arm0:barrels', rightArm: 'arm1:cannon' },
  },
};
// How an elite strikes, for each state of its attack: angle of the arm [rad, up is negative], lean of the trunk, twist of the
// shoulders, sink of the hips and width of the feet [px]. up: wound up, down: at the end of the blow.
export const ELITE_BLOWS = {
  leftArm: { up: { angle: -2.3, lean: -0.3, twist: -10, sink: 3, wide: 6, reach: -0.1 }, down: { angle: 0.75, lean: 0.46, twist: 12, sink: 13, wide: 24, reach: 0.25 } },
  rightArm: { up: { angle: -1.9, lean: -0.16, twist: 11, sink: 3, wide: 6, reach: -0.2 }, down: { angle: 0.5, lean: 0.4, twist: -12, sink: 10, wide: 22, reach: 0.3 } },
  ram: { up: { angle: 0, lean: -0.3, twist: 0, sink: 6, wide: 8, reach: 0 }, down: { angle: 0, lean: 0.6, twist: 0, sink: 10, wide: 26, reach: 0 } },
};
// It falls faster than the mech (FALL in data/gaits.js) and blows up as it lands on its face.
export const ELITE_FALL = { rate: 1.8, blast: 0.86 };
