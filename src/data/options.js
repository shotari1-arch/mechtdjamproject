// data/options.js - what the player can set: id, title, what it does, choices [value, label]. Pure data, no imports.
// The screen: ui/options.js, which also keeps the choices for the next visit.
export const OPTIONS = [
  { id: 'killCam', title: 'Kill cam', text: 'A moment for the fall of a big enemy. A dash or a hit on your mech ends it at once.', choices: [['off', 'Off'], ['boss', 'Bosses only'], ['all', 'Elites and bosses']] },
  { id: 'slow', title: 'Slow motion', text: 'Time slows down while the kill cam runs.', choices: [['off', 'Off'], ['on', 'On']] },
  { id: 'zoom', title: 'Zoom', text: 'The camera leaves your mech and closes in on the enemy.', choices: [['off', 'Off'], ['near', 'Near'], ['close', 'Close']] },
];
export const DEFAULTS = { killCam: 'all', slow: 'on', zoom: 'near' };
