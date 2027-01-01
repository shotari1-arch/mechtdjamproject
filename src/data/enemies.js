// data/enemies.js - enemies: fodder, elite archetypes, the boss.
// Fodder: small frames of three parts that take hits on their own. Its figure: data/fodderFigure.js.
// Elites: the full set of parts of the mech; boss: phases driven by destroyed parts (separate spec in the design doc).
// visual: one color per material, in the order of data/paints.js.
// Slice scope: one fodder type and two elite archetypes. Stats only, no logic.

// What every elite does without guns: it walks up to the mech and strikes. melee: its weapons, one per arm, used in
// turn; without arms it rams. chestBlows: share of its blows that go for the chest, the others stay with one part of the
// mech until that part is off.
const ELITE = {
  jumpVel: 760, meleeRange: 118, standoff: 70, meleeHeight: 110, meleeMomentum: 12000, telegraphHeight: 100, telegraphTime: 0.45,
  melee: [], ramDamage: 14, chestBlows: 0.2,
  attackTime: 0.24, attackLunge: 540, recoverTime: 0.3, cooldownTime: 0.3,
  clashPartDamage: 40, launchedImpactDamage: 50,
  skillShare: 0.35, // what the skills of its Core (data/cores.js) do to the mech, as a share of what they do to enemies
};
// The full set of parts, like the mech's: shield and armor of each, and its zones (see fodder). pair: the other leg,
// which takes the hits once this one is gone; the body sinks only when both are.
const LEG = { hp: 45, shield: 45, sinks: 32 }, ARM = { hp: 45, shield: 45 };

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
    gnawDamage: 7, gnawInterval: 0.45,
    visual: { flame: 'ember', colors: ['#be2e1c', '#802318', '#231415', '#4d4b57', '#98a2ae', '#ffd76a', '#111523', '#a14e2f', '#5f1c15', '#efdc9f'] },
  },
  mauler: {
    ...ELITE, id: 'mauler', name: 'Mauler', core: 'duelist', speed: 118, w: 52, h: 84,
    skillRange: [140, 290], firstSkill: 3, // [px] from the mech it uses its active skill, [s] before the first time
    melee: [{ part: 'leftArm', damage: 34 }, { part: 'rightArm', damage: 26 }],
    parts: [
      { id: 'leftArm', name: 'Maul Arm', ...ARM, zones: [[8, -66, 28, -46]] },
      { id: 'rightArm', name: 'Claw Arm', ...ARM, zones: [[8, -46, 28, -32]] },
      { id: 'leftLeg', name: 'Near Leg', pair: 'rightLeg', ...LEG, zones: [[0, -32, 22, 0]] },
      { id: 'rightLeg', name: 'Far Leg', pair: 'leftLeg', ...LEG, zones: [[-22, -32, 0, 0]] },
      { id: 'head', name: 'Head', hp: 35, shield: 35, zones: [[2, -84, 28, -66]] },
      { id: 'chest', name: 'Chest', hp: 150, shield: 90, vital: true, zones: [[-24, -72, 8, -32]] },
    ],
    visual: { flame: 'ember', colors: ['#783d9e', '#5d3fa0', '#2f225a', '#4d4b57', '#98a2ae', '#dd4ade', '#111523', '#8776d1', '#48254e', '#e9a8f5'],
      ramps: { white: ['#08060f', '#130f1e', '#241d36', '#42385e', '#8c80b0'], armor: ['#260a48', '#5a1fa4', '#9a48e8', '#c88cff', '#f6e4ff'], dark: ['#08070f', '#14101f', '#241c36', '#3b3054', '#75689a'], metal: ['#16131f', '#332e44', '#5f5876', '#9a92b4', '#e6e0f4'] } },
  },
  // Keeps its distance and shoots. Each gun is an arm: without that arm the attack is gone too.
  gunner: {
    ...ELITE, id: 'gunner', name: 'Gunner', core: 'gunslinger', speed: 92, w: 50, h: 84, crown: 18, // crown: what of its picture stands over its hit box
    skillRange: [0, 430], firstSkill: 5,
    telegraphTime: 0.8, lockTime: 0.3, // [s] it takes aim; for the last lockTime the aim no longer follows the mech
    attackTime: 0.3, recoverTime: 0.4, cooldownTime: 0.7,
    hold: 300, range: 430,             // it backs off when closer than most of hold, comes closer beyond range
    patience: 2,                       // [s] without a clear line before it shoots at whatever is in the way
    // Used in turn. pivot: of the gun, from the feet, facing right; length: from there to the muzzle.
    shots: [
      { part: 'leftArm', kind: 'slug', pivot: [6, -56], length: 46 },
      { part: 'rightArm', kind: 'bolt', pivot: [-10, -90], length: 32 },
    ],
    parts: [
      { id: 'leftArm', name: 'Gun Arm', ...ARM, zones: [[6, -62, 34, -46]] },
      { id: 'rightArm', name: 'Plasma Coil', ...ARM, zones: [[-26, -98, 4, -76]] },
      { id: 'leftLeg', name: 'Near Leg', pair: 'rightLeg', ...LEG, zones: [[0, -40, 24, 0]] },
      { id: 'rightLeg', name: 'Far Leg', pair: 'leftLeg', ...LEG, zones: [[-24, -40, 0, 0]] },
      { id: 'head', name: 'Head', hp: 35, shield: 35, zones: [[6, -80, 28, -62]] },
      { id: 'chest', name: 'Chest', hp: 110, shield: 70, vital: true, zones: [[-24, -70, 8, -40]] },
    ],
    visual: { flame: 'ice', colors: ['#4b3688', '#783d9e', '#231a3c', '#4d4b57', '#8b9aa0', '#dd4ade', '#111523', '#8776d1', '#2f225a', '#c9d2d6'],
      ramps: { white: ['#220a42', '#4c1e8c', '#7e40cc', '#ae7af2', '#ecd8ff'], armor: ['#060509', '#100d17', '#1f192b', '#3a304c', '#7e7196'], dark: ['#08070f', '#14101f', '#241c36', '#3b3054', '#75689a'], metal: ['#16131f', '#332e44', '#5f5876', '#9a92b4', '#e6e0f4'] } },
  },
};
