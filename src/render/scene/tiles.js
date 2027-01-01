// render/scene/tiles.js - one building cell as a painted 32 x 32 tile in three states of damage, with torn edges
// where neighbors are gone, and what stands on the roofs.
import { INK, noise, raw, smoothNoise } from '../pixel/palette.js';
import { PICTURES, TOWN } from './pictures.js';

const BRICK = 1, CONCRETE = 2, WINDOW = 3, PLASTER = 4, TANK = 5; // what a cell is made of, for its shards
export const WALLS = [BRICK, CONCRETE, PLASTER]; // by style
const SHEET = ['wall', 'wallb', 'wallc', 'lit', 'litb', 'dark', 'darkb', 'top', 'shop', 'gate', 'boom']; // columns, three states each; a row per style
const ROW_H = 35, LEDGE = 3, PROPS_Y = 105, CORNER = { left: 160, right: 200, w: 5 };
const PROPS = [[0, 30, 34], [40, 26, 12], [80, 15, 40], [120, 24, 17]]; // [x in the sheet, width, height]
const INSIDE = [raw(160, 108, 72), raw(105, 121, 124), raw(108, 127, 113)], REBAR = raw(134, 84, 57);

export const shines = name => name.startsWith('lit') || name === 'shop';
// The tile of a cell from its place and its seed. r counts from the top.
export function tileName(c, r, rows, tank, seed) {
  const h = seed % 101 / 101, k = seed % 89 / 89;
  if (tank) return 'boom';
  if (r === 0) return 'top';
  if (r === rows - 1) return h > 0.5 ? 'shop' : 'gate';
  if (c % 2) return h < 0.4 ? 'wall' : h < 0.68 ? 'wallb' : 'wallc';
  return k > 0.68 ? (h > 0.5 ? 'lit' : 'litb') : h > 0.5 ? 'dark' : 'darkb';
}
export const kindOf = (name, style) => (name === 'boom' ? TANK : /^(lit|dark|shop)/.test(name) ? WINDOW : WALLS[style]);
export const wearOf = health => (health > 0.8 ? 0 : health > 0.4 ? 1 : 2);

// q: { name, style, seed, wear, c, r, cols, damaged, alone, alive(c, r) } -> pixels into out, glow into glow.
// alone: a cell that fell off - torn on every side. damaged: the building has lost something.
export function paintTile(q, out, glow) {
  const { name, style, seed: z, wear, c, r, cols } = q, index = r * cols + c, { w: W, half, px } = TOWN, x0 = (SHEET.indexOf(name) * 3 + wear) * 32, y0 = style * ROW_H + LEDGE;
  const bare = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => !q.alive(c + a, r + b));
  const torn = [0, 1, 2, 3].map(j => q.alone || (q.damaged && !(j === 0 && c === 0) && !(j === 1 && c === cols - 1) && !(j === 2 && r === 0)));
  const bite = (j, w) => 2 + smoothNoise(w / 4 + j * 20, z % 97, index) * 6 + noise(w >> 1, j, z) * 2;
  const corner = !wear && !q.alone && name !== 'shop' && name !== 'gate', left = corner && c === 0, right = corner && c === cols - 1;
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let p = px[(y0 + y) * W + x0 + x], light = px[(y0 + half + y) * W + x0 + x];
    const edge = left && x < CORNER.w ? CORNER.left + x : right && x >= 32 - CORNER.w ? CORNER.right + x - 32 + CORNER.w : -1;
    if (edge >= 0) p = px[(PROPS_Y + y) * W + edge] || p;
    for (let j = 0; j < 4; j++) {
      if (!bare[j] || !torn[j]) continue;
      const d = [x, 31 - x, y, 31 - y][j], w = j < 2 ? y : x, g = bite(j, w);
      if (d < g - 1) {
        const rod = (Math.abs(w - 8 - z % 3) < 1 || Math.abs(w - 23) < 1) && d > g - 6;
        p = rod && p ? REBAR : 0; light = 0;
        if (!rod) break;
      } else if (d < g) { p = p && INK; light = 0; } else if (d < g + 2 && p && p !== INK && !light) p = INSIDE[style];
    }
    out[y * 32 + x] = p; glow[y * 32 + x] = light;
  }
}

// The ledge over the top row and what stands on it, drawn above the building at (x, y) = top left corner of the cell.
export function drawRoof(g, style, seed, x, y, last) {
  const sx = SHEET.indexOf('top') * 96;
  g.drawImage(PICTURES.town, sx, style * ROW_H, 32, LEDGE, x, y - LEDGE, 32, LEDGE);
  if (last || seed % 20 < 9) return;
  const [px, w, h] = PROPS[seed % 4];
  g.drawImage(PICTURES.town, px, PROPS_Y, w, h, x + 4, y - LEDGE - h, w, h);
}
