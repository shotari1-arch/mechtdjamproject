// data/stances.js - what the right arm does while it is not painted as a gun: it never just hangs in a fight. Pure data, no imports.
// A pose is [upper arm, forearm] in degrees: 0 points where the machine looks, 90 up, -90 down; aims: 0..1, how far it turns with the aim,
// ease: how fast the arm goes there [1/s].
//   guard   an enemy is near, the other arm fights, or this one has just been used
//   use     its weapon goes off, and for `time` seconds after      charge  until the weapon is ready again
// Machines that are not listed keep the arm the way they were painted.
export const STANCES = {
  // A fencer: the free hand stands up behind the blade. It throws the feathers off over the head and calls the next ones, held high.
  duelist: { guard: { pose: [-162, 96], ease: 10 }, use: { pose: [58, 24], aims: 0.8, ease: 30, time: 0.34 }, charge: { pose: [152, 74], ease: 8 } },
  // Plants its fists while the core burns.
  turbine: { guard: { pose: [-118, -62], ease: 7 }, use: { pose: [-146, -18], ease: 16, time: 0.35 } },
  // Swings the shield up against the kick of the mortar.
  incendiary: { guard: { pose: [-104, -74], ease: 6 }, use: { pose: [-78, -42], ease: 14, time: 0.6 } },
  // Shows the rockets their target.
  carrier: { guard: { pose: [-126, -44], ease: 9 }, use: { pose: [-18, 2], aims: 1, ease: 22, time: 0.75 } },
  // The blade goes back while the gun in the other arm kicks.
  jump: { guard: { pose: [-128, -52], ease: 10 }, use: { pose: [-168, -128], ease: 20, time: 0.35 } },
};
