// sim/body/kit.js - turns a set of parts into one kit: bones, style and every mass-dependent number.
import { ARMS, BODY_HEIGHT, CANNON, GRAVITY, LAUNCHER, LEGS, REFERENCE_MASS, THRUSTERS, TORSOS } from '../../data/kits.js';
import { BODY_TUNING, GAIT } from '../../data/rig.js';
import { clamp } from './math.js';

// spec: { legs, torso, arms, thrusters } - keys into data/kits.js.
export function assembleKit(spec) {
  const legs = LEGS[spec.legs], torso = TORSOS[spec.torso], arms = ARMS[spec.arms], thrusters = THRUSTERS[spec.thrusters];
  const mass = legs.mass + torso.mass + arms.mass + thrusters.mass + CANNON.mass + LAUNCHER.mass;
  const m = mass / REFERENCE_MASS;
  return {
    spec, parts: { legs, torso, arms, thrusters }, mass, massRatio: m,
    bones: { ...legs.bones, ...torso.bones, ...arms.bones },
    widths: { torso: .15 * torso.bulk, leg: .07 * legs.bulk, arm: .066 * arms.bulk, neck: .055, foot: .030 },
    style: {
      knee: legs.knee, flex: legs.flex, sway: .25, idle: .5,
      piston: { lift: .055, droop: .26 },       // a swinging foot: height [H] and how far the toes hang
      stomp: .30 * Math.sqrt(m),                // each footfall compresses the legs
      arms: { a: [.18, .10], b: [1.25, 1.30], swing: .10 },
      servo: { speed: 5.2 / Math.sqrt(m), accel: 42 / m, dead: .02, ring: .04 },
    },
    stance: { spine1: .02, spine2: .08, spread: .10 + .02 * legs.bulk, knee: legs.flex, ...(torso.lean !== undefined && { spine1: torso.lean, spine2: torso.lean }), ...(legs.spread !== undefined && { spread: legs.spread }) },
    gait: GAIT.map(g => ({ ...g, T: g.T * (legs.pace || 1) * m ** .22 })),
    gun: { x: (torso.mount || [0, 0])[0], y: (torso.mount || [0, 0])[1] + (arms.drop || 0), barrel: arms.barrel ?? .27 }, // where the weapon arm hangs from the chest, and its length past the hand
    tuning: {
      ...BODY_TUNING, gravity: GRAVITY / BODY_HEIGHT,
      jumpCrouch: clamp(.085 * m ** .8, .05, .14), stepTime: .46 * m ** .25,
      compress: [1.95 / m ** .3, .58], hitSpine: [2.3 / m ** .2, .5],
    },
    walk: .86 * legs.walk / m ** .35, accel: 9 / m ** .7, brake: 9 / m ** .7,       // [H/s], [H/s^2]
    thrust: thrusters.thrust / mass * GRAVITY, climb: thrusters.climb, climbCost: thrusters.climbCost,
    dashSpeed: thrusters.dash / mass, dashTime: .24 + .10 * m, dashRamp: .045 * m, dashCd: .38 + .34 * m,
    jump: .30 * legs.jump, turnRate: 3.8 / m ** .5, turnRateFast: 5.2 / m ** .35,
  };
}
