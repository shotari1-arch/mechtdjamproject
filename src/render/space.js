// render/space.js - the three coordinate systems. Street pixels: the sim (y = groundY at the street).
// Body units: the mech body and all effects (y = 0 at the street). Game pixels: the picture.
import { CELL_UNITS, UNIT } from '../data/kits.js';
import { SANDBOX } from '../data/waves.js';
import { SCALE } from './pixel/palette.js';

export const TILE = CELL_UNITS * SCALE;               // edge of a building cell in game pixels
export const PER_STREET = SCALE / UNIT;               // game pixels per street pixel
export const WORLD_UNITS = SANDBOX.worldWidth / UNIT, WORLD_PX = SANDBOX.worldWidth * PER_STREET;
export const unitX = x => x / UNIT, unitY = y => (y - SANDBOX.groundY) / UNIT;         // street -> body units
export const pxX = x => x * PER_STREET, pxY = y => (y - SANDBOX.groundY) * PER_STREET; // street -> game pixels
export const streetX = px => px / PER_STREET, streetY = px => SANDBOX.groundY + px / PER_STREET;
