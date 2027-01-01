// tests/surface.test.mjs - the surface under a foot is searched from the feet down.
import { SANDBOX } from '../src/data/waves.js';
import { CELL, surfaceBelow } from '../src/sim/buildings.js';
import { createGait, updateGait } from '../src/render/gait.js';
import { DT, block, check, run, sandbox } from './helpers.mjs';

const ground = SANDBOX.groundY;
{
  const s = sandbox([block(20, 2, 2), block(20, 2, 1, 5)]);
  const x = 20.5 * CELL;
  check('from above, the surface is the top cell', surfaceBelow(s.grid, x, 0) === ground - 6 * CELL);
  check('under an overhang, the surface is the roof below it', surfaceBelow(s.grid, x, ground - 3 * CELL) === ground - 2 * CELL);
  check('standing on a roof finds that roof', surfaceBelow(s.grid, x, ground - 2 * CELL) === ground - 2 * CELL);
  check('beside a building the surface is the street', surfaceBelow(s.grid, 19.5 * CELL, ground) === ground);
  check('outside the grid the surface is the street', surfaceBelow(s.grid, -50, 0) === ground);
}

function feetHeights(s, steps) {
  const gait = createGait();
  let highest = Infinity, lowest = -Infinity;
  run(s, steps, () => {
    updateGait(gait, s.mech, DT, (x, y) => surfaceBelow(s.grid, x, y));
    for (const f of gait.feet) { highest = Math.min(highest, f.y); lowest = Math.max(lowest, f.y); }
  });
  return { highest, lowest };
}
{
  const s = sandbox([block(20, 5, 8)]);
  s.input.right = true;
  check('walking into a wall keeps the feet on the street', feetHeights(s, 90).highest > ground - 20);
}
{
  const s = sandbox([block(10, 10, 6)]);
  s.mech.y = ground - 6 * CELL;
  s.mech.x = 20 * CELL + 10;
  check('a foot past a roof edge does not reach for the street', feetHeights(s, 30).lowest <= s.mech.y + 1);
}
