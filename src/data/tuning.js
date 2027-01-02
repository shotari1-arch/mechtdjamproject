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

// The world stands still for a moment when an elite loses a part or its life [s]; a clash and the blows of a combo have their own.
export const IMPACT = { part: 0.05, kill: 0.1 };

// The kill cam, by kind of enemy; times in seconds of the slowed time. lasts: from the last hit on, until it is
// nearly down, smashed: when it bursts at once. slow: pace of time, zoom: both by the option of that name.
// enter, leave: how fast time slows down and comes back [1/s].
// It starts `lead` before the last hit (sim/foresight.js). Once that is no longer on its way the camera waits for `doubt`, and never
// longer than `patience`; after a miss, or when the player needed the fight back, it starts early again only after `rest`.
// stand: share of the zoom before the hit, toward: how far it then looks from the enemy toward the mech, at most `wide` [street px];
// creep: how much closer it comes during the fall.
export const KILL_CAM = {
  elite: { lasts: 0.65, smashed: 0.4 },
  boss: { lasts: 0.95, smashed: 0.6 },
  slow: { off: 1, 0.25: 0.25, 0.5: 0.5, 0.75: 0.75 },
  zoom: { off: 0, near: 1.6, close: 2.1 }, enter: 26, leave: 9,
  lead: 0.15, doubt: 0.14, patience: 0.5, rest: 0.3,
  stand: 0.6, toward: 0.4, wide: 90, creep: 0.18,
};

// [s] after the mech is destroyed: it has fallen and blows up, the end screen comes.
export const DEFEAT = { blast: 1.62, screen: 2.7 };

export const BLAST = { delay: 0.08, cellDamage: 90, enemyDamage: 45, radius: 56 };

// The shields of the mech come back once a part has been left alone: a weakened one after `delay`, a broken one after `reboot` [s].
export const RECHARGE = { delay: 5, reboot: 14, rate: 0.35 }; // rate: share of a full shield per second

// An elite that is destroyed is still there while it falls: it stops shots and blades. time: [s] until it bursts, hp: what it takes until
// it bursts early, part: what one of its parts takes until it comes off. fall: [s] until it lies; then it is `low` times as high and
// `long` times as long as it was tall, and its middle has moved `ahead` (share of its height).
export const HULK = { time: 1.8, hp: 150, part: 30, fall: 1, low: 0.42, long: 0.95, ahead: 0.35 };

export const WRECKS = { limit: 24 }; // on the field at once, both sides together; each one is a picture to draw

export const DIRECTOR = {
  maxFodder: 15, fodderInterval: 1.5, initialFodder: 3, fodderSpacing: 55, spawnJitter: 60,
  eliteInterval: 18, firstElite: 7,
  eliteOrder: ['mauler', 'gunner'], // in turn, at most one of each at a time
  eliteDropHeight: 900,    // above the street, out of frame
  eliteDropOffsets: [260, 200, -200, -260, 150, -150], // from the mech, best first
  eliteClimb: 4,           // cells an elite can clear in one jump
};
