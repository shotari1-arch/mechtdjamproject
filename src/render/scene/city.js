// render/scene/city.js - the buildings of the street grid as pictures: one canvas per building, repainted
// only where cells broke or cracked, a second canvas for everything that shines, and its halo on the walls.
import { SANDBOX_LAYOUT } from '../../data/waves.js';
import { CELL } from '../../sim/buildings.js';
import { lightPool } from '../pixel/sprites.js';
import { makeCanvas, seededRandom } from '../pixel/palette.js';
import { TILE, pxX, pxY } from '../space.js';
import { WALLS, drawRoof, kindOf, paintTile, shines, tileName, wearOf } from './tiles.js';

const tile = new ImageData(32, 32), tilePx = new Uint32Array(tile.data.buffer), glowTile = new ImageData(32, 32), glowPx = new Uint32Array(glowTile.data.buffer);
const HALO = 40;

export function createCity(grid, layout = SANDBOX_LAYOUT) {
  const rng = seededRandom(7);
  const buildings = layout.map((b, i) => {
    const cols = b.w, rows = b.h, tanks = new Set((b.explosiveCells || []).map(([x, y]) => x + ',' + y)), n = cols * rows;
    const q = { id: i + 1, cols, rows, col: b.col, row: b.row, style: b.style || 0, damaged: false, names: new Array(n), seeds: new Uint16Array(n), seen: new Int8Array(n).fill(-2), lit: new Set(), halo: null, sign: undefined,
      x: Math.round(b.col * TILE), y: -(b.row + rows) * TILE, w: cols * TILE, h: rows * TILE, canvas: makeCanvas(cols * TILE, rows * TILE), glow: makeCanvas(cols * TILE, rows * TILE) };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c; q.seeds[i] = rng() * 65535; q.names[i] = tileName(c, r, rows, tanks.has(c + ',' + (rows - 1 - r)), q.seeds[i]); }
    q.g = q.canvas.getContext('2d'); q.gg = q.glow.getContext('2d');
    q.cell = (c, r) => (q.row + rows - 1 - r) * grid.cols + q.col + c; // index in the street grid
    q.alive = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && grid.mat[q.cell(c, r)] > 0;
    return q;
  });
  const city = { grid, buildings, fallen: new Map() };
  for (const q of buildings) refresh(city, q);
  return city;
}

// Kind of the tile at a cell of the street grid, whether or not it still stands.
export function tileKind(city, col, row) {
  const b = buildingAt(city, col, row);
  return b ? kindOf(b.names[(b.rows - 1 - (row - b.row)) * b.cols + col - b.col], b.style) : WALLS[1];
}
const buildingAt = (city, col, row) => city.buildings.find(b => col >= b.col && col < b.col + b.cols && row >= b.row && row < b.row + b.rows);

const describe = (b, c, r, wear, alone) => {
  const i = r * b.cols + c, name = alone && b.names[i] !== 'boom' ? 'wallc' : b.names[i];
  return { name, style: b.style, seed: b.seeds[i], wear, c, r, cols: b.cols, damaged: b.damaged, alone, alive: alone ? () => false : b.alive, lit: !wear && shines(name) };
};

// Repaints the cells whose look changed, and their neighbors (edges tear).
function refresh(city, b) {
  const { grid } = city, dirty = new Set(), first = b.seen[0] === -2;
  for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) {
    const i = r * b.cols + c, k = b.cell(c, r), level = grid.mat[k] ? wearOf(grid.hp[k] / grid.maxHp[k]) : -1;
    if (level === b.seen[i]) continue;
    b.seen[i] = level;
    for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (c + x >= 0 && c + x < b.cols && r + y >= 0 && r + y < b.rows) dirty.add(i + x + y * b.cols);
  }
  if (!dirty.size) return;
  if (!first) b.damaged = true;
  for (const i of dirty) {
    const c = i % b.cols, r = i / b.cols | 0, k = b.cell(c, r), was = b.lit.delete(i);
    if (!grid.mat[k]) {
      if (was) b.halo = null;
      b.g.clearRect(c * TILE, r * TILE, TILE, TILE); b.gg.clearRect(c * TILE, r * TILE, TILE, TILE);
      continue;
    }
    const q = describe(b, c, r, b.seen[i], false);
    if (q.lit) b.lit.add(i);
    if (q.lit !== was) b.halo = null;
    paintTile(q, tilePx, glowPx);
    b.g.putImageData(tile, c * TILE, r * TILE); b.gg.putImageData(glowTile, c * TILE, r * TILE);
  }
}

export const inView = (b, x0, x1) => b.x + b.w > x0 && b.x < x1;
export function drawCity(g, city, x0, x1) {
  for (const b of city.buildings) {
    refresh(city, b);
    if (!inView(b, x0, x1)) continue;
    g.drawImage(b.canvas, b.x, b.y);
    for (let c = 0; c < b.cols; c++) if (b.seen[c] === 0) drawRoof(g, b.style, b.seeds[c], b.x + c * TILE, b.y, c === b.cols - 1 || b.seen[c + 1] !== 0);
  }
}

// Cells on their way down.
export function drawFalling(g, city, debris, x0, x1) {
  for (const d of debris) {
    const x = Math.round(pxX(d.x)), y = Math.round(pxY(d.y)), col = Math.round(d.x / CELL), key = col + ',' + d.height;
    if (x < x0 - TILE || x > x1) continue;
    if (!city.fallen.has(key)) city.fallen.set(key, bakeFallen(city, col, d.height));
    g.drawImage(city.fallen.get(key), x, y);
  }
}
function bakeFallen(city, col, row) {
  const canvas = makeCanvas(TILE, TILE), b = buildingAt(city, col, row);
  if (!b) return canvas;
  paintTile(describe(b, col - b.col, b.rows - 1 - (row - b.row), 2, true), tilePx, glowPx);
  canvas.getContext('2d').putImageData(tile, 0, 0);
  return canvas;
}

// The light of all lit windows on the walls around them, baked until a window goes dark.
export function windowHalo(b) {
  if (b.halo) return b.halo;
  const q = makeCanvas(b.w + HALO * 2, b.h + HALO * 2), g = q.getContext('2d'), p = lightPool(3, HALO);
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.7;
  for (const i of b.lit) g.drawImage(p, (i % b.cols + 0.5) * TILE, ((i / b.cols | 0) + 0.5) * TILE);
  return b.halo = q;
}
export const HALO_MARGIN = HALO;
