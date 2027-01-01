// render/scene/shots.js - what flies out of the weapons: streaks, blades, javelins, canisters, rings of air, rockets, and the beam of
// a core. Drawn once into the picture and once into the glow. Shapes: visual.shape in data/projectiles.js.
import { PROJECTILES } from '../../data/projectiles.js';
import { line } from '../pixel/draw.js';
import { TAU, css, noise } from '../pixel/palette.js';
import { pxX, pxY } from '../space.js';

const IN_BARREL = 0.035; // [s] a shot of the mech is still inside the painted barrel
const DARK = '#07080f', WHITE = css('#ffffff'), ICE = css('#84e1ed'), BLUE = css('#37a5cd'), DEEP = css('#2f86c4'), EMBER = css('#e46b26'), GOLD = css('#f2be4c');

// at(a, b): the point a pixels ahead of the shot and b beside it.
const SHAPES = {
  feather(g, at, t, glow) { // a blade that leaves its light behind
    line(g, ...at(-34), ...at(-10), 1, DEEP); line(g, ...at(-20), ...at(-4), 2, BLUE);
    if (!glow) { line(g, ...at(-9), ...at(10), 5, DARK); line(g, ...at(-9), ...at(-14, 4), 3, DARK); }
    line(g, ...at(-8), ...at(9), 3, ICE); line(g, ...at(-8), ...at(-13, 4), 1, ICE); line(g, ...at(-5), ...at(13), 1, WHITE);
  },
  javelin(g, at, t, glow) {
    line(g, ...at(-74), ...at(-26), 1, DEEP); line(g, ...at(-52), ...at(-20), 3, DEEP); line(g, ...at(-40), ...at(-14), 1, ICE);
    if (!glow) { line(g, ...at(-26), ...at(16), 4, DARK); line(g, ...at(8), ...at(20), 6, DARK); line(g, ...at(-25), ...at(12), 2, css('#98a2ae')); }
    for (const s of [-1, 1]) line(g, ...at(8, 3 * s), ...at(22), 2, ICE);
    line(g, ...at(6), ...at(23), 2, WHITE);
  },
  canister(g, at, t, glow) { // it tumbles and trails burning fuel
    const a = t * 11, turn = (u, v) => at(Math.cos(a) * u - Math.sin(a) * v, Math.sin(a) * u + Math.cos(a) * v), f = 8 + noise(t * 60, 3) * 8;
    line(g, ...at(-8 - f), ...at(-6), 2, EMBER); line(g, ...at(-13), ...at(-5), 4, GOLD);
    if (glow) return;
    line(g, ...turn(-6, 0), ...turn(6, 0), 9, DARK); line(g, ...turn(-5, 0), ...turn(5, 0), 6, css('#98a2ae')); line(g, ...turn(0, -3), ...turn(0, 3), 2, EMBER); line(g, ...turn(6, 0), ...turn(8, 0), 3, WHITE);
  },
  vortex(g, at, t) { // rings of air, one behind the other, growing as they go
    const R = 15 + Math.min(13, t * 46);
    for (const [back, k, c, w] of [[22, 0.5, DEEP, 1], [13, 0.72, BLUE, 1], [5, 0.9, ICE, 2], [0, 1, WHITE, 1]]) {
      const n = Math.ceil(R * 5);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU;
        if (back && Math.sin(a * 3 + t * 30 + back) < -0.35) continue; // the swirl
        const [x, y] = at(-back + Math.cos(a) * R * 0.34 * k, Math.sin(a) * R * k);
        g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, w);
      }
    }
    for (let i = 0; i < 5; i++) { const a = t * 26 + i * 1.26, r = R * (0.75 - i * 0.12); line(g, ...at(-4 - i * 7, Math.sin(a) * r), ...at(-10 - i * 7, Math.sin(a - 0.7) * r), 1, i & 1 ? BLUE : ICE); }
  },
};

export function drawProjectiles(g, projectiles, glow) {
  for (const p of projectiles) {
    if (!p.active || (!p.hostile && p.t < IN_BARREL)) continue;
    const n = Math.hypot(p.vx, p.vy) || 1, dx = p.vx / n, dy = p.vy / n, x = pxX(p.x), y = pxY(p.y), ray = (a, b, w, c) => line(g, x - dx * a, y - dy * a, x - dx * b, y - dy * b, w, css(c));
    const { rays, shape } = PROJECTILES[p.kind].visual;
    if (shape) { SHAPES[shape](g, (a, b = 0) => [x + dx * a - dy * b, y + dy * a + dx * b], p.t, glow); continue; }
    if (rays) { for (const q of rays) ray(...q); continue; }
    const f = 5 + noise(p.t * 60, p.index) * 6;
    ray(6 + f, 6, 1, '#e46b26'); ray(9, 5, 3, '#f2be4c');
    if (glow) continue;
    ray(5, -5, 4, DARK); ray(4, -3, 2, '#dfced4'); ray(-3, -4, 2, '#be2e1c');
  }
}

// beam: of the mech, see sim/arsenal.js. from: the place of the core in the picture. It swells, flickers and thins out at its end.
export function drawBeam(g, beam, from, time, glow) {
  if (!beam) return;
  const x0 = from.x, y0 = from.y, x1 = pxX(beam.x1), y1 = pxY(beam.y1), d = Math.hypot(x1 - x0, y1 - y0) || 1, dx = (x1 - x0) / d, dy = (y1 - y0) / d, left = time - beam.t;
  const k = Math.min(1, beam.t * 9, left * 6), pulse = Math.sin(beam.t * 70), W = (11 + pulse * 1.6) * k;
  for (const [w, c] of [[W + 4, DEEP], [W, BLUE], [W * 0.66, ICE], [W * 0.34 + 1, WHITE]]) line(g, x0, y0, x1, y1, Math.max(1, Math.round(w)), c);
  for (let i = 0; i < 2; i++) for (let s = 6; s < d; s += 3) { // two strands wind around it
    const a = s * 0.11 - beam.t * 34 + i * Math.PI, r = (W * 0.5 + 5) * k;
    if (Math.cos(a) < -0.2) continue;
    g.fillStyle = i ? WHITE : ICE; g.fillRect(Math.round(x0 + dx * s - dy * Math.sin(a) * r), Math.round(y0 + dy * s + dx * Math.sin(a) * r), 2, 2);
  }
  for (const [x, y, r] of [[x0, y0, 17], [x1, y1, beam.met ? 15 : 7]]) for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + beam.t * 9, q = r * k * (0.7 + 0.5 * noise(beam.t * 50 + i, r)); line(g, x, y, x + Math.cos(a) * q, y + Math.sin(a) * q, glow ? 2 : 1, i & 1 ? ICE : WHITE); }
}
