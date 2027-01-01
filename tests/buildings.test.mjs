// tests/buildings.test.mjs - body contact with cells, and support rules seen from the outside.
import { ENERGY } from '../src/data/kits.js';
import { CELL, damageCell, isSolid, recomputeSupport } from '../src/sim/buildings.js';
import { updateMech } from '../src/sim/mech.js';
import { DT, block, check, count, placeMech, run, sandbox, solidCells } from './helpers.mjs';

function onRoof(rows) {
  const s = sandbox([block(10, 12, rows)]);
  placeMech(s, 400);
  return s;
}

// --- Standing on a roof is as stable as standing on the street. ---
{
  const s = onRoof(5);
  let grounded = 0;
  const events = run(s, 120, () => { if (s.mech.grounded) grounded++; });
  check('mech standing on a roof stays grounded', grounded === 120);
  check('standing on a roof emits no LAND events', count(events, 'LAND') === 0);
}
{
  let accepted = 0;
  for (let delay = 0; delay < 10; delay++) {
    const s = onRoof(5);
    for (let i = 0; i < delay; i++) updateMech(s, DT);
    s.input.up = true;
    if (count(run(s, 30), 'TAKEOFF') === 1) accepted++;
  }
  check('a roof jump is accepted on every step', accepted === 10);
}
{
  const s = onRoof(5);
  s.mech.body.drive.energy = 0;
  run(s, 60);
  check('energy recharges at full rate on a roof', Math.abs(s.mech.energy - ENERGY.regenGround) < 1);
}

// --- Support rules. ---
{ // Cell (6, 3) leans on the column; (6, 2) only hangs from it.
  const s = sandbox([block(5, 1, 4), block(6, 1, 2, 2)]);
  damageCell(s, 5, 2, 999);
  check('cutting a column drops what it carried', !isSolid(s.grid, 5, 3) && !isSolid(s.grid, 6, 3));
}
{ // Overhang (6, 3) costs 1; (6, 2) has no side support and hangs from a cost-1 cell.
  const s = sandbox([block(5, 1, 4), block(6, 1, 1, 3), block(7, 1, 2, 2)]);
  recomputeSupport(s);
  check('a cell hanging below an overhang falls', isSolid(s.grid, 7, 3) && !isSolid(s.grid, 7, 2));
}
{ // Support is recomputed only when a cell dies: a scratch leaves an unsupported tip alone.
  const s = sandbox([block(5, 1, 4), block(6, 3, 1, 3)]);
  damageCell(s, 5, 0, 10);
  check('a damaged but living cell does not trigger a recompute', isSolid(s.grid, 8, 3) && s.debris.length === 0);
}
{ // Settled debris is visual only.
  const s = sandbox([block(40, 1, 5)]);
  damageCell(s, 40, 0, 999);
  const events = run(s, 120);
  check('fallen cells break up where they land', s.debris.length === 0 && count(events, 'DEBRIS_LAND') === 4);
  check('settled debris never becomes solid', solidCells(s) === 0 && count(events, 'COLLAPSE') === 1);
}
