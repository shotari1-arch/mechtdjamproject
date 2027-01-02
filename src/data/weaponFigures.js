// data/weaponFigures.js - how the weapons of the Cores look and where they sit on an arm. Lengths in game pixels.
// The weapons are painted pieces of data/figures/weapons.js, joined to the painted arms. Only light is drawn
// from images: capsules [x0, y0, x1, y1, r0, r1, material, tone] from the hand, along x = where the arm points, y down; later ones
// on top, a capsule that ends in a point is a blade. Materials: the indices of render/pixel/materials.js - 0 armor, 1 plate,
// 2 dark, 3 joint, 4 metal, 5 glow, 6 rubber, 7 brass, 9 white. tone: 0..255, 170 is neutral.
export const WEAPON_FIGURES = {
  images: {
    'hand-saber': [[-3, 0, 70, 0, 3.4, 3.2, 5, 95], [68, 0, 84, 0, 3.2, 0.5, 5, 95], [-2, 0, 78, 0, 2.3, 1.6, 5, 255]],
  },
  // A drone is a pod of the machine that carries it, with a gun of its own. Each piece: its picture, size, place from the middle [px], turn
  // [rad], aims: it follows the target. jets: where its two flames burn.
  drone: [{ id: 'hand-gun', size: 0.62, at: [1, 5], turn: 0, aims: true }, { id: 'carrier/pack:pod0', size: 0.86, at: [-3, -2], turn: 0.1 }],
  jets: [[-9, 5], [-3, 7]],
  // spare: seconds a cut stays in the air. long: how far from the hand it reaches; a pike: as far as its point. cut: its colors from the edge inward.
  trail: { time: 0.17, long: { saber: 84, fists: 46, strike: 26 }, cut: ['#ffffff', '#84e1ed', '#2f86c4'], riposte: ['#ffffff', '#ffd76a', '#e46b26'] },
};
// The pictures of barrels that turn, in order.
export const SPUN = { 'hand-minigun': ['hand-minigun', 'hand-minigun1', 'hand-minigun2', 'hand-minigun3'] };
// The arms that are painted for a weapon, and the moving piece of it they need, if any.
const OWN = { minigun: ['gunslinger', 'hand-minigun'], flamer: ['incendiary'], pike: ['grasshopper', 'hand-shaft'], 'jet-gauntlets': ['jump'], 'drone-pod': ['carrier'], 'scatter-blast': ['jump'] };
// What every other arm wears over its hand instead.
const WORN = { minigun: 'hand-drum', flamer: 'hand-nozzle', pike: 'hand-lance', 'jet-gauntlets': 'hand-gauntlet', 'drone-pod': 'hand-pod', 'vortex-cannon': 'hand-vortex', 'scatter-blast': 'hand-gun', 'arm-cannon': 'hand-gun', saber: 'hand-saber' };
const BEHIND = new Set(['hand-shaft', 'hand-saber', 'hand-lance']); // the fist closes around these
// How far they reach past the hand.
export const REACH = { 'hand-minigun': 44, 'hand-drum': 30, 'hand-nozzle': 23, 'hand-vortex': 31, 'hand-gun': 29, 'hand-gauntlet': 17, 'hand-pod': 10, 'hand-lance': 53 };
// Where the barrels turn in the drums of the gunslinger, from the elbow as painted: [left arm, right arm].
export const DRUMS = { gunslinger: [[39.4, 37.3], [-5.3, 39.8]] };
// The pieces a weapon adds to an arm: [behind the forearm, in front of it].
export function figureOf(id, arms) {
  const own = OWN[id] && OWN[id][0] === arms, piece = own ? OWN[id][1] : WORN[id];
  return !piece ? [[], []] : BEHIND.has(piece) ? [[piece], []] : [[], [piece]];
}
export const ownWeapon = (id, arms) => !!OWN[id] && OWN[id][0] === arms;
// The left arm of the jump machine is a gun; the right one carries a blade. So the left one fires for it.
export const firesLeft = (id, arms) => id === 'scatter-blast' && arms === 'jump';
