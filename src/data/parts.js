// data/parts.js - mech parts and corruptions. Pure data, no imports.
// Part schema: { id, name, slot: 'arms'|'legs'|'head'|'chest'|'weapon'|'booster', cost, tier, shield?, hp?,
//   frame?: key into LEGS / TORSOS / ARMS / THRUSTERS of data/kits.js (mass, bones and handling live there),
//   weapon?: { archetype, rounds: [keys of PROJECTILES, the first is loaded], canClash, clashBonusKnockback, ... } }
// Every arm, leg, head and chest has a shield and the armor below it (hp); both grow with the mass of the part. Arms and
// legs come in pairs: the numbers are those of one. Thrusters ride on the chest and have no armor of their own.
// Weapon archetypes 'cannon' and 'rockets' fire the rounds of data/projectiles.js.
// A corruption is a modifier attached to a part when it drops from an elite (deterministic cost, never a random malfunction):
//   { id, label, damageMult?, cooldownMult?, recoilMult?, scrapBonusMult?, aggroMult?, maxHpMult?, selfTorsoDamagePerShot?, vfxColor }
export const PARTS = [
  {
    id: 'arm-cannon', name: 'Arm Cannon', slot: 'weapon', cost: 0, tier: 1,
    weapon: { archetype: 'cannon', rounds: ['shell', 'plasma'], canClash: false, clashBonusKnockback: 0 },
  },
  {
    id: 'shoulder-launcher', name: 'Shoulder Launcher', slot: 'weapon', cost: 0, tier: 1,
    weapon: { archetype: 'rockets', rounds: ['rocket'], canClash: true, clashBonusKnockback: 720 },
  },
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
