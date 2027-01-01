// data/enemies.js - enemies: fodder, elite archetypes, the boss.
// Fodder: small frames of three parts that take hits on their own. Its figure: data/fodderFigure.js.
// Elites: machine parts as loot; boss: phases driven by destroyed parts (separate spec in the design doc).
// visual: one color per material, in the order of data/paints.js.
// Slice scope: one fodder type and two elite archetypes. Stats only, no logic.

// What every elite does without guns: it walks up to the mech and strikes.
const ELITE = {
  jumpVel: 760, meleeRange: 118, standoff: 70, meleeHeight: 110, meleeDamage: 16, meleeMomentum: 12000, telegraphHeight: 100, telegraphTime: 0.45,
  attackTime: 0.24, attackLunge: 540, recoverTime: 0.55, cooldownTime: 1.15,
  armor: [1, 0.7, 0.5, 0.35], // share of weapon damage that gets through with 0, 1, 2 or 3 parts left; falling rubble ignores it
  clashPartDamage: 25, launchedImpactDamage: 30,
};

export const ENEMIES = {
  fodder: {
    id: 'fodder', name: 'Husk', speed: 62, w: 30, h: 44,
    // zones: boxes [left, top, right, bottom] from the feet, facing right; where two are equally near, the first part
    // takes the hit. vital: its HP is the life of the whole. sinks: how far the body comes down without it.
    // The torso's second zone is the head: as the zone of a part of its own it splits off.
    parts: [
      { id: 'arms', name: 'Claws', hp: 20, zones: [[2, -30, 15, -15]] },
      { id: 'legs', name: 'Legs', hp: 20, sinks: 13, zones: [[-15, -15, 15, 0]] },
      { id: 'torso', name: 'Torso', hp: 30, vital: true, zones: [[-15, -38, 2, -15], [0, -44, 15, -30]] },
    ],
    runDown: 5, // [s] without legs a full torso lasts this long
    gnawDamage: 7, gnawInterval: 0.45, contactDamage: 5, contactInterval: 0.8,
    visual: { flame: 'ember', colors: ['#be2e1c', '#802318', '#231415', '#4d4b57', '#98a2ae', '#ffd76a', '#111523', '#a14e2f', '#5f1c15', '#efdc9f'] },
  },
  mauler: {
    ...ELITE, id: 'mauler', name: 'Mauler', hp: 220, speed: 118, w: 52, h: 84,
    // Machine parts the elite can lose to a clash (DESIGN.md section 9).
    parts: [
      { id: 'jaw', name: 'Servo Jaw' },
      { id: 'maul-arm', name: 'Maul Arm' },
      { id: 'core', name: 'Plague Core' },
    ],
    visual: { flame: 'ember', colors: ['#48254e', '#802318', '#2f225a', '#4d4b57', '#98a2ae', '#e96873', '#231415', '#a47476', '#663441', '#e49da7'] },
  },
  // Keeps its distance and shoots. Each gun is a machine part: a clash that tears it off takes the attack with it.
  gunner: {
    ...ELITE, id: 'gunner', name: 'Gunner', hp: 160, speed: 92, w: 50, h: 84,
    telegraphTime: 0.8, lockTime: 0.3, // [s] it takes aim; for the last lockTime the aim no longer follows the mech
    attackTime: 0.3, recoverTime: 0.5, cooldownTime: 1.1,
    hold: 300, range: 430,             // it backs off when closer than most of hold, comes closer beyond range
    patience: 2,                       // [s] without a clear line before it shoots at whatever is in the way
    aim: [0.25, 0.85],                 // where on the mech it aims, as a share of its height
    // Used in turn. pivot: of the gun, from the feet, facing right; length: from there to the muzzle.
    shots: [
      { part: 'gun-arm', kind: 'slug', pivot: [6, -56], length: 46 },
      { part: 'coil', kind: 'bolt', pivot: [-13, -80], length: 30 },
    ],
    parts: [
      { id: 'gun-arm', name: 'Gun Arm' },
      { id: 'coil', name: 'Plasma Coil' },
      { id: 'core', name: 'Plague Core' },
    ],
    visual: { flame: 'ice', colors: ['#3a524f', '#a8622e', '#1b2a35', '#4d4b57', '#8b9aa0', '#e93c25', '#14171f', '#c08a3a', '#1b3d53', '#c9d2d6'] },
  },
};
