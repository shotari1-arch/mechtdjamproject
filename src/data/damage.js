// data/damage.js - how each kind of damage marks a part and how the part comes apart. Lengths in game pixels
// (a part is 20 to 45 of them long), times in seconds, speeds in game pixels per second. Pure data.
// hits: marks of this kind a part takes before it breaks. push: how hard the broken piece is thrown.
export const DAMAGE = {
  bullet: { name: 'Bullets', hits: 9, hole: 1.3, rim: 0.9, soot: 2.6, scratches: 1, interval: 0.075, spread: 5, push: 55, spin: 3 },
  shell: { name: 'Shell', hits: 2, hole: 5.2, rim: 1.9, soot: 7, cracks: 4, heat: 0.45, push: 190, spin: 7 },
  laser: { name: 'Laser', cut: 0.6, core: 2.1, halo: 5, pierce: true, push: 16, spin: 1.1 }, // no hit count: it cuts where it goes
  blast: { name: 'Blast', hits: 2, radius: 17, bite: 5, cracks: 5, embers: 9, pieces: 7, push: 250, spin: 11 },
  crush: { name: 'Crush', hits: 2, radius: 13, depth: 8, cracks: 3, push: 130, spin: 6 },
};
// A hot edge cools through white, yellow, orange and red to black.
export const HEAT = { span: 2.4, colors: ['#07080f', '#231415', '#5f1c15', '#be2e1c', '#e46b26', '#ff8b2e', '#ffd76a', '#fffaeb'] };
export const PIECES = { gravity: 800, bounce: 0.28, friction: 0.55, chip: 26 }; // chip: map pixels; smaller bits fly off as shards
