// data/parts.js - mech parts and corruptions. Pure data, no imports.
// Part schema: { id, name, slot: 'arms'|'legs'|'head'|'chest'|'weapon'|'booster', cost, tier, shield?, hp?,
//   frame?: key into LEGS / TORSOS / ARMS / THRUSTERS of data/kits.js (mass, bones and handling live there),
//   weapon?: { archetype, rounds: [keys of PROJECTILES, the first is loaded], canClash, clashBonusKnockback, ... } }
// Every arm, leg, head and chest has a shield and the armor below it (hp); both grow with the mass of the part. Arms and
// legs come in pairs: the numbers are those of one. Thrusters ride on the chest and have no armor of their own.
// Weapon archetypes:
//   gun     fires a round of data/projectiles.js. interval [s], default: the reload of the round; magazine shots, then
//           reload [s]; spread [rad]; kick: of the arm. spin [s]: barrels that have to run up, they fire from `catches` (0..1) on
//   rockets the salvo of the shoulder launcher (LAUNCHER in data/kits.js)
//   melee   one swing takes `time`, the next may start after `interval`. arc [rad]: how far it cuts, 0: a thrust. reach: the
//           length of the blade from the hand [street px]. from, to: the share of the swing in which it cuts
//   drones  a press releases a drone, up to `limit`
//   volley  `shots` of its round, `gap` [s] apart or all at once, spread over `fan` [rad], then reload [s]. lob: in an arc to
//           the cursor: fast [px/s] sets how long it takes, between least and most [s], gap [px] between the impacts
//   beam    a ray out of the core for `time`: damage and cells every `tick` [s], turn: how fast it follows the aim [rad/s]
// from: where a shot of the right arm starts - hand, back, shoulder or core.
// A corruption is a modifier attached to a part when it drops from an elite (deterministic cost, never a random malfunction):
//   { id, label, damageMult?, cooldownMult?, recoilMult?, scrapBonusMult?, aggroMult?, maxHpMult?, selfTorsoDamagePerShot?, vfxColor }
export const PARTS = [
  {
    id: 'arm-cannon', name: 'Arm Cannon', slot: 'weapon', cost: 0, tier: 1,
    weapon: { archetype: 'gun', rounds: ['shell', 'plasma'], canClash: false, clashBonusKnockback: 0 },
  },
  {
    id: 'shoulder-launcher', name: 'Shoulder Launcher', slot: 'weapon', cost: 0, tier: 1,
    weapon: { archetype: 'rockets', rounds: ['rocket'], canClash: true, clashBonusKnockback: 720 },
  },
  // The weapons of the Cores (data/cores.js): one for the left arm and one for the right.
  { id: 'saber', name: 'Saber', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'melee', damage: 62, by: 'claw', time: 0.34, interval: 0.4, arc: 1.25, reach: 76, from: 0.22, to: 0.62, cells: 40, canClash: true, clashBonusKnockback: 720 } },
  { id: 'feather-blades', name: 'Feather Blades', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'volley', rounds: ['feather'], from: 'back', shots: 5, fan: 0.5, reload: 2.4, canClash: true, clashBonusKnockback: 720 } },
  { id: 'minigun', name: 'Minigun', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'gun', rounds: ['tracer'], interval: 0.05, magazine: 80, reload: 1.9, spin: 0.3, catches: 0.35, spread: 0.028, kick: 1.5, canClash: false, clashBonusKnockback: 0 } },
  { id: 'vortex-cannon', name: 'Vortex Cannon', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'gun', rounds: ['vortex'], interval: 0.55, kick: 8, canClash: false, clashBonusKnockback: 0 } },
  { id: 'core-beam', name: 'Core Beam', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'beam', from: 'core', reload: 4.5, beam: { time: 1.2, tick: 0.05, turn: 1.5, range: 560, width: 9, damage: 13, cells: 14, by: 'laser', momentum: 260 }, canClash: true, clashBonusKnockback: 720 } },
  { id: 'flamer', name: 'Flamer', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'gun', rounds: ['flame'], interval: 0.06, spread: 0.12, kick: 0.6, canClash: false, clashBonusKnockback: 0 } },
  { id: 'fuel-mortar', name: 'Fuel Mortar', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'volley', rounds: ['canister'], from: 'shoulder', shots: 3, gap: 0.14, lob: { fast: 430, least: 0.6, most: 1.15, gap: 46 }, reload: 3.6, canClash: true, clashBonusKnockback: 720 } },
  { id: 'pike', name: 'Pike', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'melee', damage: 92, by: 'claw', time: 0.42, interval: 0.66, arc: 0, reach: 128, from: 0.3, to: 0.66, cells: 55, canClash: true, clashBonusKnockback: 760 } },
  { id: 'javelins', name: 'Javelins', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'volley', rounds: ['javelin'], from: 'hand', shots: 2, gap: 0.16, fan: 0.05, reload: 2.6, canClash: true, clashBonusKnockback: 760 } },
  { id: 'drone-pod', name: 'Drone Pod', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'drones', interval: 0.5, limit: 2, drone: { hp: 14, round: 'dart', power: 15, interval: 0.5, range: 260, speed: 300 }, canClash: false, clashBonusKnockback: 0 } },
  { id: 'jet-gauntlets', name: 'Jet Gauntlets', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'melee', damage: 30, by: 'crush', time: 0.17, interval: 0.18, arc: 0, reach: 34, from: 0.2, to: 0.8, cells: 24, canClash: true, clashBonusKnockback: 660 } },
  { id: 'scatter-blast', name: 'Scatter Blast', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'volley', rounds: ['pellet'], from: 'hand', shots: 9, fan: 0.6, reload: 1.5, canClash: true, clashBonusKnockback: 700 } },
  // The parts of the machines, by weight.
  { id: 'jump-arms', name: 'Jump Arms', slot: 'arms', frame: 'jump', cost: 0, tier: 1, shield: 42, hp: 18 },
  { id: 'duelist-arms', name: 'Duelist Arms', slot: 'arms', frame: 'duelist', cost: 0, tier: 1, shield: 42, hp: 18 },
  { id: 'grasshopper-arms', name: 'Grasshopper Arms', slot: 'arms', frame: 'grasshopper', cost: 0, tier: 1, shield: 42, hp: 18 },
  { id: 'carrier-arms', name: 'Carrier Arms', slot: 'arms', frame: 'carrier', cost: 0, tier: 1, shield: 44, hp: 19 },
  { id: 'gunslinger-arms', name: 'Gunslinger Arms', slot: 'arms', frame: 'gunslinger', cost: 0, tier: 1, shield: 49, hp: 21 },
  { id: 'incendiary-arms', name: 'Incendiary Arms', slot: 'arms', frame: 'incendiary', cost: 0, tier: 1, shield: 57, hp: 24 },
  { id: 'turbine-arms', name: 'Turbine Arms', slot: 'arms', frame: 'turbine', cost: 0, tier: 1, shield: 58, hp: 32 },
  { id: 'jump-legs', name: 'Jump Legs', slot: 'legs', frame: 'jump', cost: 0, tier: 1, shield: 42, hp: 18 },
  { id: 'duelist-legs', name: 'Duelist Legs', slot: 'legs', frame: 'duelist', cost: 0, tier: 1, shield: 42, hp: 18 },
  { id: 'grasshopper-legs', name: 'Grasshopper Legs', slot: 'legs', frame: 'grasshopper', cost: 0, tier: 1, shield: 46, hp: 20 },
  { id: 'carrier-legs', name: 'Carrier Legs', slot: 'legs', frame: 'carrier', cost: 0, tier: 1, shield: 44, hp: 19 },
  { id: 'gunslinger-legs', name: 'Gunslinger Legs', slot: 'legs', frame: 'gunslinger', cost: 0, tier: 1, shield: 51, hp: 22 },
  { id: 'incendiary-legs', name: 'Incendiary Legs', slot: 'legs', frame: 'incendiary', cost: 0, tier: 1, shield: 61, hp: 26 },
  { id: 'turbine-legs', name: 'Turbine Legs', slot: 'legs', frame: 'turbine', cost: 0, tier: 1, shield: 64, hp: 36 },
  { id: 'jump-head', name: 'Jump Head', slot: 'head', frame: 'jump', cost: 0, tier: 1, shield: 36, hp: 16 },
  { id: 'duelist-head', name: 'Duelist Head', slot: 'head', frame: 'duelist', cost: 0, tier: 1, shield: 36, hp: 16 },
  { id: 'grasshopper-head', name: 'Grasshopper Head', slot: 'head', frame: 'grasshopper', cost: 0, tier: 1, shield: 36, hp: 16 },
  { id: 'carrier-head', name: 'Carrier Head', slot: 'head', frame: 'carrier', cost: 0, tier: 1, shield: 38, hp: 17 },
  { id: 'gunslinger-head', name: 'Gunslinger Head', slot: 'head', frame: 'gunslinger', cost: 0, tier: 1, shield: 44, hp: 19 },
  { id: 'incendiary-head', name: 'Incendiary Head', slot: 'head', frame: 'incendiary', cost: 0, tier: 1, shield: 51, hp: 22 },
  { id: 'turbine-head', name: 'Turbine Head', slot: 'head', frame: 'turbine', cost: 0, tier: 1, shield: 65, hp: 28 },
  { id: 'jump-chest', name: 'Jump Chest', slot: 'chest', frame: 'jump', cost: 0, tier: 1, shield: 104, hp: 95 },
  { id: 'duelist-chest', name: 'Duelist Chest', slot: 'chest', frame: 'duelist', cost: 0, tier: 1, shield: 104, hp: 95 },
  { id: 'grasshopper-chest', name: 'Grasshopper Chest', slot: 'chest', frame: 'grasshopper', cost: 0, tier: 1, shield: 104, hp: 95 },
  { id: 'carrier-chest', name: 'Carrier Chest', slot: 'chest', frame: 'carrier', cost: 0, tier: 1, shield: 109, hp: 100 },
  { id: 'gunslinger-chest', name: 'Gunslinger Chest', slot: 'chest', frame: 'gunslinger', cost: 0, tier: 1, shield: 122, hp: 114 },
  { id: 'incendiary-chest', name: 'Incendiary Chest', slot: 'chest', frame: 'incendiary', cost: 0, tier: 1, shield: 142, hp: 130 },
  { id: 'turbine-chest', name: 'Turbine Chest', slot: 'chest', frame: 'turbine', cost: 0, tier: 1, shield: 188, hp: 170 },
  { id: 'jump-thrusters', name: 'Jump Thrusters', slot: 'booster', frame: 'jump', cost: 0, tier: 1 },
  { id: 'standard-thrusters', name: 'Standard Thrusters', slot: 'booster', frame: 'standard', cost: 0, tier: 1 },
  { id: 'haul-thrusters', name: 'Haul Thrusters', slot: 'booster', frame: 'haul', cost: 0, tier: 1 },
];

export const CORRUPTIONS = [
  { id: 'overcharge', label: 'Overcharged coils', damageMult: 1.4, selfTorsoDamagePerShot: 4, vfxColor: '#ff4fd8' },
  { id: 'scrap-magnet', label: 'Scrap magnet', scrapBonusMult: 1.5, aggroMult: 1.3, vfxColor: '#ffd98a' },
];

export function partById(id) {
  for (const p of PARTS) if (p.id === id) return p;
  return null;
}
export function partByFrame(slot, frame) {
  for (const p of PARTS) if (p.slot === slot && p.frame === frame) return p;
  return null;
}
