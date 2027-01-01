// render/scene/tiles.js - paints one building cell as a 32 x 32 tile: pillar, wall, window, ceiling or fuel tank,
// in one of three building styles, with cracks and torn edges where neighbors are gone.
import { INK, clamp, color, dither, noise, ramp, smoothNoise } from '../pixel/palette.js';

export const PILLAR = 1, WALL = 2, WINDOW = 3, CEILING = 4, TANK = 5;
const STYLES = [
  { wall: ramp('#272b38', '#4d4b57', '#6f6f77', '#8e8777', '#b8bb9b'), pillar: ramp('#231415', '#432c21', '#58432f', '#8e8777', '#b8bb9b'), inside: color('#b1a2a6') },
  { wall: ramp('#131c3f', '#1b3d53', '#37436c', '#56658a', '#879eac'), pillar: ramp('#111523', '#272b38', '#4d4b57', '#68849f', '#aac6d2'), inside: color('#68849f') },
  { wall: ramp('#3f161a', '#5f1c15', '#802318', '#a14e2f', '#d57c60'), pillar: ramp('#231415', '#432c21', '#58432f', '#986941', '#be8f74'), inside: color('#a47476') },
];
const PANE = ramp('#111523', '#131c3f', '#1b3d53', '#2c5c6b', '#619880'), LIT = ramp('#774026', '#bd6e2d', '#e68f35', '#f2be4c', '#efdc9f');
const FUEL = ramp('#3f161a', '#802318', '#be2e1c', '#e46b26', '#f2be4c'), HAZARD = [color('#f2be4c'), color('#231415')], REBAR = color('#a14e2f');

const PAINTERS = {
  [PILLAR](x, y, edge) {
    const u = (x - 15.5) / 16;
    let v = 2.4 + edge - u * 1.4 - u * u * 1.3;
    if (x < 2 || x > 29) v = 0.2;
    if (y === 0) v += 0.8;
    if (y === 31) v -= 1.4;
    if ((x === 7 || x === 8 || x === 23 || x === 24) && (y === 5 || y === 6 || y === 25 || y === 26)) v += y === 5 || y === 25 ? 1.4 : -1.4;
    if (y > 13 && y < 17) v += y === 14 ? 0.7 : -0.7;
    return v;
  },
  [CEILING](x, y) {
    if (y > 14 && y < 26 && x > 6 && x < 25) return y % 3 === 0 ? 0.2 : 1.6;
    return y < 3 ? 3.6 : y === 3 ? 0.1 : y < 9 ? 2.5 : y === 9 ? 0.4 : 1.7;
  },
};
// Surface of a wall: concrete slabs, corrugated panels or bricks.
function wallTone(v, style, x, y, c, r) {
  if (style === 0) {
    if (x === 31 || y === 31) v -= 1.7; else if (x === 0 || y === 0) v += 0.8;
    if ((x === 4 || x === 27) && (y === 4 || y === 27)) v -= 1.5;
  } else if (style === 1) {
    v += [0.7, 0.25, -0.2, -0.85][x & 3];
    if (y === 31 || y === 15) v -= 1.4; else if (y === 0 || y === 16) v += 0.7;
  } else {
    const w = y >> 2, b = (x + (w & 1) * 4) >> 3;
    v += (noise(b + c * 4, w + r * 8, 5) - 0.5) * 1.3;
    if ((y & 3) === 3 || ((x + (w & 1) * 4) & 7) === 7) v = 0.45; else if ((y & 3) === 0) v += 0.5;
  }
  return v;
}
// Window pane at (a, b) inside its 22 x 22 frame: { v, panes?, ink?, glow? }.
function windowTone(a, b, seed, lit, broken) {
  if (a === 0 || a === 21 || b === 0 || b === 21) return { ink: true };
  if (b === 20) return { v: 4 };
  if (a === 1 || a === 20 || b === 1) return { v: b === 1 ? 0.6 : 3.1 };
  if (a === 10 || a === 11) return { v: a === 10 ? 3.1 : 1 };
  if (broken) {
    const d = Math.min(a - 2, 19 - a, b - 2, 19 - b);
    return d < 1 + noise(a >> 1, b >> 1, seed) * 4 ? { v: 3.6, panes: PANE } : { v: 0.3, panes: PANE };
  }
  return lit ? { v: 3.4 - b * 0.07, panes: LIT, glow: true } : { v: 1.1 + b * 0.05 + ((a + b * 1.3 + seed % 9) % 17 < 4 ? 1.5 : 0), panes: PANE };
}
// Fuel tank: a round vessel on the wall with a hazard band and a warning light.
function tankTone(x, y) {
  const u = (x - 15.5) / 12, end = y < 5 ? 5 - y : y > 26 ? y - 26 : 0;
  if (Math.abs(u) > 1 || Math.hypot(u, end / 5) > 1) return null;
  if (Math.hypot(u, end / 5) > 0.9) return { ink: true };
  if (y > 13 && y < 20) return { fixed: HAZARD[((x + y) >> 2) & 1] };
  if (x > 13 && x < 18 && y > 7 && y < 11) return { v: 4, panes: LIT, glow: true };
  return { v: 2.3 - u * 1.5 - u * u * 1.1 + (y === 12 || y === 21 ? -1 : 0), panes: FUEL };
}

// q: { type, style, seed, health, c, r, cols, rows, lit, damaged, alone, alive(c, r) } -> pixels into out, glow into glow.
// alone: a cell that fell off - torn on every side. damaged: the building has lost something.
export function paintTile(q, out, glow) {
  const { type: t, style, seed: z, health, c, r, cols } = q, S = STYLES[style], index = r * cols + c;
  const edge = (c === 0 ? 0.55 : 0) - (c === cols - 1 ? 0.7 : 0), base = t === PILLAR || t === CEILING ? S.pillar : S.wall, broken = t === WINDOW && health < 0.55;
  const bare = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => !q.alive(c + a, r + b));
  const torn = [0, 1, 2, 3].map(j => q.alone || (q.damaged && !(j === 0 && c === 0) && !(j === 1 && c === cols - 1) && !(j === 2 && r === 0)));
  const bite = (j, w) => 2 + smoothNoise(w / 4 + j * 20, z % 97, index) * 6 + noise(w >> 1, j, z) * 2;
  glow.fill(0);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let v = 2.05 + edge + (smoothNoise((c * 32 + x) / 13, (r * 32 + y) / 26, style) - 0.5) * 1.3, colors = base, fixed = 0, shines = false, part = null;
    if (PAINTERS[t]) v = PAINTERS[t](x, y, edge);
    else {
      v = wallTone(v, style, x, y, c, r);
      if (t === WINDOW && x > 4 && x < 27 && y > 4 && y < 27) part = windowTone(x - 5, y - 5, z, q.lit, broken);
      else if (t === WINDOW && y === 27 && x > 3 && x < 28) v = 0.4;
      else if (t === TANK) part = tankTone(x, y);
      if (part) { v = part.v ?? v; colors = part.panes || colors; fixed = part.ink ? INK : part.fixed || 0; shines = part.glow; }
    }
    let p = fixed || colors[clamp(v + dither(x, y) * 0.8 - 0.4 + 0.5, 0, 4) | 0];
    for (let j = 0; j < 4; j++) {
      if (!bare[j]) continue;
      const d = [x, 31 - x, y, 31 - y][j], w = j < 2 ? y : x;
      if (!torn[j]) { if (d === 0) p = INK; continue; }
      const g = bite(j, w);
      if (d < g - 1) {
        const rod = t !== WINDOW && (Math.abs(w - 8 - z % 3) < 1 || Math.abs(w - 23) < 1) && d > g - 6;
        p = rod && p ? REBAR : 0;
        if (!rod) break;
      } else if (d < g) p = p && INK;
      else if (d < g + 2 && p && p !== INK && t !== WINDOW) p = S.inside;
    }
    out[y * 32 + x] = p;
    if (shines && p && p !== INK) glow[y * 32 + x] = p;
  }
  if (health < 0.8) crack(out, glow, z, health, base);
}

function crack(out, glow, z, health, colors) {
  const n = health < 0.3 ? 4 : health < 0.55 ? 3 : 1;
  for (let j = 0; j < n; j++) {
    let x = noise(j, z, 1) * 31, y = j & 1 ? 0 : noise(j, z, 2) * 14, a = (noise(j, z, 3) - 0.5) * 1.8;
    for (let e = 0; e < 26 && y < 31; e++) {
      a = clamp(a + (noise(e, j, z) - 0.5) * 1.5, -1.3, 1.3); x = clamp(x + a, 0, 31); y += 0.8;
      const o = (y | 0) * 32 + (x | 0);
      if (!out[o]) continue;
      out[o] = e & 1 && health < 0.55 ? INK : colors[0]; glow[o] = 0;
      if (x < 30 && out[o + 1] && out[o + 1] !== INK && !glow[o + 1]) out[o + 1] = colors[4];
    }
  }
}
