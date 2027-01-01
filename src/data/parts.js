// data/parts.js - mech parts and corruptions. Pure data, no imports.
// Part schema: { id, name, slot: 'arm'|'legs'|'torso'|'booster', cost, tier, maxHp, mass,
//   weapon?: { archetype, damage, buildingDamageMult, cooldown, recoil, range, canClash, clashBonusKnockback },
//   stats?: {...}, visual: {...} }
// 'arm' weapons fit both leftArm and rightArm.
// A corruption is a modifier attached to a part when it drops from an elite (deterministic cost, never a random malfunction):
//   { id, label, damageMult?, cooldownMult?, recoilMult?, scrapBonusMult?, aggroMult?, maxHpMult?, selfTorsoDamagePerShot?, vfxColor }
export const PARTS = [];
export const CORRUPTIONS = [];
