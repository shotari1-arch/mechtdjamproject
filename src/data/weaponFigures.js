// data/weaponFigures.js - the weapons of the Cores as pictures, built from tapered capsules. Lengths in game pixels.
// images: shapes [x0, y0, x1, y1, r0, r1, material, tone] from the hand, along x = where the arm points, y down; later ones
// on top, a capsule that ends in a point is a blade. Materials: the indices of render/pixel/materials.js - 0 armor, 1 plate,
// 2 dark, 3 joint, 4 metal, 5 glow, 6 rubber, 7 brass, 9 white. tone: 0..255, 170 is neutral.
// The names start with cannon (sits on the forearm), barrel (sits on that and kicks back) or hand (one piece, held).
// 'arm-cannon' has loaded pictures.
export const WEAPON_FIGURES = {
  images: {
    'hand-saber': [[-7, 0, 8, 0, 2.6, 2.6, 2, 150], [7, -4.4, 7, 4.4, 1.9, 1.9, 4, 210], [8, 0, 68, 0, 3.6, 3.2, 5, 95], [66, 0, 80, -1, 3.2, 0.5, 5, 95], [9, 0, 75, -0.4, 2.3, 1.5, 5, 255]],
    'hand-shaft': [[-132, 0, 52, 0, 2, 2.2, 4, 120], [-132, 0, -124, 0, 2.8, 2.8, 2, 150], [-20, 0, -8, 0, 3, 3, 2, 140], [12, 0, 22, 0, 3, 3, 2, 140]],
    'hand-revolver': [[-6, 0, 36, 0, 4.2, 3.8, 4, 190], [-4, 5, 24, 4.4, 2.2, 1.8, 2, 150], [32, 0, 37, 0, 5.2, 5.2, 2, 170], [33, -6.6, 36, -6.6, 1.5, 1.2, 9], [0, -4.4, 30, -4.2, 1.3, 1.2, 0]],
    'hand-rotary': [[-10, 11, 2, 11, 9, 9, 0], [-8, 11, 0, 11, 4.4, 4.4, 4, 200], [-4, 0, 10, 0, 9.6, 9.6, 2, 150], [6, -6.6, 50, -6, 3, 2.8, 4, 140], [6, 6.6, 50, 6, 3, 2.8, 4, 140], [6, 0, 54, 0, 3.4, 3.2, 4, 215], [22, -6, 22, 6, 3.8, 3.8, 2, 130], [45, -6, 45, 6, 4.4, 4.4, 1, 190]],
    'cannon-revolver': [[-8, 1, 6, 0, 5.6, 5.4, 0], [-9, 4, -3, 8, 3.4, 2.6, 6, 140], [4, 0, 11, 0, 7.4, 7.4, 4], [5, -4, 10, -4, 1.6, 1.6, 2, 110], [5, 0.5, 10, 0.5, 1.8, 1.8, 2, 110], [5, 5, 10, 5, 1.6, 1.6, 2, 110], [-4, -6, 1, -8, 2.4, 1, 7]],
    'barrel-revolver': [[8, -2, 35, -2, 3.6, 3.4, 4], [10, 2.6, 27, 2.4, 2.4, 2, 2, 130], [33, -2, 36, -2, 4.6, 4.6, 7], [30, -6.5, 33, -6.5, 1.3, 1, 1]],
    'cannon-rotary-cannon': [[-9, 1, 9, 0, 7.6, 8, 0], [-8, 8, 2, 10, 6, 5.4, 2, 140], [-6, 9, -1, 10, 3.4, 3, 7], [6, 0, 10, 0, 8.6, 8.6, 1], [-4, -7, 5, -7.5, 2, 1.6, 4, 200]],
    'barrel-rotary-cannon': [[9, -5, 38, -4.4, 2.2, 2, 4, 150], [9, 5, 38, 4.4, 2.2, 2, 4, 150], [9, 0, 41, 0, 2.6, 2.4, 4, 200], [17, -4, 17, 4, 3.2, 3.2, 2, 120], [34, -4, 34, 4, 3.4, 3.4, 7]],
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
  // spare: seconds a cut stays in the air. cut: its colors from the edge inward.
  trail: { time: 0.1, cut: ['#ffffff', '#84e1ed', '#2f86c4'], riposte: ['#ffffff', '#ffd76a', '#e46b26'] },
};
// Weapon ids a painted arm (data/rigs.js) already carries: the arms, the pictures it still needs, and those of the right arm.
const PAINTED_ARMS = { revolver: ['gunslinger', ['hand-revolver'], ['hand-revolver']], flamer: ['incendiary', []], pike: ['grasshopper', ['hand-shaft']], 'jet-gauntlets': ['jump', []], 'drone-pod': ['carrier', []], 'rotary-cannon': ['turbine', ['hand-rotary']] };
// How far some of them reach past the hand, in game pixels.
export const REACH = { 'hand-revolver': 37, 'hand-rotary': 54, barrel: 40 };
// The pictures a weapon adds: [behind the left forearm, in front of it, behind the right forearm].
export function figureOf(id, arms) {
  const [own, left, right = []] = PAINTED_ARMS[id] || [];
  if (own === arms) return [left, [], right];
  if (id === 'saber') return [['hand-saber'], [], []];
  return WEAPON_FIGURES.images['cannon-' + id] ? [['barrel-' + id], ['cannon-' + id], []] : [['barrel'], ['cannon'], []];
}
