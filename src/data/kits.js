// data/kits.js - mech frames: leg, torso, arm and thruster sets, what the weapons weigh, energy and
// flight. Pure data, no imports. Masses are tonnes; lengths are fractions of the body height;
// speeds and momentum use body units (190 units = the mech's height, gravity 1000 units/s^2).

export const BODY_HEIGHT = 190;
export const UNIT = 0.7;       // street pixels per body unit
export const CELL_UNITS = 40;  // edge of a building cell in body units
export const GRAVITY = 1000;
export const REFERENCE_MASS = 67; // a build's mass ratio m = mass / REFERENCE_MASS

// One set per machine, measured from its picture (data/rigs.js). knee: -1 bends backwards. flex: knee bend at rest [deg].
// jump, walk: multipliers. pace: length of a step in time. spread: of the feet at rest. bulk: width of the limbs.
export const LEGS = {
  duelist: { name: 'Duelist', mass: 17, knee: 1, flex: 20, jump: 1.3, walk: 1.62, pace: 1.16, spread: 0, bulk: 1.77, bones: { thigh: .272, shin: .383, ankle: .020, foot: .030, heel: .020, toes: .020, hipHalf: .030 } },
  gunslinger: { name: 'Gunslinger', mass: 21, knee: 1, flex: 20, jump: 0.95, walk: 0.88, pace: 1.0, spread: 0, bulk: 1.55, bones: { thigh: .229, shin: .258, ankle: .076, foot: .070, heel: .050, toes: .040, hipHalf: .030 } },
  turbine: { name: 'Turbine', mass: 31, knee: 1, flex: 20, jump: 0.75, walk: 0.93, pace: 0.96, spread: 0, bulk: 1.63, bones: { thigh: .231, shin: .263, ankle: .087, foot: .070, heel: .050, toes: .040, hipHalf: .030 } },
  incendiary: { name: 'Incendiary', mass: 25, knee: 1, flex: 20, jump: 0.9, walk: 1.02, pace: 1.02, spread: 0, bulk: 1.66, bones: { thigh: .247, shin: .233, ankle: .074, foot: .070, heel: .050, toes: .040, hipHalf: .030 } },
  grasshopper: { name: 'Grasshopper', mass: 19, knee: 1, flex: 20, jump: 1.5, walk: 1.4, pace: 1.26, spread: 0, bulk: 1.79, bones: { thigh: .331, shin: .343, ankle: .020, foot: .030, heel: .020, toes: .020, hipHalf: .030 } },
  carrier: { name: 'Carrier', mass: 18, knee: 1, flex: 20, jump: 1.2, walk: 1.56, pace: 1.34, spread: 0, bulk: 1.46, bones: { thigh: .241, shin: .372, ankle: .020, foot: .030, heel: .020, toes: .020, hipHalf: .030 } },
  jump: { name: 'Jump', mass: 16, knee: 1, flex: 20, jump: 1.45, walk: 1.68, pace: 1.3, spread: 0, bulk: 1.78, bones: { thigh: .274, shin: .372, ankle: .020, foot: .030, heel: .020, toes: .020, hipHalf: .030 } },
};
// lean: of the spine at rest. mount: where the weapon arm hangs, from the chest joint.
export const TORSOS = {
  duelist: { name: 'Duelist', mass: 14, bulk: 1.30, lean: 0, mount: [.172, -.007], bones: { spineLow: .099, spineHigh: .148, neck: .046, headRadius: .050, shoulderHalf: .040 } },
  gunslinger: { name: 'Gunslinger', mass: 18, bulk: 1.41, lean: 0, mount: [.116, .020], bones: { spineLow: .105, spineHigh: .158, neck: .046, headRadius: .050, shoulderHalf: .040 } },
  turbine: { name: 'Turbine', mass: 31, bulk: 2.17, lean: 0, mount: [.294, -.009], bones: { spineLow: .126, spineHigh: .189, neck: .046, headRadius: .050, shoulderHalf: .040 } },
  incendiary: { name: 'Incendiary', mass: 22, bulk: 2.01, lean: 0, mount: [.166, -.003], bones: { spineLow: .112, spineHigh: .169, neck: .046, headRadius: .050, shoulderHalf: .040 } },
  grasshopper: { name: 'Grasshopper', mass: 13, bulk: 1.47, lean: 0, mount: [-.169, -.010], bones: { spineLow: .086, spineHigh: .129, neck: .046, headRadius: .050, shoulderHalf: .040 } },
  carrier: { name: 'Carrier', mass: 15, bulk: 1.34, lean: 0, mount: [.091, .007], bones: { spineLow: .103, spineHigh: .155, neck: .046, headRadius: .050, shoulderHalf: .040 } },
  jump: { name: 'Jump', mass: 12, bulk: 1.27, lean: 0, mount: [.089, .022], bones: { spineLow: .103, spineHigh: .154, neck: .046, headRadius: .050, shoulderHalf: .040 } },
};
// drop: how far the aiming arm hangs below its shoulder. barrel: from the hand to where the shots leave.
export const ARMS = {
  duelist: { name: 'Duelist', mass: 6, bulk: 2.00, drop: .064, barrel: .125, bones: { upperArm: .165, foreArm: .190 } },
  gunslinger: { name: 'Gunslinger', mass: 11, bulk: 2.00, drop: .099, barrel: .215, bones: { upperArm: .156, foreArm: .385 } },
  turbine: { name: 'Turbine', mass: 13, bulk: 1.87, drop: .143, barrel: .074, bones: { upperArm: .214, foreArm: .205 } },
  incendiary: { name: 'Incendiary', mass: 12, bulk: 2.00, drop: .121, barrel: .180, bones: { upperArm: .186, foreArm: .332 } },
  grasshopper: { name: 'Grasshopper', mass: 7, bulk: 0.90, drop: .157, barrel: .020, bones: { upperArm: .163, foreArm: .181 } },
  carrier: { name: 'Carrier', mass: 8, bulk: 1.16, drop: .106, barrel: .079, bones: { upperArm: .167, foreArm: .154 } },
  jump: { name: 'Jump', mass: 6, bulk: 2.00, drop: .090, barrel: .141, bones: { upperArm: .136, foreArm: .263 } },
};
// thrust: [t * g], climb: top ascent speed, climbCost: multiplies ENERGY.climb, dash: impulse divided by the mass.
export const THRUSTERS = {
  jump: { name: 'Jump', mass: 4, thrust: 112, climb: 470, climbCost: 1, dash: 60000, bulk: .85 },
  standard: { name: 'Standard', mass: 6, thrust: 128, climb: 410, climbCost: 1, dash: 67000, bulk: 1.05 },
  haul: { name: 'Haul', mass: 9, thrust: 160, climb: 340, climbCost: 0.65, dash: 78000, bulk: 1.35 },
};
// What the weapons fire is in data/projectiles.js: the mech's velocity change per shot is momentum / mass.
export const CANNON = { name: 'Arm cannon', mass: 8 };
export const LAUNCHER = { name: 'Shoulder launcher', mass: 5, salvo: 6, interval: 0.085, openTime: 0.22, reload: 4.2 }; // [s]
// What a blast does: share of the damage for a direct hit and for a near miss (fading to zero at
// splashRadius blasts), and how the damage scales against enemies and building cells.
export const WEAPON_EFFECT = { direct: 0.75, splash: 0.3, splashRadius: 1.5, enemies: 0.55, cells: 0.667, hitRadius: 7 };
export const FIRE_BUFFER = 0.15, DASH_BUFFER = 0.14; // [s] a press this early still counts

// The machine every Core (data/cores.js) comes in. The workshop mixes the sets.
export const FRAMES = {
  duelist: { name: 'Duelist', legs: 'duelist', torso: 'duelist', arms: 'duelist', thrusters: 'jump' },
  gunslinger: { name: 'Gunslinger', legs: 'gunslinger', torso: 'gunslinger', arms: 'gunslinger', thrusters: 'standard' },
  turbine: { name: 'Turbine', legs: 'turbine', torso: 'turbine', arms: 'turbine', thrusters: 'haul' },
  incendiary: { name: 'Incendiary', legs: 'incendiary', torso: 'incendiary', arms: 'incendiary', thrusters: 'standard' },
  grasshopper: { name: 'Grasshopper', legs: 'grasshopper', torso: 'grasshopper', arms: 'grasshopper', thrusters: 'jump' },
  carrier: { name: 'Carrier', legs: 'carrier', torso: 'carrier', arms: 'carrier', thrusters: 'standard' },
  jump: { name: 'Jump', legs: 'jump', torso: 'jump', arms: 'jump', thrusters: 'jump' },
};

// dash, climb: spent per dash and per second at full thrust. A dash may start on dashMin.
export const ENERGY = { max: 100, dash: 24, dashMin: 14.4, climb: 34, regenGround: 42, regenAir: 9, regenDelay: 0.45, overheatTime: 1.6, restart: 35 };

// Ground and air handling. Speeds in H/s, accelerations in H/s^2, divided by the mass ratio where noted in sim/body.
export const HANDLING = {
  airSpeed: 1.75,          // the jets carry the mech faster than its legs
  airAccel: 3.4, airBrake: 4.2, airGlide: 0.9,
  stepAccel: 40,           // [H/s^2] the step into a blow
  skidAbove: 1.35, skidBrake: 6.2, // past this multiple of the walk speed the feet slide
  slideAbove: 1.45,
  dashJerk: 0.010, dashLift: 0.8, // a dash cancels this share of gravity
  turnDeadZone: 0.12,      // [H] the aim must cross the body by this much to turn it
  stepUp: 0.24, stepDown: 0.22, // [H] ledges the legs take without a jump
  hoverStiffness: 2.4, fastFall: 0.7, fallCap: 1150,
  legless: 0.13,           // [H] hips above the ground when both legs are gone
  limp: 0.05,              // [H] how far the hips dip over a leg that is gone
  wreckFeet: 0.06,         // [H] a wreck counts as standing this far below its pelvis
};
export const LANDING = {
  softV: 240, hardV: 1000, // landing speed where the absorption starts and where it is full
  lockBase: 0.07, lockFull: 0.4, // [s]
  roofForce: 0.12, roofDamage: 95, roofSpeed: 600, roofPush: 160, roofProbes: [-34, 0, 34], // hard landings crack the cells below
  plantForce: 0.30,        // harder landings stop the walk until they are absorbed
  dashAfter: 0.5,          // share of the absorption before a dash is possible
};
// Walls: a mech faster than ramSpeed [H/s] breaks through with its kinetic energy.
export const WALLS = { halfWidth: 0.17, probes: [.32, .52, .74, .95], ramSpeed: 1.9, ramShare: 0.24, ramDrag: 0.86, headSpeed: 1.4, headShare: 0.7, digRate: 420, worldEdge: 90 };
