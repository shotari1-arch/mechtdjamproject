// data/economy.js - scrap: what it starts with, what brings it in, what it pays for; the hangar, the call for help and
// how the pressure grows. Prices in scrap, times in seconds. Pure data, no imports.

// The first two towers, or one of the second level. A raider is small change, an elite pays a quarter of a tower; the
// towers earn as much with a kill as the mech does.
export const SCRAP = { start: 220, bounty: { fodder: 3, elite: 24 } };

// The price of a part: `full` for all of its armor, so a scratch costs little, and `rebuild` on top when it was lost.
// Without the scrap for everything the legs come first, and half of the scrap buys half of the armor.
// spare: a lost leg comes back for nothing with this share of its armor - nobody is stuck without scrap.
export const REPAIR = {
  order: ['leftLeg', 'rightLeg', 'chest', 'leftArm', 'rightArm', 'head'],
  full: { leftLeg: 14, rightLeg: 14, chest: 30, leftArm: 14, rightArm: 14, head: 10 },
  rebuild: { leftLeg: 8, rightLeg: 8, chest: 0, leftArm: 8, rightArm: 8, head: 6 },
  spare: 0.3,
};

// hp: of the gate. Every raider that gets in tears off `breach`. wall: scrap for one point of it.
export const HANGAR = { hp: 100, breach: 5, wall: 0.8, zone: 200 }; // zone: the mech can be served up to this x

// The carrier that takes the mech home: on its way for `arrive`, then it lifts for `lift`. Damage to the armor of the mech
// drives it away, a hit on a shield does not.
export const CARRIER = { arrive: 1.3, lift: 1.5, height: 190, pull: 130, cooldown: 40, retry: 8 };

// Every `every` seconds the pressure goes up by one level: raiders come `rate` times as often, elites `elites` times.
export const THREAT = { every: 60, rate: 1.16, elites: 1.08, top: 9, crowd: 1.5 }; // top: last level that adds anything, crowd: more raiders at once per level
