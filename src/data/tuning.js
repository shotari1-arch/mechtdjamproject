// data/tuning.js - design constants shared by every build: mass model, landings,
// clash, explosions and the sandbox director. Pure data, no imports.

// One mass number from the parts steers the walk, the dash, recoil and landings.
export const MASS = {
  lightBelow: 50, heavyAbove: 70,
  walkFactor: [[40, 1.22], [59, 1], [80, 0.70]], // [mass, multiplier of the legs' walk speed]
  dashCooldown: { lightMass: 40, heavyMass: 80, light: 0.63, heavy: 0.88 }, // seconds
};

export const MOVEMENT = {
  fallCap: 1450,
  fastFall: 1.9,           // gravity multiplier while S is held
  thrustAccel: 4000,       // ascent and hover; must beat gravity (2100) with room to spare
  hoverStiffness: 2.4,     // px/s of correction per px below or above the held altitude
  airSpeedFactor: 1.5,     // the jets carry the mech faster than its legs
  airAccel: 1400,
  airGlide: 140,           // slow-down in the air without input
  brokenLegsSpeed: 0.35,
  skidFactor: 1.35,        // above this multiple of the walk speed the feet slide
  dashBuffer: 0.14,        // a dash pressed this long before it is possible still fires
};

export const LANDING = {
  heavyVy: 900,            // above any plain jump (about 800) on level ground
  heavyCellDamage: 45,
  lock: { light: 0.50, medium: 0.59, heavy: 0.74 }, // seconds without drive at full fall speed
  lockFloor: 0.4,          // share of that lock at the heavyVy threshold
  dashAfter: 0.5,          // share of the lock that must pass before a dash is possible
  bend: { light: 0.17, medium: 0.20, heavy: 0.24 }, // hip drop, fraction of mech height
  fullBendVy: 1100,        // landing speed that uses the whole bend
};

export const CLASH = {
  hitStop: 0.30,
  zoom: 1.18, zoomTime: 0.4,
  attackWindow: 0.15,      // early attack frames still count as clashable
  dashRange: 135, dashKnockback: 680, defaultKnockback: 640,
  launchVy: -430, launchTime: 0.6,
  roofImpactVy: 320,       // slowest landing on a roof that counts as an impact
};

export const BLAST = { delay: 0.08, debrisDelay: 0.01, cellDamage: 90, enemyDamage: 45, radius: 56 };

export const DIRECTOR = {
  maxFodder: 15, fodderInterval: 1.5, initialFodder: 3, fodderSpacing: 55, spawnJitter: 60,
  eliteInterval: 30, firstElite: 7,
  eliteDropHeight: 900,    // above the street, out of frame
  eliteDropOffsets: [260, 200, -200, -260, 150, -150], // from the mech, best first
  eliteClimb: 4,           // cells an elite can clear in one jump
};
