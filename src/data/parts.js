// data/parts.js - mech parts and corruptions. Pure data, no imports.
// Part schema: { id, name, slot: 'arm'|'legs'|'torso'|'booster', cost, tier, maxHp,
//   frame?: key into LEGS / TORSOS / THRUSTERS of data/kits.js (mass, bones and handling live there),
//   weapon?: { archetype, canClash, clashBonusKnockback, ... } }
// Weapon archetypes 'cannon' and 'rockets' take their ballistics from data/kits.js; 'rifle' and 'maul' are
// plain projectiles: { damage, buildingDamageMult, cooldown, momentum, range, projectileSpeed }, speeds and
// range in street pixels, momentum in tonnes * body units / s (velocity change = momentum / mech mass).
// Armor follows the mass of a part: maxHp of the legs, torsos and boosters grows with it.
// 'arm' weapons fit both leftArm and rightArm.
// A corruption is a modifier attached to a part when it drops from an elite (deterministic cost, never a random malfunction):
//   { id, label, damageMult?, cooldownMult?, recoilMult?, scrapBonusMult?, aggroMult?, maxHpMult?, selfTorsoDamagePerShot?, vfxColor }
export const PARTS = [
  {
    id: 'arm-cannon', name: 'Arm Cannon', slot: 'arm', cost: 0, tier: 1, maxHp: 45,
    weapon: { archetype: 'cannon', canClash: false, clashBonusKnockback: 0 },
  },
  {
    id: 'shoulder-launcher', name: 'Shoulder Launcher', slot: 'arm', cost: 0, tier: 1, maxHp: 60,
    weapon: { archetype: 'rockets', canClash: true, clashBonusKnockback: 720 },
  },
  {
    id: 'pulse-rifle', name: 'Pulse Rifle', slot: 'arm', cost: 0, tier: 1, maxHp: 45,
    weapon: {
      archetype: 'rifle', damage: 12, buildingDamageMult: 0.6, cooldown: 0.13,
      momentum: 1500, range: 810, projectileSpeed: 900, canClash: false, clashBonusKnockback: 0,
    },
  },
  {
    id: 'clash-maul', name: 'Clash Maul', slot: 'arm', cost: 0, tier: 1, maxHp: 60,
    weapon: {
      archetype: 'maul', damage: 34, buildingDamageMult: 1.6, cooldown: 0.55,
      momentum: 6000, range: 160, projectileSpeed: 520, canClash: true, clashBonusKnockback: 720,
    },
  },
  { id: 'reverse-legs', name: 'Reverse-Joint Legs', slot: 'legs', frame: 'reverse', cost: 0, tier: 1, maxHp: 52 },
  { id: 'biped-legs', name: 'Biped Legs', slot: 'legs', frame: 'biped', cost: 0, tier: 1, maxHp: 70 },
  { id: 'armored-legs', name: 'Armored Legs', slot: 'legs', frame: 'armored', cost: 0, tier: 1, maxHp: 114 },
  { id: 'scout-torso', name: 'Scout Torso', slot: 'torso', frame: 'scout', cost: 0, tier: 1, maxHp: 82 },
  { id: 'assault-torso', name: 'Assault Torso', slot: 'torso', frame: 'assault', cost: 0, tier: 1, maxHp: 130 },
  { id: 'fortress-torso', name: 'Fortress Torso', slot: 'torso', frame: 'fortress', cost: 0, tier: 1, maxHp: 205 },
  { id: 'jump-thrusters', name: 'Jump Thrusters', slot: 'booster', frame: 'jump', cost: 0, tier: 1, maxHp: 33 },
  { id: 'standard-thrusters', name: 'Standard Thrusters', slot: 'booster', frame: 'standard', cost: 0, tier: 1, maxHp: 50 },
  { id: 'haul-thrusters', name: 'Haul Thrusters', slot: 'booster', frame: 'haul', cost: 0, tier: 1, maxHp: 75 },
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
