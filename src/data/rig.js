// data/rig.js - the mech skeleton and the constants of its animation. Pure data, no imports.
// Lengths are fractions of the body height H, angles are radians, times are seconds.
// Everything in src/sim/body/ works in body units: H = 190 units, y grows downward, the street is y = 0.

// Every animated joint. 'tip' is the end of the cannon barrel.
export const JOINTS = [
  'pelvis', 'mid', 'chest', 'neck', 'head', 'shoulder0', 'elbow0', 'hand0', 'shoulder1', 'elbow1', 'hand1',
  'hip0', 'knee0', 'ankle0', 'toe0', 'hip1', 'knee1', 'ankle1', 'toe1', 'heel0', 'heel1', 'tiptoe0', 'tiptoe1', 'tip',
];

// [from joint, to joint, width key] - the capsules used for hit tests.
export const BONES = [
  ['pelvis', 'mid', 'torso'], ['mid', 'chest', 'torso'], ['chest', 'neck', 'neck'], ['neck', 'head', 'neck'],
  ['shoulder0', 'elbow0', 'arm'], ['elbow0', 'hand0', 'arm'], ['shoulder1', 'elbow1', 'arm'], ['elbow1', 'hand1', 'arm'],
  ['hip0', 'knee0', 'leg'], ['knee0', 'ankle0', 'leg'], ['ankle0', 'toe0', 'foot'],
  ['hip1', 'knee1', 'leg'], ['knee1', 'ankle1', 'leg'], ['ankle1', 'toe1', 'foot'],
];

// Machine gait: long cycle, long double support. v: speed [H/s], T: cycle [s], duty: share of
// the cycle a foot stands, hip: hip height as a share of the leg.
export const GAIT = [
  { v: 0.10, T: 1.70, duty: 0.72, hip: 0.86 },
  { v: 0.35, T: 1.24, duty: 0.68, hip: 0.86 },
  { v: 0.65, T: 0.92, duty: 0.64, hip: 0.86 },
  { v: 1.10, T: 0.70, duty: 0.59, hip: 0.86 },
  { v: 1.70, T: 0.56, duty: 0.53, hip: 0.85 },
];

// Torso, arm and shoulder motion over one gait cycle: Fourier coefficients
// [mean, cos 1, sin 1, cos 2, sin 2, cos 3, sin 3].
export const CYCLE = {
  spine1: [0, .001, .003, .007, -.010, .003, 0],
  spine2: [0, -.006, .010, .003, -.019, -.001, .002],
  arm: [-.075, -.224, .026, -.026, .002, -.003, .017],
  sho: [0, -.012, .002, 0, 0, 0, 0],
};

export const BODY_STEP = 1 / 60; // the body always advances in whole steps of this length

// Shared by every build; assembleKit() overrides the mass-dependent entries.
export const BODY_TUNING = {
  jerk: 0.03,              // [s] softens the start and the end of an acceleration
  pushFriction: 5.5,       // [1/s] how fast a shove dies out
  hitPushDur: 0.048,       // [s] a hit spreads its shove over this time
  hitStepDelay: 0.095,     // [s] before the rescue step after a hit
  raibertK: 0.06,          // [s] foot placement correction per speed error
  shuffleMax: 0.06,        // [H/s] above this speed the gait clock runs
  overshoot: 1.15,         // rescue steps land this much past the predicted point
  stepThreshold: 0.075,    // [H] foot error that triggers a step on the spot
  stepTimeFast: 0.30,      // [s] rescue step
  jumpHeight: 0.5,         // [H]
  getUpTime: 1.9,          // [s]
  headLead: 0.017,         // [s] the head turns before the torso
  blendAction: 0.14, blendHit: 0.16, blendGetUp: 0.70, // [s] inertialization
  // Springs: [frequency Hz, damping, response].
  lean: [1.8, 0.60, 0.0], px: [2.4, 0.62, 0.0], hip: [5.5, 1, 0.3], arms: [5.0, 0.72, 0.5],
  head: [3.2, 0.85, 0.5], turn: [2.6, 1.0, 0.0], headTurn: [3.1, 0.94, 0.0], hitLimb: [2.6, 0.5],
};

// How a hit travels through the body: parent joint, hit-test bone, gain and whip (sign flips along the chain).
export const HIT_GRAPH = {
  spine1: { parent: null, bone: ['pelvis', 'mid'], gain: 5.0, whip: 1 },
  spine2: { parent: 'spine1', bone: ['mid', 'chest'], gain: 10.0, whip: 1 },
  neck: { parent: 'spine2', bone: ['chest', 'neck'], gain: 8.0, whip: -0.5 },
  head: { parent: 'neck', bone: ['neck', 'head'], gain: 6.5, whip: -0.8 },
  arm0: { parent: 'spine2', bone: ['shoulder0', 'elbow0'], gain: 7.0, whip: -0.8 },
  fore0: { parent: 'arm0', bone: ['elbow0', 'hand0'], gain: 8.0, whip: -1.1 },
  arm1: { parent: 'spine2', bone: ['shoulder1', 'elbow1'], gain: 8.5, whip: -0.9 },
  fore1: { parent: 'arm1', bone: ['elbow1', 'hand1'], gain: 10.0, whip: -1.2 },
};
export const HIT_SPREAD = { delay: 0.024, falloff: 0.72 }; // per joint: [s], share that passes on

// Wreck: particles [joint, mobility, radius in H], rigid sticks [a, b, bone length key] and joint limits.
export const WRECK = {
  iterations: 12, friction: 0.95, damping: 0.35, muscle: 0.16, muscleFade: 0.9,
  particles: [
    ['pelvis', .45, .06], ['mid', .55, .08], ['chest', .45, .10], ['neck', .8, .06], ['head', .7, .055],
    ['elbow0', 1.1, .024], ['hand0', 1.4, .035], ['elbow1', 1.1, .024], ['hand1', 1.4, .035],
    ['knee0', .9, .045], ['ankle0', 1.1, .026], ['toe0', 1.6, .022],
    ['knee1', .9, .045], ['ankle1', 1.1, .026], ['toe1', 1.6, .022],
  ],
  sticks: [
    ['pelvis', 'mid', 'spineLow'], ['mid', 'chest', 'spineHigh'], ['chest', 'neck', 'neck'], ['neck', 'head', 'headRadius'],
    ...[0, 1].flatMap(i => [
      ['chest', 'elbow' + i, 'upperArm'], ['elbow' + i, 'hand' + i, 'foreArm'],
      ['pelvis', 'knee' + i, 'thigh'], ['knee' + i, 'ankle' + i, 'shin'], ['ankle' + i, 'toe' + i, 'footBone'],
    ]),
  ],
  // The angle from bone u to bone v stays in [min, max]; 'rest' is the muscle target and
  // 'fold' narrows the range once the wreck has gone limp.
  limits: [
    { pivot: 'mid', u: ['pelvis', 'mid'], v: ['mid', 'chest'], min: -0.75, max: 0.55, rest: -0.12 },
    { pivot: 'chest', u: ['mid', 'chest'], v: ['chest', 'neck'], min: -0.9, max: 0.7, rest: -0.1 },
    { pivot: 'neck', u: ['chest', 'neck'], v: ['neck', 'head'], min: -0.7, max: 0.5, rest: 0 },
    ...[0, 1].flatMap(i => [
      { pivot: 'pelvis', u: ['mid', 'pelvis'], v: ['pelvis', 'knee' + i], min: -0.45, max: 2.1, rest: 0.35 + i * 0.35, fold: 0.20 },
      { pivot: 'knee' + i, u: ['pelvis', 'knee' + i], v: ['knee' + i, 'ankle' + i], min: -2.4, max: -0.04, rest: -0.5 - i * 0.3, fold: -0.35 - i * 0.6 },
      { pivot: 'ankle' + i, u: ['knee' + i, 'ankle' + i], v: ['ankle' + i, 'toe' + i], min: 0.6, max: 1.9, rest: 1.1 },
      { pivot: 'chest', u: ['chest', 'mid'], v: ['chest', 'elbow' + i], min: -1.1, max: 3.0, rest: 0.7 + i * 0.5 },
      { pivot: 'elbow' + i, u: ['chest', 'elbow' + i], v: ['elbow' + i, 'hand' + i], min: 0.04, max: 2.5, rest: 0.8 },
    ]),
  ],
};
