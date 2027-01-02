// data/cores.js - the Cores: what makes one mech fight differently from another. Pure data, no imports.
// A Core sits in the chest and is no target of its own. It brings the weapons of both arms (data/parts.js): weapon on the
// left, second on the right. And:
//   passive  always on. gain: multipliers that always hold, moving: only while it walks or flies, rules: see below.
//   active   the skill of the head, on its own key. cooldown [s]. needs: 'legs' = it moves the mech, so it takes a leg.
//   auto     the skill of the chest. It fires when its event happens and never because time has passed.
// A rule is { on: a trigger, kind: an effect, ... }; passives and automatic skills are the same kind of rule.
// Triggers, on.event (sim/cores.js):
//   breach  the shield of a part breaks      lost    a part comes off          hit     a blow of `least` damage or more
//   kill    an enemy dies (burning: on fire) dash    it dashes                 landing it lands at `least` units/s or faster
//   drone   one of its drones is destroyed   series  `hits` hits in a row, no more than `within` s apart (samePart: all on
//                                                    the same part, blade: only those of a melee weapon)
//   on.parts limits breach, lost and hit to these parts.
// Effects, kind (sim/skills.js); lengths and speeds in street pixels, times in seconds:
//   boost   multiplies gain for `time`: speed, regen, fireRate, reload, dashCost
//   wave    everything within `radius`: damage, speed away from the mech, burn
//   lunge   a charge along the aim, hitting whatever it passes     leap    a long jump in the direction of movement
//   slam    a dash in the air; the landing sends out `wave`        hop     a short jump away from the blow
//   volley  `shots` shots, `interval` apart, from both arms or one; elite: its own numbers
//   trail   drops a hazard every `gap` pixels for `time`
//   spread  lights others within `radius`, each with `chance`      focus   all drones attack one target
//   drone   releases a drone after `delay` for `energy`            riposte the next hit of a blade is stronger
//   charge  energy back, refresh: the dash is ready again
export const CORES = {
  duelist: {
    name: 'Duelist', weapon: 'saber', second: 'feather-blades',
    passive: {
      text: 'Three blade hits in a row ready a riposte: the next one is stronger, and so is a clash.',
      damage: 1.8, clash: 60, // a riposte multiplies the hit, or adds this much to the chest in a clash
      rules: [{ on: { event: 'series', hits: 3, within: 4, blade: true }, kind: 'riposte' }],
    },
    active: { name: 'Lunge', text: 'Charge forward and cut through everything in the way.', kind: 'lunge', cooldown: 5, needs: 'legs', speed: 900, time: 0.26, reach: 50, damage: 110, by: 'claw', knockback: 720 },
    auto: { name: 'Pulse', text: 'When a shield breaks, a pulse throws close enemies back.', on: { event: 'breach' }, kind: 'wave', look: 'pulse', radius: 150, damage: 0, speed: 620, by: 'crush' },
  },
  gunslinger: {
    name: 'Gunslinger', weapon: 'minigun', second: 'minigun',
    passive: {
      text: 'A kill or six hits in a row on the same part: faster fire and reload for a few seconds.',
      rules: [
        { on: { event: 'kill' }, kind: 'boost', time: 3.5, gain: { fireRate: 1.5, reload: 2 } },
        { on: { event: 'series', hits: 6, within: 0.8, samePart: true }, kind: 'boost', time: 3.5, gain: { fireRate: 1.5, reload: 2 } },
      ],
    },
    active: { name: 'Bullet storm', text: 'Both guns at full speed, whatever is left in them.', kind: 'volley', cooldown: 7, shots: 44, interval: 0.02, round: 'tracer', spread: 0.1, both: true, elite: { shots: 6, interval: 0.07, spread: 0.05 } },
    auto: { name: 'Last word', text: 'When a part comes off, one shot at the nearest enemy.', on: { event: 'lost' }, kind: 'volley', shots: 1, interval: 0, round: 'round', spread: 0, nearest: true },
  },
  turbine: {
    name: 'Turbine', weapon: 'vortex-cannon', second: 'core-beam',
    passive: {
      text: 'Movement and kills charge the energy faster.',
      moving: { regen: 1.8 },
      rules: [{ on: { event: 'kill' }, kind: 'charge', energy: 16 }],
    },
    active: { name: 'Overdrive', text: 'Faster fire and energy for a few seconds.', kind: 'boost', cooldown: 11, time: 4.5, gain: { fireRate: 1.7, regen: 2.5 } },
    auto: { name: 'Afterburner', text: 'When the shield of a leg breaks, a burst of speed.', on: { event: 'breach', parts: ['leftLeg', 'rightLeg'] }, kind: 'boost', time: 2, gain: { speed: 1.7 } },
  },
  incendiary: {
    name: 'Incendiary', weapon: 'flamer', second: 'fuel-mortar',
    passive: {
      text: 'Enemies on fire burn on, and dying they can light their neighbors.',
      rules: [{ on: { event: 'kill', burning: true }, kind: 'spread', radius: 90, chance: 0.5, by: 'incendiary', burn: { time: 3, dps: 11 } }],
    },
    active: { name: 'Fuel burst', text: 'Throw out fuel: an explosion all around that burns.', kind: 'wave', look: 'fire', cooldown: 8, radius: 165, damage: 45, speed: 260, by: 'incendiary', burn: { time: 4, dps: 12 } },
    auto: { name: 'Burning trail', text: 'When the shield of the chest breaks, fire behind the mech for a while.', on: { event: 'breach', parts: ['chest'] }, kind: 'trail', time: 4, gap: 16, hazard: { look: 'fire', radius: 26, life: 2.6, damage: 5, by: 'incendiary', burn: { time: 2, dps: 9 } } },
  },
  grasshopper: {
    name: 'Grasshopper', weapon: 'pike', second: 'javelins',
    passive: {
      text: 'Dashes cost less, and a kill makes the next one ready.',
      gain: { dashCost: 0.6 },
      rules: [{ on: { event: 'kill' }, kind: 'charge', energy: 14, refresh: true }],
    },
    active: { name: 'Leap', text: 'A long jump in the direction of movement.', kind: 'leap', cooldown: 4, needs: 'legs', speed: 470, rise: 430 },
    auto: { name: 'Spring back', text: 'A heavy blow to a leg makes it hop away.', on: { event: 'hit', parts: ['leftLeg', 'rightLeg'], least: 22 }, kind: 'hop', needs: 'legs', speed: 330, rise: 210 },
  },
  carrier: {
    name: 'Drone Carrier', weapon: 'drone-pod', second: 'shoulder-launcher',
    passive: { text: 'Two more drones, and each inherits part of the damage of the weapons the mech still has.', limit: 2, share: 0.2, rules: [] },
    active: { name: 'Focus fire', text: 'All drones attack the target under the cursor.', kind: 'focus', cooldown: 8, time: 5, fireRate: 1.6 },
    auto: { name: 'Spare drone', text: 'A lost drone is replaced after a moment for 20 energy.', on: { event: 'drone' }, kind: 'drone', delay: 1.5, energy: 20 },
  },
  jump: {
    name: 'Jump', weapon: 'jet-gauntlets', second: 'scatter-blast',
    passive: {
      text: 'A dash leaves a short wake of jet fire that hurts.',
      rules: [{ on: { event: 'dash' }, kind: 'trail', time: 0.3, gap: 14, hazard: { look: 'jet', radius: 24, life: 0.55, damage: 12, by: 'plasma' } }],
    },
    active: { name: 'Meteor', text: 'A second dash in the air; the landing strikes the ground.', kind: 'slam', cooldown: 5, needs: 'legs', speed: 640, time: 0.22, rise: 300, wave: { look: 'ground', radius: 170, damage: 90, speed: 420, by: 'crush' } },
    auto: { name: 'Shock landing', text: 'Every landing from a jump or a fall sends out a shock wave.', on: { event: 'landing', least: 260 }, kind: 'wave', look: 'ground', radius: 120, damage: 34, speed: 300, by: 'crush' },
  },
};
export const FIRST_CORE = 'duelist';
export const HAZARD = { interval: 0.25, limit: 60 }; // [s] between two bites of a fire on the ground; fires at once
