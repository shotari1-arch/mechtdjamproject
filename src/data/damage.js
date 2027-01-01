// data/damage.js - how each kind of damage marks a part and how the part comes apart. Lengths in game pixels
// (a part is 20 to 45 of them long), times in seconds, speeds in game pixels per second. Pure data.
// An energy shield covers every part (its HP). While it holds, hits only ripple across it; the hit that breaks it is
// the first to reach the part and triggers the effect of its kind: the mark, then the break.
// volley: marks left by that hit. drain: share of a full shield that one hit takes on the damage range.
// hits: marks an unshielded part takes before it breaks. push: how hard the broken piece is thrown.
// gibs: how an enemy dies - pieces, their speed, char: share of blackened pixels, melt: seconds to dissolve.
export const DAMAGE = {
  bullet: { name: 'Bullets', volley: 7, drain: 0.1, gibs: { pieces: 2, push: 90, char: 0 }, hits: 9, hole: 1.3, rim: 0.9, soot: 2.6, scratches: 1, interval: 0.075, spread: 5, push: 55, spin: 3 },
  shell: { name: 'Shell', volley: 1, drain: 0.5, gibs: { pieces: 4, push: 300, char: 0.12 }, hits: 2, hole: 5.2, rim: 1.9, soot: 7, cracks: 4, heat: 0.45, push: 190, spin: 7 },
  laser: { name: 'Laser', volley: 1, drain: 0.03, gibs: { pieces: 2, push: 40, char: 0.1 }, cut: 0.6, core: 2.1, halo: 5, pierce: true, push: 16, spin: 1.1 }, // no hit count: it cuts where it goes
  plasma: { name: 'Plasma', volley: 1, drain: 0.34, gibs: { pieces: 1, push: 0, char: 0, melt: 1.2 }, hits: 3, hole: 4.6, rim: 1.9, soot: 4.5, drips: 3, run: 7, melt: 9, push: 30, spin: 2 }, // drips: of melted metal, run: how far
  blast: { name: 'Blast', volley: 1, drain: 0.5, gibs: { pieces: 8, push: 260, char: 0.55 }, hits: 2, radius: 17, bite: 5, cracks: 5, embers: 9, pieces: 7, push: 250, spin: 11 },
  crush: { name: 'Crush', volley: 1, drain: 0.5, gibs: { pieces: 3, push: 150, char: 0 }, hits: 2, radius: 13, depth: 8, cracks: 3, push: 130, spin: 6 },
  incendiary: { name: 'Fire', volley: 1, drain: 0.12, gibs: { pieces: 3, push: 90, char: 0.9 }, hits: 0, radius: 12, char: 0.3, paint: 0.56, embers: 6, push: 40, spin: 3 },
  // no hit count: fire chars and never cuts. char: soot of one hit, paint: patches above this burn off
  claw: { name: 'Claws', volley: 2, drain: 0.2, gibs: { pieces: 2, push: 80, char: 0 }, hits: 0, gashes: 3, length: 9, gap: 2.6, push: 60, spin: 5 }, // no hit count: claws only scratch
};
// A hot edge cools through white, yellow, orange and red to black.
// Plasma heat is blue instead. Both lists have the same length.
export const HEAT = { span: 2.4, cold: ['#07080f', '#111523', '#1b3d53', '#1d3f6b', '#2f86c4', '#3fcbe4', '#84e1ed', '#ffffff'], colors: ['#07080f', '#231415', '#5f1c15', '#be2e1c', '#e46b26', '#ff8b2e', '#ffd76a', '#fffaeb'] };
export const PIECES = { gravity: 800, bounce: 0.28, friction: 0.55, chip: 26 }; // chip: map pixels; smaller bits fly off as shards
// The look of the energy shield (render/pixel/shields.js). strong, weak: colors from dim to white,
// weak below that share of its strength. time: a hit lights it, burst: it flies apart [s].
export const SHIELD = { strong: ['#1d3f6b', '#2f86c4', '#3fcbe4', '#84e1ed', '#ffffff'], weak: ['#802318', '#c64f21', '#ff8b2e', '#ffd76a', '#fffaeb'], weakBelow: 0.35, time: 0.9, burst: 0.7 };
