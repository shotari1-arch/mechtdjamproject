// data/tuning.js - design constants shared by every build: clash, explosions and the
// sandbox director. Mech handling lives in data/kits.js. Pure data, no imports.

export const CLASH = {
  hitStop: 0.30,
  zoom: 1.18, zoomTime: 0.4,
  attackWindow: 0.15,      // early attack frames still count as clashable
  dashRange: 135, launchRange: 200, // a dash or a rocket launch this close to the elite answers the telegraph
  dashKnockback: 680, defaultKnockback: 640,
  launchVy: -430, launchTime: 0.6,
  roofImpactVy: 320,       // slowest landing on a roof that counts as an impact
};

// What a dash does; its cost, its cooldown and the clash it can answer are the same for both (data/kits.js, CLASH).
//   'time'   the mech keeps its speed and everything that is not its own slows down to `pace`: eased in over rampIn, held, eased out [s]
//   'boost'  a burst of speed in the direction of movement
export const DASH = { style: 'time', pace: 0.25, rampIn: 0.07, hold: 0.38, rampOut: 0.35 };

// The world stands still for a moment when an elite loses a part or its life [s]; a clash and the blows of a combo have their own.
export const IMPACT = { part: 0.05, kill: 0.1 };

// [s] after the mech is destroyed: it has fallen and blows up, the end screen comes.
export const DEFEAT = { blast: 1.62, screen: 2.7 };

export const BLAST = { delay: 0.08, cellDamage: 90, enemyDamage: 45, radius: 56 };

// The shields of the mech come back once a part has been left alone: a weakened one after `delay`, a broken one after `reboot` [s].
export const RECHARGE = { delay: 5, reboot: 14, rate: 0.35 }; // rate: share of a full shield per second

export const WRECKS = { limit: 24 }; // on the field at once, both sides together; each one is a picture to draw

export const DIRECTOR = {
  maxFodder: 15, fodderInterval: 1.5, initialFodder: 3, fodderSpacing: 55, spawnJitter: 60,
  eliteInterval: 18, firstElite: 7,
  eliteOrder: ['mauler', 'gunner'], // in turn, at most one of each at a time
  eliteDropHeight: 900,    // above the street, out of frame
  eliteDropOffsets: [260, 200, -200, -260, 150, -150], // from the mech, best first
  eliteClimb: 4,           // cells an elite can clear in one jump
};
