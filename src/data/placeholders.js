// data/placeholders.js - plain stand-ins for the towers, the beacon of a free place, the carrier and the drones, until they are painted.
// One picture per thing: a body, and a gun where something turns. A painted picture takes the name of the one it replaces; who uses
// them: data/towerFigures.js and WEAPON_FIGURES.drone in data/weaponFigures.js.
// Shapes: capsules [x0, y0, x1, y1, r0, r1, material, tone] in game pixels from the middle of a body or the breech of a gun, y down; later
// ones on top. Materials: 0 blue armor, 2 dark, 4 metal, 5 light, 9 white. The number of equal elements is the level of a tower.
const ball = (x, y, r, material, tone = 170) => [x - 0.1, y, x + 0.1, y, r, r, material, tone];
const both = ([x0, y0, x1, y1, ...rest]) => [[x0, y0, x1, y1, ...rest], [-x0, y0, -x1, y1, ...rest]]; // on either side

// Sentry: a round head, as many barrels as levels.
const head = [...both([10, 2, 29, 4, 5, 6, 2]), ball(0, 17, 10, 2), ball(0, 0, 20, 9), [-10, -12, 10, -12, 8, 8, 0], [-8, 1, 8, 1, 2.6, 2.6, 5, 220]];
const barrel = y => [[0, y, 32, y, 3, 3, 4], [30, y, 36, y, 4.4, 4.4, 2]];
// Arc coil: a mast with a ball of light below, as many rings as levels.
const ring = y => [-19, y, 19, y, 4.6, 4.6, 0];
const mast = [...both([2, -12, 27, 10, 4, 6, 2]), [0, -32, 0, 24, 6, 6, 2], ball(0, -36, 9, 9), ball(0, 33, 10, 5, 210)];
// Relay: a crystal in a white shell, as many pairs of fins as levels.
const shell = [[0, -20, 0, 16, 8, 12, 9], [0, -12, 0, 10, 3, 4, 5, 220]];
const fins = [[11, 2, 32, -8, 6, 2, 0], [9, -10, 24, -32, 6, 2, 0], [10, 12, 27, 22, 6, 2, 0]].map(both);

export const PLACEHOLDERS = {
  'tower-gun-1': head,
  'tower-gun-2': [...both([24, -4, 29, 8, 8, 8, 0]), ...head],
  'tower-gun-3': [...both([24, -4, 29, 8, 8, 8, 0]), ...both([12, -16, 24, -36, 6, 2, 9]), ...head],
  'tower-gun-barrel-1': [ball(0, 0, 7, 2), ...barrel(0)],
  'tower-gun-barrel-2': [ball(0, 0, 8, 2), ...barrel(-5), ...barrel(5)],
  'tower-gun-barrel-3': [ball(0, 0, 10, 2), ...barrel(-9), ...barrel(9), ...barrel(0)],
  'tower-arc-1': [...mast, ring(6)],
  'tower-arc-2': [...mast, ring(6), ring(-7)],
  'tower-arc-3': [...mast, ring(6), ring(-7), ring(-20)],
  'tower-relay-1': [...fins[0], ...shell],
  'tower-relay-2': [...fins[0], ...fins[1], ...shell],
  'tower-relay-3': [...fins[0], ...fins[1], ...fins[2], ...shell],
  'tower-free': [ball(0, 0, 8, 2), ball(0, 0, 4, 5, 220)],
  // Seen from the side, its nose to the right.
  carrier: [[-58, -10, -74, -32, 8, 4, 0], [-44, 12, -44, 22, 12, 9, 2], [38, 12, 38, 22, 12, 9, 2], [-58, -4, 54, 2, 13, 17, 9], [-40, -14, 30, -14, 7, 7, 0], [50, -5, 63, 1, 7, 6, 5, 120], [-30, 12, 24, 14, 5, 5, 2]],
  drone: [[-9, -5, -17, -15, 4, 1.5, 0], [-9, 1, 8, 0, 8, 7, 9], [-6, -5, 4, -5, 3.5, 3.5, 0], ball(10, 0, 2.6, 5, 220)],
  'drone-gun': [ball(0, 0, 4, 2), [0, 0, 17, 0, 2.2, 2.2, 4]],
};
