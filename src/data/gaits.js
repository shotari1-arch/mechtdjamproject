// data/gaits.js - how each painted machine carries its weight. Pure data, no imports. Lengths in game pixels, angles in
// radians. See render/pixel/stride.js for the legs and render/pixel/gait.js for the rest of the body.
//   duty    share of a step cycle a foot stands on the street at full speed: above 0.5, for they all walk
//   front   share of that stretch that lies ahead of the hips     lift   height of a foot on its way
//   level   how far the hips stay below the height of a stretched leg    bob   they rise over the leg that carries them
//   rise    they stay this much higher in the widest step, for the heel behind is up by then
//   stomp   how far a footfall drives it down      spring of that blow: [Hz, damping]
//   lean    into the movement                      nod    of the trunk with every step
//   yaw     shoulders and hips turn against each other      roll   and tip against each other
//   air     its own legs in flight, instead of those of STRIDE
//   arm     swing of the free arm                  elbow  how far it is bent on the way      surge  it slows down at every footfall
export const GAITS = {
  duelist: { duty: 0.56, front: 0.52, lift: 7, level: 0, rise: 4, bob: 6, stomp: 1.6, spring: [3.2, 0.5], lean: 0.08, nod: 0.03, yaw: 4, roll: 2, surge: 1.5, arm: 0.34, elbow: 0.25, // a fencer: long, level steps
    air: { up: [[0.2, 0.92], [-0.24, 0.93]], top: [[0.24, 0.88], [-0.32, 0.88]], down: [[0.16, 0.95], [-0.24, 0.9]], dash: [[0.12, 0.92], [-0.56, 0.78]], back: [[0.48, 0.84], [0.06, 0.88]], brake: [[0.42, 0.88], [-0.1, 0.84]] } },
  gunslinger: { duty: 0.62, front: 0.48, lift: 7, level: 2, bob: 6, stomp: 2.6, spring: [2.8, 0.45], lean: 0.04, nod: 0.035, yaw: 5, roll: 3, surge: 2.5, arm: 0.2, elbow: 0.1 },  // a swagger behind two guns
  turbine: { duty: 0.66, front: 0.48, lift: 8, level: 2, bob: 6, stomp: 4.6, spring: [2.2, 0.4], lean: 0.05, nod: 0.05, yaw: 6, roll: 4, surge: 4, arm: 0.26, elbow: 0.15 },       // every step an impact
  incendiary: { duty: 0.62, front: 0.48, lift: 7, level: 2, bob: 6, stomp: 3.6, spring: [2.5, 0.42], lean: 0.08, nod: 0.04, yaw: 5, roll: 3, surge: 3, arm: 0.2, elbow: 0.2 },     // a march under a heavy load
  grasshopper: { duty: 0.57, front: 0.5, lift: 16, level: 2, bob: 7, stomp: 2.6, spring: [2.8, 0.4], lean: 0.07, nod: 0.06, yaw: 3, roll: 1.5, surge: 2, arm: 0.3, elbow: 0.2 },    // stalks on folded legs
  carrier: { duty: 0.58, front: 0.5, lift: 8, level: 2, bob: 9, stomp: 1.2, spring: [3.4, 0.55], lean: 0.03, nod: 0.025, yaw: 4, roll: 2, surge: 1, arm: 0.4, elbow: 0.2 },        // upright and loose
  jump: { duty: 0.54, front: 0.5, lift: 9, level: 3, bob: 9, stomp: 2, spring: [3.4, 0.45], lean: 0.13, nod: 0.04, yaw: 5, roll: 2.5, surge: 1.5, arm: 0.5, elbow: 0.5 },          // long, pushing strides
};
// What every machine does: lanes: [px] how far up the street the near and the far leg walk, stance: how wide they stand at rest and
// hips: how far apart the hips are at work, both as shares of the picture, which shows them from the front, fold: the height of a leg with
// a hock as a share of the painted one; creep: duty of its slowest steps, home: [s] a step into the resting stance takes, reach: share of a
// leg that it stretches, toes: a foot rolls off over its ball [rad] and lands on its heel, air: legs in flight, as shares of
// the leg [ahead, down] of the leg in front and the one behind: as it climbs, at the top, as it falls, in a dash, braking.
export const STRIDE = {
  lanes: [0, -4], stance: 0.62, hips: 0.45, fold: 1.06, creep: 0.68, home: 0.26, reach: 0.985, toes: [0.55, 0.3], ball: 12, heel: 8,
  air: { up: [[0.34, 0.66], [-0.26, 0.9]], top: [[0.24, 0.76], [-0.22, 0.82]], down: [[0.16, 0.93], [-0.16, 0.88]], dash: [[0.2, 0.84], [-0.5, 0.8]], back: [[0.52, 0.8], [0.1, 0.84]], brake: [[0.42, 0.86], [-0.06, 0.8]] },
};
// How a machine goes down. knees: [s] until it drops on them, slump: then the trunk sinks, topple: [starts, takes],
// blast: when what is left of it goes up, as in DEFEAT of data/tuning.js. thigh, shin, hock: where they point on its knees, spine: turn of the trunk on its knees
// and slumped, turn: how far it tips, knee, hips, chest: half their thickness, gravity: [px/s^2].
export const FALL = { knees: 0.42, slump: 0.5, topple: [0.95, 0.55], blast: 1.62, thigh: -1.35, shin: -3.0, hock: -0.06, spine: [-0.12, -0.42], head: -0.6, turn: 1.12, knee: 7, hips: 15, chest: 24, gravity: 900 };
