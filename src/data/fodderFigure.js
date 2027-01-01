// data/fodderFigure.js - the figure of fodder. Each part is one image built from tapered capsules, each of its pieces
// shows that image at a joint: the arms and the legs are one image, used twice. Lengths in game pixels.
// images: shapes [x0, y0, x1, y1, r0, r1, material, tone] from the joint, y down, later ones on top; a capsule that
// ends in a point is a triangle. Materials are the indices of render/pixel/materials.js: 0 armor, 1 plate, 2 dark,
// 3 joint, 4 metal, 5 glow. Limbs point along x. tone: 0..255, 170 is neutral.
// pieces: in drawing order; `part` is the id in data/enemies.js, key: see CARRIER in render/fx/partDamage.js.
export const FODDER_FIGURE = {
  images: {
    'torso-husk': [
      [-9, -23, -19, -32, 4, 0.5, 4, 130], [-13, -15, -24, -20, 4.5, 0.5, 4, 130], [-12, -8, -20, -8, 3.5, 0.5, 4, 130],
      [-3, -6, 4, -7, 7.5, 6.5, 2, 128], [5, -13, 17, -9, 4.5, 0.8, 4, 130],
      [-5, -16, 1, -15, 12, 11, 0], [-10, -17, -3, -8, 4.5, 6.5, 2, 128], [-9, -25, 3, -26, 2.6, 2.2, 2, 128],
      [4, -23, -1, -34, 4, 0.5, 2, 128], [5, -20, 20, -15, 8, 1, 0, 190], [3, -14, 12, -12.5, 2.8, 1.2, 2, 128],
      [7, -20, 15, -17, 3.4, 2, 2, 128], [9, -19.8, 14, -17.6, 1.7, 1.1, 5],
    ],
    'arm-husk': [
      [0, 0, 8, 2, 3, 2.8, 3, 130], [11, -1, 24, -7, 2.6, 0.4, 4], [11, 3, 23, 7, 2.6, 0.4, 4],
      [7, 1, 20, 0, 5.6, 0.8, 2, 128], [0, 0, 1, 0, 5, 4.6, 0], [6, -1.5, 12, -1, 2.6, 0.8, 0],
    ],
    'leg-husk': [
      [9, -3, 17, 1, 3, 2, 3, 130], [17, 3, 17.5, -10, 2.6, 0.5, 4], [17, 2, 17.5, 7, 2.4, 0.5, 4],
      [0, 0, 9, -3, 5.6, 3.8, 2, 128], [8, -5, 15, -2, 3.6, 0.8, 0],
    ],
  },
  pieces: [
    { id: 'arm-husk', key: 'arm1:husk', group: 'arm1', part: 'arms', far: true },
    { id: 'leg-husk', key: 'leg1:husk', group: 'leg1', part: 'legs', far: true },
    { id: 'torso-husk', key: 'torso:torso-husk', group: 'torso', part: 'torso', far: false },
    { id: 'leg-husk', key: 'leg0:husk', group: 'leg0', part: 'legs', far: false },
    { id: 'arm-husk', key: 'arm0:husk', group: 'arm0', part: 'arms', far: false },
  ],
  // hip, shoulder: joints; legs are as long as the hip is high. stride: one step, swing: of a leg [rad], lift: of the
  // leg in the air. jerk: how much of every step is a standstill. arm: angles at rest and raised for a blow [rad].
  // low: share of a downward angle without legs. raise: seconds from a blow to the raised arm, calm: until it hangs again.
  motion: { hip: 19.5, spread: 3, shoulder: [4, -15], stride: 30, swing: 0.55, lift: 4, jerk: 0.6, arm: [-0.75, 0.85, -1.1], low: 0.3, raise: 0.3, calm: 0.7 },
};
