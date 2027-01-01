// data/enemies.js - enemies: fodder, 3 elite archetypes, the boss.
// Fodder: dark silhouettes with glowing implants (never bare stick figures).
// Elites: machine parts as loot; boss: phases driven by destroyed parts (separate spec in the design doc).
// visual: one color per material, in the order of data/paints.js.
// Slice scope: one fodder type and one elite archetype ('mauler'). Stats only, no logic.
export const ENEMIES = {
  fodder: {
    id: 'fodder', name: 'Husk', hp: 30, speed: 62, w: 30, h: 44,
    gnawDamage: 7, gnawInterval: 0.45, contactDamage: 5, contactInterval: 0.8,
    visual: { flame: 'ice', colors: ['#272b38', '#37436c', '#1a272b', '#4d4b57', '#68849f', '#3fcbe4', '#111523', '#2c5c6b', '#1b3d53', '#84e1ed'] },
  },
  mauler: {
    id: 'mauler', name: 'Mauler', hp: 220, speed: 118, w: 52, h: 84,
    jumpVel: 760, meleeRange: 118, standoff: 70, meleeHeight: 110, meleeDamage: 16, meleeMomentum: 12000, telegraphHeight: 100, telegraphTime: 0.45,
    attackTime: 0.24, attackLunge: 540, recoverTime: 0.55, cooldownTime: 1.15,
    armor: [1, 0.7, 0.5, 0.35], // share of weapon damage that gets through with 0, 1, 2 or 3 parts left; falling rubble ignores it
    clashPartDamage: 25, launchedImpactDamage: 30,
    // Machine parts the elite can lose to a clash (DESIGN.md section 9).
    parts: [
      { id: 'jaw', name: 'Servo Jaw' },
      { id: 'maul-arm', name: 'Maul Arm' },
      { id: 'core', name: 'Plague Core' },
    ],
    visual: { flame: 'ember', colors: ['#48254e', '#802318', '#2f225a', '#4d4b57', '#98a2ae', '#e96873', '#231415', '#a47476', '#663441', '#e49da7'] },
  },
};
