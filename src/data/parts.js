// data/parts.js - mech parts and corruptions. Pure data, no imports.
// Part schema: { id, name, slot: 'arm'|'legs'|'torso'|'booster', cost, tier, maxHp, mass,
//   weapon?: { archetype, damage, buildingDamageMult, cooldown, momentum, liftFactor, range, canClash, clashBonusKnockback },
//   stats?: {...}, visual: {...} }
// Weapon 'momentum' is fixed recoil momentum: the velocity change is momentum / mech mass,
// so a maul shot (11800) kicks a mass 40 / 59 / 80 build at 295 / 200 / 148 px/s.
// Legs 'speed' is the walk speed of a medium build in px/s; lighter and heavier builds scale it.
// Booster 'dashImpulse' works like momentum: dash speed is dashImpulse / mech mass.
// 'arm' weapons fit both leftArm and rightArm.
// A corruption is a modifier attached to a part when it drops from an elite (deterministic cost, never a random malfunction):
//   { id, label, damageMult?, cooldownMult?, recoilMult?, scrapBonusMult?, aggroMult?, maxHpMult?, selfTorsoDamagePerShot?, vfxColor }
export const PARTS = [
  {
    id: 'pulse-rifle', name: 'Pulse Rifle', slot: 'arm', cost: 0, tier: 1, maxHp: 45, mass: 6,
    weapon: {
      archetype: 'rifle', damage: 12, buildingDamageMult: 0.6, cooldown: 0.13,
      momentum: 5900, liftFactor: 0.45, range: 810, projectileSpeed: 900, canClash: false, clashBonusKnockback: 0,
    },
    visual: { body: '#8fa8bf', accent: '#57f7ff', length: 34 },
  },
  {
    id: 'clash-maul', name: 'Clash Maul', slot: 'arm', cost: 0, tier: 1, maxHp: 60, mass: 11,
    weapon: {
      archetype: 'maul', damage: 34, buildingDamageMult: 1.6, cooldown: 0.55,
      momentum: 11800, liftFactor: 0.45, range: 125, projectileSpeed: 520, canClash: true, clashBonusKnockback: 720,
    },
    visual: { body: '#b08d57', accent: '#ffb347', length: 30 },
  },
  {
    id: 'servo-legs', name: 'Servo Legs', slot: 'legs', cost: 0, tier: 1, maxHp: 70, mass: 14,
    stats: { speed: 170, jumpVel: 800, accel: 2600, strideLength: 84 },
    visual: { body: '#6e7f92', accent: '#57f7ff', upperLen: 30, lowerLen: 30 },
  },
  {
    id: 'plated-torso', name: 'Plated Torso', slot: 'torso', cost: 0, tier: 1, maxHp: 130, mass: 20,
    stats: {},
    visual: { body: '#9fb4c8', accent: '#ffb347', w: 40, h: 46 },
  },
  {
    id: 'ion-booster', name: 'Ion Booster', slot: 'booster', cost: 0, tier: 1, maxHp: 50, mass: 8,
    stats: { energy: 100, dashCost: 24, dashMinEnergy: 14.4, dashImpulse: 56000, dashTime: 0.16, ascendVel: 250, ascendDrain: 30, hoverDrain: 18, regen: 46, overheatReset: 35 },
    visual: { body: '#5d6d80', accent: '#7dd0ff', flame: '#7dd0ff' },
  },
];

export const CORRUPTIONS = [
  { id: 'overcharge', label: 'Overcharged coils', damageMult: 1.4, selfTorsoDamagePerShot: 4, vfxColor: '#ff4fd8' },
  { id: 'scrap-magnet', label: 'Scrap magnet', scrapBonusMult: 1.5, aggroMult: 1.3, vfxColor: '#ffd98a' },
];

export function partById(id) {
  for (const p of PARTS) if (p.id === id) return p;
  return null;
}
