// tests/bodyScript.mjs - a fixed course for the mech body: a street with a low ledge, a roof and
// a breakable wall, and a list of timed orders. body.test.mjs replays it against stored joints.
const SIZE = 40; // edge of a course cell in body units; y = 0 is the street, rows grow upward

export function createCourse() {
  const hp = new Map();
  const fill = (c0, c1, r0, r1, v) => { for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) hp.set(c + ',' + r, v); };
  fill(6, 9, 0, 0, 500);   // ledge the legs step onto
  fill(18, 19, 0, 5, 30);  // thin wall a dash breaks
  fill(26, 34, 0, 3, 400); // building with a roof
  const at = (x, y) => Math.floor(x / SIZE) + ',' + Math.floor(-y / SIZE);
  return {
    surface(x, yMin) {
      const c = Math.floor(x / SIZE);
      for (let r = 12; r >= 0; r--) {
        const top = -(r + 1) * SIZE;
        if (top >= yMin && hp.has(c + ',' + r) && !hp.has(c + ',' + (r + 1))) return top;
      }
      return 0;
    },
    solid: (x, y) => (hp.has(at(x, y)) ? at(x, y) : null),
    hurt(cell, damage) {
      hp.set(cell, hp.get(cell) - damage);
      return hp.get(cell) <= 0 && hp.delete(cell);
    },
  };
}

// [step, order, value]
export const ORDERS = [
  [0, 'aim', [900, -150]], [5, 'move', 1], [60, 'cannon'], [110, 'rockets'], [150, 'dash', 1], [185, 'hit', [-420, -60]],
  [230, 'up', true], [262, 'up', false], [290, 'hover', true], [330, 'cannon'], [360, 'dash', 1], [395, 'hover', false],
  [396, 'down', true], [430, 'down', false], [450, 'move', -1], [520, 'aim', null], [560, 'up', true], [640, 'up', false],
  [660, 'move', 0], [740, 'knockDown', [500, -300]], [850, 'getUp'], [1000, 'move', 1], [1060, 'kit', 'light'], [1100, 'dash', -1],
];
export const STEPS = 1200;
export const SAMPLED = ['pelvis', 'head', 'hand1', 'tip', 'knee0', 'ankle0', 'ankle1', 'tiptoe1'];
