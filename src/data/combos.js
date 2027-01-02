// data/combos.js - the three blows of every melee weapon. Pure data, no imports.
// The button runs through them; the next one starts as soon as `next` seconds are over, and a pause longer than CHAIN after
// the end of a blow starts over. A pair is [wind-up, strike]; a blow starts from wherever the last one left the arm.
//   time       of the whole blow [s], it cuts between the shares `from` and `to`
//   damage     times the damage of the weapon, cells: times what it does to walls
//   sweep      the angle of the arm from the aim [rad], negative is up; equal ends make a thrust
//   reach      how far the arm is pulled in and pushed out, in arm lengths
//   span       share of the reach of the weapon, 1 unless given
//   step       how far the machine goes with it [street px]; it stops in front of an enemy
//   shove, rise  speed of what it hits, along and up [street px/s]. stop: the world stands still when it lands [s]
//   stun       an elite that is hit loses its turn. quake: the blow ends in the ground
//   lands      the angle from which it hits; unless given, all the way
//   arm        0: the left fist, 1: the right one, 2: both (only the picture; one arm alone does everything)
//   lean       of the trunk, forward is positive [rad]   twist  of the shoulders [game px]   sink, wide  hips and feet [game px]
export const CHAIN = 0.35;
export const COMBOS = {
  saber: [
    { time: 0.36, next: 0.27, from: 0.3, to: 0.58, damage: 1, cells: 1, sweep: [-1.7, 1.15], reach: [-0.1, 0.14], step: 42, shove: 90, rise: 0, stop: 0.045, lean: [-0.16, 0.34], twist: [-7, 8], sink: [2, 9], wide: [4, 15] },
    { time: 0.36, next: 0.28, from: 0.26, to: 0.56, damage: 1, cells: 1, sweep: [1.45, -1.5], reach: [-0.05, 0.16], step: 42, shove: 110, rise: 0, stop: 0.045, lean: [0.42, -0.12], twist: [8, -7], sink: [11, 3], wide: [12, 16] },
    { time: 0.66, next: 0.56, from: 0.4, to: 0.58, damage: 2.1, cells: 2, sweep: [-2.5, 1.3], reach: [-0.2, 0.18], step: 86, shove: 430, rise: 190, stop: 0.11, stun: true, quake: true, lean: [-0.3, 0.46], twist: [-10, 11], sink: [-5, 17], wide: [2, 24] },
  ],
  pike: [
    { time: 0.38, next: 0.3, from: 0.32, to: 0.56, damage: 1, cells: 1, sweep: [0, 0], reach: [-0.4, 0.52], step: 56, shove: 120, rise: 0, stop: 0.05, lean: [-0.18, 0.2], twist: [-9, 11], sink: [3, 7], wide: [6, 18] },
    { time: 0.46, next: 0.36, from: 0.34, to: 0.62, damage: 1.1, cells: 1, span: 0.76, sweep: [0.75, -0.95], reach: [-0.1, 0.86], step: 40, shove: 200, rise: 120, stop: 0.055, lean: [0.26, -0.18], twist: [9, -9], sink: [9, 2], wide: [12, 16] },
    { time: 0.74, next: 0.64, from: 0.42, to: 0.6, damage: 2.1, cells: 2.4, sweep: [0, 0], reach: [-0.65, 0.8], step: 150, shove: 520, rise: 140, stop: 0.12, stun: true, lean: [-0.3, 0.3], twist: [-12, 13], sink: [8, 9], wide: [8, 26] },
  ],
  fists: [
    { time: 0.24, next: 0.16, from: 0.25, to: 0.6, damage: 1, cells: 1, sweep: [0, 0], reach: [-0.4, 0.3], step: 34, shove: 70, rise: 0, stop: 0.035, arm: 0, lean: [-0.06, 0.3], twist: [-8, 11], sink: [2, 9], wide: [6, 22] },
    { time: 0.24, next: 0.17, from: 0.25, to: 0.6, damage: 1, cells: 1, sweep: [0, 0], reach: [-0.4, 0.3], step: 34, shove: 70, rise: 0, stop: 0.035, arm: 1, lean: [-0.02, 0.34], twist: [10, -12], sink: [5, 10], wide: [14, 24] },
    { time: 0.56, next: 0.46, from: 0.38, to: 0.6, damage: 2.6, cells: 2.4, sweep: [1.25, -1.25], reach: [-0.45, 0.3], step: 70, shove: 380, rise: 330, stop: 0.1, stun: true, arm: 2, lean: [0.5, -0.24], twist: [-6, 6], sink: [19, -3], wide: [10, 18] },
  ],
};
// The plain blow of every Core, on a key of its own: always there, short and weak. Fields as of a weapon (data/parts.js) and
// of a blow (above). buffer: how long a press waits for its turn [s].
export const STRIKE = {
  combo: 'strike', by: 'crush', damage: 16, reach: 34, girth: 16, cells: 10, buffer: 0.25,
  blows: [{ time: 0.44, next: 0.4, from: 0.34, to: 0.6, damage: 1, cells: 1, lands: 0, sweep: [-1.25, 0.5], reach: [-0.35, 0.3], step: 24, shove: 130, rise: 40, stop: 0.035, lean: [-0.12, 0.3], twist: [-8, 11], sink: [2, 8], wide: [5, 18] }],
};
