// data/projectiles.js - every projectile type: how it flies, what it does on impact and how it looks. Pure data.
// by: the kind of damage it does, a key of DAMAGE in data/damage.js; it decides the marks it leaves, how a part
// breaks and how an enemy dies. Speeds and lengths in body units (190 = the mech's height), times in seconds.
// power: damage before the multipliers of WEAPON_EFFECT. blast: its radius. force: push on debris.
// pierce: share of a hit on a part of an elite that reaches its chest as well. burn: damage over time on whoever it hits directly.
// harm: what it takes from the shield of a mech part; only the shots of enemies have it.
// through: it hits everyone within `width` once and flies on. shove: [px/s] on whoever it hits. leaves: a fire where it lands.
// visual: effect = the explosion in render/fx/impacts.js; light: 1 fire, 6 ice blue; shape: a picture in render/scene/shots.js
// instead of rays.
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
  tracer: {
    name: 'Tracer', by: 'bullet', momentum: 90, reload: 0.05, launchSpeed: 3000, drop: 60, life: 0.55,
    power: 12, blast: 12, force: 40, pierce: 0, burn: null,
    visual: { effect: 'small', light: 1, glow: 60, pool: 34, flash: 78, rays: [[104, 20, 1, '#e46b26'], [70, 8, 3, '#f2be4c'], [40, 0, 1, '#fffaeb'], [8, -4, 3, '#fffaeb']] },
  },
  feather: {
    name: 'Feather Blade', by: 'claw', momentum: 260, launchSpeed: 1500, drop: 0, life: 0.5,
    power: 98, blast: 14, force: 60, pierce: 0, burn: null,
    visual: { effect: 'slash', light: 6, glow: 60, pool: 30, flash: 0, shape: 'feather' },
  },
  vortex: { // a ring of air: it goes through a crowd and sweeps it along
    name: 'Vortex', by: 'crush', momentum: 5600, reload: 0.55, launchSpeed: 760, drop: 0, life: 0.95, through: true, width: 30, shove: 330,
    power: 155, blast: 46, force: 260, pierce: 0, burn: null,
    visual: { effect: 'gust', light: 6, glow: 90, pool: 60, flash: 60, shape: 'vortex' },
  },
  canister: {
    name: 'Fuel Canister', by: 'incendiary', momentum: 1900, launchSpeed: 600, drop: 1500, life: 4,
    power: 92, blast: 62, force: 120, pierce: 0, burn: { time: 3, dps: 11 },
    leaves: { look: 'fire', radius: 38, life: 4.5, damage: 4, by: 'incendiary', burn: { time: 2, dps: 9 } },
    visual: { effect: 'blast', light: 1, glow: 70, pool: 44, flash: 60, smoke: true, shape: 'canister' },
  },
  javelin: {
    name: 'Javelin', by: 'claw', momentum: 2100, launchSpeed: 2100, drop: 30, life: 0.7, through: true, width: 8, shove: 90,
    power: 195, blast: 18, force: 120, pierce: 0, burn: null,
    visual: { effect: 'slash', light: 6, glow: 80, pool: 44, flash: 40, shape: 'javelin' },
  },
  pellet: { // gone after a few steps
    name: 'Pellet', by: 'bullet', momentum: 1250, launchSpeed: 2300, drop: 0, life: 0.13,
    power: 40, blast: 12, force: 90, pierce: 0, burn: null,
    visual: { effect: 'small', light: 1, glow: 60, pool: 40, flash: 54, rays: [[26, 6, 2, '#e46b26'], [10, 0, 2, '#fffaeb']] },
  },
  flame: {
    name: 'Flame', by: 'incendiary', momentum: 60, reload: 0.06, launchSpeed: 820, drop: -40, life: 0.47,
    power: 28, blast: 24, force: 20, pierce: 0, burn: { time: 3.5, dps: 11 },
    visual: { effect: 'flame', light: 1, glow: 70, pool: 54, flash: 0, rays: [], burns: true },
  },
  dart: {
    name: 'Dart', by: 'bullet', momentum: 0, launchSpeed: 1900, drop: 0, life: 0.5,
    power: 19, blast: 12, force: 20, pierce: 0, burn: null,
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
