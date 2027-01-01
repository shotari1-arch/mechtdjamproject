// data/weaponFigures.js - the weapons of the Cores as pictures, built from tapered capsules. Lengths in game pixels.
// images: shapes [x0, y0, x1, y1, r0, r1, material, tone] from the hand, along x = where the arm points, y down; later ones
// on top, a capsule that ends in a point is a blade. Materials: the indices of render/pixel/materials.js - 0 armor, 1 plate,
// 2 dark, 3 joint, 4 metal, 5 glow, 6 rubber, 7 brass, 9 white. tone: 0..255, 170 is neutral.
// The names start with cannon (sits on the forearm), barrel (sits on that and kicks back) or hand (one piece, held).
// 'arm-cannon' has loaded pictures.
// Six barrels around an axle, seen from the side, turned by `phase` of the gap between two: the far ones darker and behind.
const miniBarrels = phase => [[-12, 0, 8, 0, 8.6, 8.6, 2, 140], ...[0, 1, 2, 3, 4, 5].map(k => (k + phase) * Math.PI / 3).sort((a, b) => Math.cos(a) - Math.cos(b)).map(a => [4, Math.sin(a) * 6.4, 54, Math.sin(a) * 6, 2.3, 2.1, 4, 150 + Math.cos(a) * 85 | 0]),
  [20, -6, 20, 6, 3, 3, 2, 120], [46, -6, 46, 6, 3.4, 3.4, 1, 180], [-9, -9, 2, -9, 2.4, 2.4, 7]];
export const WEAPON_FIGURES = {
  images: {
    'hand-saber': [[-7, 0, 8, 0, 2.6, 2.6, 2, 150], [7, -4.4, 7, 4.4, 1.9, 1.9, 4, 210], [8, 0, 68, 0, 3.6, 3.2, 5, 95], [66, 0, 80, -1, 3.2, 0.5, 5, 95], [9, 0, 75, -0.4, 2.3, 1.5, 5, 255]],
    'hand-shaft': [[-132, 0, 52, 0, 2, 2.2, 4, 120], [-132, 0, -124, 0, 2.8, 2.8, 2, 150], [-20, 0, -8, 0, 3, 3, 2, 140], [12, 0, 22, 0, 3, 3, 2, 140]],
    'hand-minigun': miniBarrels(0), 'hand-minigun1': miniBarrels(1 / 4), 'hand-minigun2': miniBarrels(2 / 4), 'hand-minigun3': miniBarrels(3 / 4),
    'hand-vortex': [[-12, 12, 0, 12, 7, 6, 0], [-8, 0, 12, 0, 9, 8.4, 2, 140], [10, 0, 36, 0, 8, 13, 4, 175], [16, -11, 30, -15, 2, 2.4, 1], [16, 11, 30, 15, 2, 2.4, 1], [37, -11, 37, 11, 4, 4, 9], [39, -7, 39, 7, 3.4, 3.4, 5, 200]],
    'cannon-minigun': [[-9, 1, 9, 0, 7.6, 8, 0], [-8, 8, 2, 10, 6, 5.4, 2, 140], [-6, 9, -1, 10, 3.4, 3, 7], [6, 0, 10, 0, 8.6, 8.6, 1], [-4, -7, 5, -7.5, 2, 1.6, 4, 200]],
    'barrel-minigun': [[9, -5, 38, -4.4, 2.2, 2, 4, 150], [9, 5, 38, 4.4, 2.2, 2, 4, 150], [9, 0, 41, 0, 2.6, 2.4, 4, 200], [17, -4, 17, 4, 3.2, 3.2, 2, 120], [34, -4, 34, 4, 3.4, 3.4, 7]],
    'cannon-vortex-cannon': [[-10, 1, 9, 0, 8, 8.4, 0], [-8, -8, 4, -9, 3, 2.6, 1], [-8, 9, 4, 9, 3, 2.6, 2, 140]],
    'barrel-vortex-cannon': [[8, 0, 30, 0, 6, 10, 4, 175], [31, -8, 31, 8, 3.2, 3.2, 9], [33, -5, 33, 5, 2.6, 2.6, 5, 200]],
    'cannon-flamer': [[-10, 2, 8, 1, 6.4, 5.6, 0], [-9, -6, 5, -7, 4.4, 4.2, 1], [-9, -6, -7, -6, 4.8, 4.8, 7], [3, 8, 12, 5, 1.8, 1.6, 6, 130], [-1, 1, 3, 1, 3, 3, 2, 120]],
    'barrel-flamer': [[7, 1, 24, 0, 3.4, 3, 4], [22, 0, 31, 0, 4.2, 6.2, 2, 140], [29, 0, 31, 0, 5, 5.2, 7], [26, 7, 32, 3.5, 1.5, 1, 4], [32, 1.6, 33, 1.6, 1.6, 1.6, 5]],
    'cannon-pike': [[-20, 0, 15, 0, 3, 3, 2, 140], [-22, 0, -17, 0, 4.4, 3.4, 7], [-5, 0, 6, 0, 4.4, 4.4, 6, 140], [12, 0, 15, 0, 4.4, 4.4, 1]],
    'barrel-pike': [[0, 0, 36, 0, 2.6, 2.4, 3, 150], [30, 0, 35, 0, 4.4, 3.4, 7], [33, 0, 47, 0, 4.6, 2.4, 4, 190], [45, 0, 57, 0, 2.6, 0.3, 4, 210], [33, 4, 27, 9, 2, 0.4, 4], [33, -4, 27, -9, 2, 0.4, 4], [35, 0, 46, 0, 1.3, 0.8, 5]],
    'cannon-drone-pod': [[-9, 0, 10, 0, 7.4, 7.4, 0], [-8, -8, 9, -8, 3.6, 3.6, 1], [-8, 8, 9, 8, 3.6, 3.6, 2, 140], [-3, -1, -3, 1, 4.4, 4.4, 4, 150]],
    'barrel-drone-pod': [[10, -6, 17, -6, 4.2, 4.2, 2, 120], [10, 5, 17, 5, 4.2, 4.2, 2, 120], [17, -6, 18, -6, 2.2, 2.2, 5], [17, 5, 18, 5, 2.2, 2.2, 5], [12, 0, 18, 0, 2, 2, 7]],
    'cannon-jet-gauntlets': [[-12, 0, 2, 0, 6.6, 8.4, 0], [-13, -6, -4, -7, 3.4, 4, 1], [-16, -6, -12, -6, 3.8, 3, 4], [-16, 5, -12, 5, 3.8, 3, 4], [-17, -6, -16, -6, 2, 2, 5], [-17, 5, -16, 5, 2, 2, 5]],
    'barrel-jet-gauntlets': [[2, 0, 11, 0, 8.6, 8, 4, 160], [12, -5.5, 16, -5.5, 3, 2.6, 7], [13, 0, 17, 0, 3, 2.6, 7], [12, 5.5, 16, 5.5, 3, 2.6, 7], [0, -8, 7, -8, 2.2, 1.8, 1]],
    drone: [[-7, 0, 6, 0, 4.6, 4.4, 0], [-9, -4, 7, -5, 1.5, 1.5, 2, 130], [-10, -6, -5, -6, 1.4, 1.4, 4, 210], [4, -6, 9, -6, 1.4, 1.4, 4, 210], [4, 3, 12, 4, 1.5, 1.3, 4, 150], [5, -1, 7, -1, 2.1, 2, 5], [-6, 4, -3, 7, 1.3, 0.8, 3, 130]],
  },
  // spare: seconds a cut stays in the air. long: how far from the hand it reaches; a pike: as far as its point. cut: its colors from the edge inward.
  trail: { time: 0.17, long: { saber: 84, fists: 46 }, cut: ['#ffffff', '#84e1ed', '#2f86c4'], riposte: ['#ffffff', '#ffd76a', '#e46b26'] },
};
// The pictures of barrels that turn, in order.
export const SPUN = { 'hand-minigun': ['hand-minigun', 'hand-minigun1', 'hand-minigun2', 'hand-minigun3'] };
// Weapon ids a painted arm (data/rigs.js) already carries: the arms, and the pictures it still needs.
const PAINTED_ARMS = { minigun: ['gunslinger', ['hand-minigun']], flamer: ['incendiary', []], pike: ['grasshopper', ['hand-shaft']], 'jet-gauntlets': ['jump', []], 'drone-pod': ['carrier', []], 'vortex-cannon': ['turbine', ['hand-vortex']] };
// How far some of them reach past the hand, in game pixels.
export const REACH = { 'hand-minigun': 54, 'hand-vortex': 42, barrel: 40, 'barrel-minigun': 41 };
// The pictures a weapon adds to the left arm: [behind the forearm, in front of it].
export function figureOf(id, arms) {
  const [own, left] = PAINTED_ARMS[id] || [];
  if (own === arms) return [left, []];
  if (id === 'saber') return [['hand-saber'], []];
  return WEAPON_FIGURES.images['cannon-' + id] ? [['barrel-' + id], ['cannon-' + id]] : [['barrel'], ['cannon']];
}
// And to the right arm: most of what it uses is part of the machine.
export const rightFigureOf = (id, arms) => (id !== 'minigun' ? [] : arms === 'gunslinger' ? ['hand-minigun'] : ['barrel-minigun', 'cannon-minigun']);
