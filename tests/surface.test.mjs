// tests/surface.test.mjs - the surface under a foot is searched from the feet down.
import { CELL_UNITS } from '../src/data/kits.js';
import { SANDBOX } from '../src/data/waves.js';
import { CELL, surfaceBelow } from '../src/sim/buildings.js';
import { block, check, placeMech, run, sandbox } from './helpers.mjs';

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

// The same street seen by the mech body, in its own units.
{
  const s = sandbox([block(20, 2, 2), block(20, 2, 1, 5)]), world = s.mech.body.world;
  const x = 20.5 * CELL_UNITS;
  check('the body lands on the top cell', world.surface(x, -1e6) === -6 * CELL_UNITS);
  check('a step finds the roof under an overhang', world.surface(x, -3 * CELL_UNITS) === -2 * CELL_UNITS);
  check('a roof is not pulled up from the street', world.surface(x, -0.5 * CELL_UNITS) === 0);
}
function feetHeights(s, steps) {
  let highest = Infinity, lowest = -Infinity;
  run(s, steps, () => { for (const f of s.mech.body.feet) { highest = Math.min(highest, f.y); lowest = Math.max(lowest, f.y); } });
  return { highest, lowest };
}
{
  const s = sandbox([block(20, 5, 8)]);
  placeMech(s, 480);
  s.input.right = true;
  check('walking into a wall keeps the feet on the street', feetHeights(s, 120).highest > -30);
}
{
  const s = sandbox([block(10, 10, 6)]);
  placeMech(s, 19.6 * CELL);
  check('a foot past a roof edge does not reach for the street', feetHeights(s, 30).lowest <= -6 * CELL_UNITS + 2);
}
