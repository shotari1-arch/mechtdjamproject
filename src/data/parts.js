// data/parts.js - czesci mecha i skazenia. Czyste dane, zero importow.
// Schemat czesci: { id, name, slot: 'arm'|'legs'|'torso'|'booster', cost, tier, maxHp, mass,
//   weapon?: { archetype, damage, buildingDamageMult, cooldown, recoil, range, canClash, clashBonusKnockback },
//   stats?: {...}, visual: {...} }
// Bronie slotu 'arm' pasuja do leftArm i rightArm.
// Skazenie to modyfikator doklejany przy dropie z elity (deterministyczna cena, nie losowa usterka):
//   { id, label, damageMult?, cooldownMult?, recoilMult?, scrapBonusMult?, aggroMult?, maxHpMult?, selfTorsoDamagePerShot?, vfxColor }
export const PARTS = [];
export const CORRUPTIONS = [];
