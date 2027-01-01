// data/parts.js - mech parts and corruptions. Pure data, no imports.
// Part schema: { id, name, slot: 'arms'|'legs'|'head'|'chest'|'weapon'|'booster', cost, tier, shield?, hp?,
//   frame?: key into LEGS / TORSOS / ARMS / THRUSTERS of data/kits.js (mass, bones and handling live there),
//   weapon?: { archetype, rounds: [keys of PROJECTILES, the first is loaded], canClash, clashBonusKnockback, ... } }
// Every arm, leg, head and chest has a shield and the armor below it (hp); both grow with the mass of the part. Arms and
// legs come in pairs: the numbers are those of one. Thrusters ride on the chest and have no armor of their own.
// Weapon archetypes:
//   gun     fires a round of data/projectiles.js. interval [s], default: the reload of the round; magazine shots, then
//           reload [s]; spread [rad]; kick: of the arm
//   rockets the salvo of the shoulder launcher (LAUNCHER in data/kits.js)
//   melee   one swing takes `time`, the next may start after `interval`. arc [rad]: how far it cuts, 0: a thrust. reach: the
//           length of the blade from the hand [street px]. from, to: the share of the swing in which it cuts
//   drones  a press releases a drone, up to `limit`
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
  // The weapons of the Cores (data/cores.js).
  { id: 'saber', name: 'Saber', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'melee', damage: 62, by: 'claw', time: 0.34, interval: 0.4, arc: 1.25, reach: 76, from: 0.22, to: 0.62, cells: 40, canClash: true, clashBonusKnockback: 720 } },
  { id: 'revolver', name: 'Revolver', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'gun', rounds: ['round'], interval: 0.3, magazine: 6, reload: 1.3, kick: 7, canClash: false, clashBonusKnockback: 0 } },
  { id: 'rotary-cannon', name: 'Rotary Cannon', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'gun', rounds: ['burst'], interval: 0.085, spread: 0.05, kick: 2.4, canClash: false, clashBonusKnockback: 0 } },
  { id: 'flamer', name: 'Flamer', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'gun', rounds: ['flame'], interval: 0.06, spread: 0.12, kick: 0.6, canClash: false, clashBonusKnockback: 0 } },
  { id: 'pike', name: 'Pike', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'melee', damage: 92, by: 'claw', time: 0.42, interval: 0.66, arc: 0, reach: 128, from: 0.3, to: 0.66, cells: 55, canClash: true, clashBonusKnockback: 760 } },
  { id: 'drone-pod', name: 'Drone Pod', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'drones', interval: 0.5, limit: 2, drone: { hp: 14, round: 'dart', power: 15, interval: 0.5, range: 260, speed: 300 }, canClash: false, clashBonusKnockback: 0 } },
  { id: 'jet-gauntlets', name: 'Jet Gauntlets', slot: 'weapon', cost: 0, tier: 1, weapon: { archetype: 'melee', damage: 30, by: 'crush', time: 0.17, interval: 0.18, arc: 0, reach: 34, from: 0.2, to: 0.8, cells: 24, canClash: true, clashBonusKnockback: 660 } },
  { id: 'light-arms', name: 'Light Arms', slot: 'arms', frame: 'light', cost: 0, tier: 1, shield: 20, hp: 16 },
  { id: 'standard-arms', name: 'Standard Arms', slot: 'arms', frame: 'standard', cost: 0, tier: 1, shield: 24, hp: 20 },
  { id: 'heavy-arms', name: 'Heavy Arms', slot: 'arms', frame: 'heavy', cost: 0, tier: 1, shield: 40, hp: 32 },
  { id: 'reverse-legs', name: 'Reverse-Joint Legs', slot: 'legs', frame: 'reverse', cost: 0, tier: 1, shield: 20, hp: 16 },
  { id: 'biped-legs', name: 'Biped Legs', slot: 'legs', frame: 'biped', cost: 0, tier: 1, shield: 24, hp: 20 },
  { id: 'armored-legs', name: 'Armored Legs', slot: 'legs', frame: 'armored', cost: 0, tier: 1, shield: 44, hp: 36 },
  { id: 'visor-head', name: 'Visor Head', slot: 'head', frame: 'scout', cost: 0, tier: 1, shield: 16, hp: 14 },
  { id: 'antenna-head', name: 'Antenna Head', slot: 'head', frame: 'assault', cost: 0, tier: 1, shield: 22, hp: 18 },
  { id: 'dome-head', name: 'Dome Head', slot: 'head', frame: 'fortress', cost: 0, tier: 1, shield: 34, hp: 28 },
  { id: 'scout-chest', name: 'Scout Chest', slot: 'chest', frame: 'scout', cost: 0, tier: 1, shield: 60, hp: 70 },
  { id: 'assault-chest', name: 'Assault Chest', slot: 'chest', frame: 'assault', cost: 0, tier: 1, shield: 80, hp: 110 },
  { id: 'fortress-chest', name: 'Fortress Chest', slot: 'chest', frame: 'fortress', cost: 0, tier: 1, shield: 130, hp: 170 },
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
