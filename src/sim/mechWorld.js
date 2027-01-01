// sim/mechWorld.js - the street as the mech body sees it: body units, y = 0 at the street.
import { CELL_UNITS, UNIT, WEAPON_EFFECT } from '../data/kits.js';
import { damageCell, isSolid } from './buildings.js';

export const toBodyX = x => x / UNIT;
export const toBodyY = (state, y) => (y - state.grid.groundY) / UNIT;
export const toStreetX = x => x * UNIT;
export const toStreetY = (state, y) => state.grid.groundY + y * UNIT;

export function createMechWorld(state) {
  const col = x => Math.floor(x / CELL_UNITS), row = y => Math.floor(-y / CELL_UNITS);
  return {
    // Highest place to stand at x that is not above yMin: a roof, a floor open from above or the street.
    surface(x, yMin) {
      const grid = state.grid, c = col(x);
      for (let r = Math.min(grid.rows - 1, Math.floor(-yMin / CELL_UNITS) - 1); r >= 0; r--) {
        if (isSolid(grid, c, r) && !isSolid(grid, c, r + 1)) return -(r + 1) * CELL_UNITS;
      }
      return 0;
    },
    solid(x, y) {
      const c = col(x), r = row(y);
      return isSolid(state.grid, c, r) ? { col: c, row: r } : null;
    },
    hurt: (cell, damage, vx, vy) => damageCell(state, cell.col, cell.row, damage * WEAPON_EFFECT.cells, vx, vy),
  };
}
