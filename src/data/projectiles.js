// data/projectiles.js - every projectile type: how it flies, what it does on impact and how it looks. Pure data.
// by: the kind of damage it does, a key of DAMAGE in data/damage.js; it decides the marks it leaves, how a part
// breaks and how an enemy dies. Speeds and lengths in body units (190 = the mech's height), times in seconds.
// power: damage before the multipliers of WEAPON_EFFECT. blast: its radius. force: push on debris.
// pierce: share of a hit on a part of an elite that reaches its chest as well. burn: damage over time on whoever it hits directly.
// harm: what it takes from the shield of a mech part; only the shots of enemies have it.
// visual: effect = the explosion in render/fx/impacts.js; light: 1 fire, 6 ice blue.
export const PROJECTILES = {
  shell: {
    name: 'Shell', by: 'shell', momentum: 11500, reload: 1.05, launchSpeed: 2500, drop: 160,
    power: 210, blast: 74, force: 260, pierce: 0, burn: null,
    visual: { effect: 'shell', light: 1, glow: 120, pool: 76, flash: 120, rays: [[64, 34, 1, '#c64f21'], [40, 0, 2, '#e68f35'], [22, 0, 3, '#f2be4c'], [9, 0, 2, '#fffaeb']] },
  },
  rocket: {
    name: 'Rocket', by: 'blast', momentum: 1500, launchSpeed: 430, speed: 820, accel: 900, drop: 0, life: 4.5,
    power: 78, blast: 62, force: 150, pierce: 0, burn: null,
    guided: {
      after: 0.30, sag: 0.3,                          // [s], [rad/s] without a target
      turnRate: 4.2, turnRateMax: 16, closeTurn: 2.6, // [rad/s] far and near; near = closeTurn * speed / distance
      lockRange: 230, spread: [13, 11],               // an enemy this close to the cursor is tracked; offsets per rocket
    },
    visual: { effect: 'blast', light: 1, glow: 62, pool: 40, flash: 50, smoke: true },
  },
  // Slow, no drop, hardly any blast: made for armor, useless against a crowd or a wall.
  plasma: {
    name: 'Plasma', by: 'plasma', momentum: 5200, reload: 0.8, launchSpeed: 1500, drop: 0, life: 3,
    power: 90, blast: 34, force: 40, pierce: 0.4, burn: { time: 2.5, dps: 10 },
    visual: { effect: 'plasma', light: 6, glow: 130, pool: 88, flash: 90, rays: [[34, 12, 1, '#2f86c4'], [22, 0, 3, '#37a5cd'], [10, 0, 5, '#3fcbe4'], [6, 0, 3, '#ffffff']] },
  },
  // The rounds of the Cores' weapons (data/parts.js). small: a light round, its impact is a few sparks.
  round: {
    name: 'Round', by: 'shell', momentum: 2600, reload: 0.3, launchSpeed: 3400, drop: 30, life: 1.5, harm: 22,
    power: 118, blast: 22, force: 90, pierce: 0, burn: null,
    visual: { effect: 'small', light: 1, glow: 70, pool: 44, flash: 70, rays: [[46, 20, 1, '#c64f21'], [26, 0, 2, '#f2be4c'], [7, 0, 2, '#fffaeb']] },
  },
  burst: {
    name: 'Burst', by: 'shell', momentum: 420, reload: 0.085, launchSpeed: 2700, drop: 90, life: 0.9,
    power: 26, blast: 16, force: 60, pierce: 0, burn: null,
    visual: { effect: 'small', light: 1, glow: 44, pool: 30, flash: 44, rays: [[26, 8, 1, '#e68f35'], [8, 0, 2, '#fffaeb']] },
  },
  flame: {
    name: 'Flame', by: 'incendiary', momentum: 60, reload: 0.06, launchSpeed: 820, drop: -40, life: 0.34,
    power: 15, blast: 24, force: 20, pierce: 0, burn: { time: 3.5, dps: 11 },
    visual: { effect: 'flame', light: 1, glow: 70, pool: 54, flash: 0, rays: [], burns: true },
  },
  dart: {
    name: 'Dart', by: 'bullet', momentum: 0, launchSpeed: 1900, drop: 0, life: 0.5,
    power: 15, blast: 12, force: 20, pierce: 0, burn: null,
    visual: { effect: 'small', light: 6, glow: 34, pool: 22, flash: 26, rays: [[14, 3, 1, '#37a5cd'], [5, 0, 2, '#ffffff']] },
  },
  // The shots of a gunner: slow enough to step out of their way.
  slug: {
    name: 'Slug', by: 'shell', momentum: 5200, harm: 30, launchSpeed: 1050, drop: 0, life: 2,
    power: 90, blast: 48, force: 160, pierce: 0, burn: null,
    visual: { effect: 'blast', light: 1, glow: 84, pool: 54, flash: 80, rays: [[30, 12, 2, '#be2e1c'], [16, 0, 4, '#e93c25'], [8, 0, 2, '#f2be4c']] },
  },
  bolt: {
    name: 'Bolt', by: 'plasma', momentum: 2600, harm: 24, launchSpeed: 820, drop: 0, life: 2.5,
    power: 60, blast: 34, force: 40, pierce: 0, burn: null,
    visual: { effect: 'plasma', light: 6, glow: 110, pool: 76, flash: 80, rays: [[24, 8, 2, '#2f86c4'], [12, 0, 5, '#3fcbe4'], [5, 0, 3, '#ffffff']] },
  },
};
