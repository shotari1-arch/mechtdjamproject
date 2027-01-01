// data/enemies.js - enemies: fodder, 3 elite archetypes, the boss.
// Fodder: dark silhouettes with glowing implants (never bare stick figures).
// Elites: machine parts as loot; boss: phases driven by destroyed parts (separate spec in the design doc).
// Slice scope: one fodder type and one elite archetype ('mauler'). Stats only, no logic.
export const ENEMIES = {
  fodder: {
    id: 'fodder', name: 'Husk', hp: 30, speed: 62, w: 30, h: 44,
    gnawDamage: 14, gnawInterval: 0.45, contactDamage: 5, contactInterval: 0.8,
    visual: { body: '#15151f', implant: '#57f7ff' },
  },
  mauler: {
    id: 'mauler', name: 'Mauler', hp: 170, speed: 118, w: 52, h: 84,
    jumpVel: 760, meleeRange: 118, meleeHeight: 110, meleeDamage: 16, meleeKnockback: 260, telegraphHeight: 100, telegraphTime: 0.45,
    attackTime: 0.24, attackLunge: 540, recoverTime: 0.55, cooldownTime: 1.15,
    clashPartDamage: 25, launchedImpactDamage: 30,
    // Machine parts the elite can lose to a clash (DESIGN.md section 9).
    parts: [
      { id: 'jaw', name: 'Servo Jaw', hp: 30 },
      { id: 'maul-arm', name: 'Maul Arm', hp: 30 },
      { id: 'core', name: 'Plague Core', hp: 40 },
    ],
    visual: { body: '#1d1d2b', implant: '#ff4fd8', accent: '#8a93a6' },
  },
};
