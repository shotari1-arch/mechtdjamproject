// data/kits.js - mech frames: leg, torso, arm and thruster sets, the two weapons, energy and
// flight. Pure data, no imports. Masses are tonnes; lengths are fractions of the body height;
// speeds and momentum use body units (190 units = the mech's height, gravity 1000 units/s^2).

export const BODY_HEIGHT = 190;
export const UNIT = 0.7;       // street pixels per body unit
export const CELL_UNITS = 40;  // edge of a building cell in body units
export const GRAVITY = 1000;
export const REFERENCE_MASS = 67; // a build's mass ratio m = mass / REFERENCE_MASS

// knee: -1 bends backwards. flex: knee bend at rest [deg]. jump, walk: multipliers. bulk: sprite scale.
export const LEGS = {
  reverse: { name: 'Reverse-joint', mass: 14, knee: -1, flex: 56, jump: 1.35, walk: 1.10, bulk: 0.92, bones: { thigh: .225, shin: .252, ankle: .052, foot: .085, heel: .060, toes: .046, hipHalf: .042 } },
  biped: { name: 'Biped', mass: 19, knee: 1, flex: 30, jump: 1, walk: 1, bulk: 1.12, bones: { thigh: .220, shin: .235, ankle: .054, foot: .090, heel: .062, toes: .048, hipHalf: .048 } },
  armored: { name: 'Armored', mass: 31, knee: 1, flex: 34, jump: .72, walk: .80, bulk: 1.52, bones: { thigh: .205, shin: .215, ankle: .062, foot: .105, heel: .078, toes: .055, hipHalf: .062 } },
};
export const TORSOS = {
  scout: { name: 'Scout', mass: 12, bulk: .86, head: 'visor', bones: { spineLow: .085, spineHigh: .130, neck: .045, headRadius: .046, shoulderHalf: .050 } },
  assault: { name: 'Assault', mass: 19, bulk: 1.06, head: 'antenna', bones: { spineLow: .085, spineHigh: .140, neck: .046, headRadius: .050, shoulderHalf: .058 } },
  fortress: { name: 'Fortress', mass: 30, bulk: 1.36, head: 'dome', bones: { spineLow: .080, spineHigh: .150, neck: .036, headRadius: .050, shoulderHalf: .070 } },
};
export const ARMS = {
  light: { name: 'Light', mass: 7, bulk: .86, bones: { upperArm: .150, foreArm: .160 } },
  standard: { name: 'Standard', mass: 10, bulk: 1.08, bones: { upperArm: .150, foreArm: .160 } },
  heavy: { name: 'Heavy', mass: 15, bulk: 1.42, bones: { upperArm: .152, foreArm: .165 } },
};
// thrust: [t * g], climb: top ascent speed, climbCost: multiplies ENERGY.climb, dash: impulse divided by the mass.
export const THRUSTERS = {
  jump: { name: 'Jump', mass: 4, thrust: 112, climb: 470, climbCost: 1, dash: 60000, bulk: .85 },
  standard: { name: 'Standard', mass: 6, thrust: 128, climb: 410, climbCost: 1, dash: 67000, bulk: 1.05 },
  haul: { name: 'Haul', mass: 9, thrust: 160, climb: 340, climbCost: 0.65, dash: 78000, bulk: 1.35 },
};
// momentum: of the shell and its gases; the mech's velocity change is momentum / mass.
// speed, launchSpeed, blast (radius) and force (push on debris) use body units, damage is before the
// multipliers in WEAPON_EFFECT.
export const CANNON = { name: 'Arm cannon', mass: 8, momentum: 11500, reload: 1.05, launchSpeed: 2500, drop: 160, damage: 210, blast: 74, force: 260 };
export const LAUNCHER = {
  name: 'Shoulder launcher', mass: 5, momentum: 1500, salvo: 6, interval: 0.085, openTime: 0.22, reload: 4.2,
  launchSpeed: 430, speed: 820, accel: 900, damage: 78, blast: 62, force: 150,
  guideAfter: 0.30, sag: 0.3, life: 4.5,                // [s], [rad/s] without a target, [s]
  turnRate: 4.2, turnRateMax: 16, closeTurn: 2.6,       // [rad/s] far and near; near = closeTurn * speed / distance
  lockRange: 230, spread: [13, 11],                     // an enemy this close to the cursor is tracked; offsets per rocket
};
// What a blast does: share of the damage for a direct hit and for a near miss (fading to zero at
// splashRadius blasts), and how the damage scales against enemies and building cells.
export const WEAPON_EFFECT = { direct: 0.75, splash: 0.3, splashRadius: 1.5, enemies: 0.55, cells: 0.667, hitRadius: 7 };
export const FIRE_BUFFER = 0.15, DASH_BUFFER = 0.14; // [s] a press this early still counts

export const PRESETS = {
  light: { name: 'Light', legs: 'reverse', torso: 'scout', arms: 'light', thrusters: 'jump' },
  medium: { name: 'Medium', legs: 'biped', torso: 'assault', arms: 'standard', thrusters: 'standard' },
  heavy: { name: 'Heavy', legs: 'armored', torso: 'fortress', arms: 'heavy', thrusters: 'haul' },
};

// dash, climb: spent per dash and per second at full thrust. A dash may start on dashMin.
export const ENERGY = { max: 100, dash: 24, dashMin: 14.4, climb: 34, regenGround: 42, regenAir: 9, regenDelay: 0.45, overheatTime: 1.6, restart: 35 };

// Ground and air handling. Speeds in H/s, accelerations in H/s^2, divided by the mass ratio where noted in sim/body.
export const HANDLING = {
  airSpeed: 1.75,          // the jets carry the mech faster than its legs
  airAccel: 3.4, airBrake: 4.2, airGlide: 0.9,
  skidAbove: 1.35, skidBrake: 6.2, // past this multiple of the walk speed the feet slide
  slideAbove: 1.45,
  dashJerk: 0.010, dashLift: 0.8, // a dash cancels this share of gravity
  turnDeadZone: 0.12,      // [H] the aim must cross the body by this much to turn it
  stepUp: 0.24, stepDown: 0.22, // [H] ledges the legs take without a jump
  hoverStiffness: 2.4, fastFall: 0.7, fallCap: 1150,
  brokenLegs: 0.35,        // walk speed without working legs
  wreckFeet: 0.06,         // [H] a wreck counts as standing this far below its pelvis
};
export const LANDING = {
  softV: 240, hardV: 1000, // landing speed where the absorption starts and where it is full
  lockBase: 0.12, lockFull: 0.55, // [s]
  roofForce: 0.12, roofDamage: 95, roofSpeed: 600, roofPush: 160, roofProbes: [-34, 0, 34], // hard landings crack the cells below
  plantForce: 0.30,        // harder landings stop the walk until they are absorbed
  dashAfter: 0.5,          // share of the absorption before a dash is possible
};
// Walls: a mech faster than ramSpeed [H/s] breaks through with its kinetic energy.
export const WALLS = { halfWidth: 0.17, probes: [.32, .52, .74, .95], ramSpeed: 1.9, ramShare: 0.24, ramDrag: 0.86, headSpeed: 1.4, headShare: 0.7, digRate: 420, worldEdge: 90 };
