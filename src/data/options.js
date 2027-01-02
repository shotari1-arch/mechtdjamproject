// data/options.js - what the player can set: id, title, what it does, choices [value, label]. Pure data, no imports.
// The screen: ui/options.js, which also keeps the choices for the next visit.
export const OPTIONS = [
  { id: 'killCam', title: 'Kill cam', text: 'A moment for the fall of a big enemy. A dash or a hit on your mech ends it at once.', choices: [['off', 'Off'], ['boss', 'Bosses only'], ['all', 'Elites and bosses']] },
  { id: 'slow', title: 'Slow motion', text: 'The speed of time while the kill cam runs. The lower, the longer it takes.', choices: [['off', 'Off'], ['0.25', '0.25'], ['0.5', '0.5'], ['0.75', '0.75']] },
  { id: 'zoom', title: 'Zoom', text: 'The camera leaves your mech and closes in on the enemy.', choices: [['off', 'Off'], ['near', 'Near'], ['close', 'Close']] },
];
export const DEFAULTS = { killCam: 'all', slow: '0.25', zoom: 'near' };
