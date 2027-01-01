// data/gaits.js - how each painted machine carries its weight while it walks. Pure data, no imports. Lengths in game pixels,
// angles in radians; all of it grows with the speed and is laid over the steps of the skeleton (render/pixel/gait.js).
//   crouch  the hips come down while it walks      bob    and rise and sink with every step
//   stomp   how far a footfall drives it down      spring of that blow: [Hz, damping]
//   lean    into the movement                      nod    of the trunk with every step
//   yaw     shoulders and hips turn against each other                 arm    swing of the free arm
//   lift    extra height of a swinging foot        straddle  share of the painted stance it keeps; 0: feet under the hips, less: closer still
export const GAITS = {
  duelist: { crouch: 7, bob: 2.2, stomp: 1.6, spring: [3.4, 0.5], lean: 0.2, nod: 0.03, yaw: 4.5, arm: 0.34, lift: 7, straddle: 0.1 },       // a fencer: low, level, long steps
  gunslinger: { crouch: 4, bob: 3.4, stomp: 3, spring: [2.8, 0.42], lean: 0.06, nod: 0.055, yaw: 6.5, arm: 0.22, lift: 9, straddle: -0.25 },  // a swagger behind two guns
  turbine: { crouch: 5, bob: 4.2, stomp: 5.5, spring: [2.2, 0.36], lean: 0.07, nod: 0.05, yaw: 8, arm: 0.3, lift: 11, straddle: -0.25 },      // every step an impact
  incendiary: { crouch: 4, bob: 3, stomp: 4.4, spring: [2.5, 0.4], lean: 0.12, nod: 0.04, yaw: 5, arm: 0.2, lift: 9, straddle: -0.25 },       // a march under a heavy load
  grasshopper: { crouch: 13, bob: 6, stomp: 2.6, spring: [3, 0.34], lean: 0.16, nod: 0.075, yaw: 3, arm: 0.4, lift: 13, straddle: 0.1 },    // springs from leg to leg
  carrier: { crouch: 4, bob: 2.6, stomp: 1.2, spring: [3.6, 0.6], lean: 0.05, nod: 0.03, yaw: 5.5, arm: 0.5, lift: 6, straddle: 0.12 },      // upright and loose
  jump: { crouch: 9, bob: 4, stomp: 2, spring: [3.6, 0.42], lean: 0.36, nod: 0.05, yaw: 6, arm: 0.62, lift: 10, straddle: 0.05 },            // a sprinter, always falling forward
};
