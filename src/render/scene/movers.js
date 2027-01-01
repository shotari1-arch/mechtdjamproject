// render/scene/movers.js - draws the effects: shards, clouds, projectiles, particles, flashes and fires.
import { RAMPS, SCALE, TAU, clamp, css, lerp, noise } from '../pixel/palette.js';
import { line, ring } from '../pixel/draw.js';
import { FigureBuffer } from '../pixel/figureBuffer.js';
import { cloudSprite, rubbleSprite } from '../pixel/sprites.js';
import { pxX, pxY } from '../space.js';

const R = Math.round, center = (g, k, x, y) => g.drawImage(k, R(x - k.width / 2), R(y - k.height / 2));

export function drawShards(g, o, x0, x1) {
  for (let j = 0; j < o.max; j++) {
    const x = o.x[j] * SCALE;
    if (!o.alive[j] || x < x0 || x > x1) continue;
    center(g, rubbleSprite(o.grain[j] % 5 === 0 ? 5 : o.kind[j], o.r[j] * SCALE, o.angle[j], o.grain[j]), x, o.y[j] * SCALE);
  }
}

// layer: 0 = behind the figures (most dust, half the smoke), 1 = in front, 2 = fire. Opacity becomes the phase of decay.
export function drawClouds(g, o, x0, x1, layer) {
  for (let i = 0; i < o.max; i++) {
    const u = o.t[i] / o.life[i];
    if (!(u < 1) || (layer === 2 ? o.kind[i] !== 2 : (o.kind[i] === 0 ? i % 9 === 0 : i & 1) != layer)) continue;
    const x = o.x[i] * SCALE, r = o.r[i] * SCALE * (o.kind[i] === 2 ? 0.8 : 0.62);
    if (x < x0 - r || x > x1 + r) continue;
    center(g, cloudSprite(o.kind[i], i >> 1, r, lerp(clamp(0.62 - o.alpha[i] * 0.75, 0, 0.6), 1, u)), x, o.y[i] * SCALE);
  }
}

const PLAIN = { rifle: ['#2f86c4', '#84e1ed'], maul: ['#c64f21', '#f2be4c'] };
export function drawProjectiles(g, projectiles, glow) {
  for (const p of projectiles) {
    if (!p.active) continue;
    const n = Math.hypot(p.vx, p.vy) || 1, dx = p.vx / n, dy = p.vy / n, x = pxX(p.x), y = pxY(p.y), ray = (a, b, w, c) => line(g, x - dx * a, y - dy * a, x - dx * b, y - dy * b, w, css(c));
    if (p.kind === 'cannon') { ray(64, 34, 1, '#c64f21'); ray(40, 0, 2, '#e68f35'); ray(22, 0, 3, '#f2be4c'); ray(9, 0, 2, '#fffaeb'); continue; }
    if (PLAIN[p.kind]) { ray(18, 6, 1, PLAIN[p.kind][0]); ray(8, 0, p.kind === 'maul' ? 4 : 2, PLAIN[p.kind][1]); continue; }
    const f = 5 + noise(p.t * 60, p.index) * 6;
    ray(6 + f, 6, 1, '#e46b26'); ray(9, 5, 3, '#f2be4c');
    if (glow) continue;
    line(g, x - dx * 5, y - dy * 5, x + dx * 5, y + dy * 5, 4, '#07080f');
    line(g, x - dx * 4, y - dy * 4, x + dx * 3, y + dy * 3, 2, css('#dfced4'));
    line(g, x + dx * 3, y + dy * 3, x + dx * 4, y + dy * 4, 2, css('#be2e1c'));
  }
}

export function drawParticles(g, list, glow) {
  for (const p of list) {
    const k = 1 - p.t / p.life, x = p.x * SCALE, y = p.y * SCALE;
    if (p.kind) {
      if (glow || k < 0.12) continue;
      ring(g, x, y, p.r * SCALE, p.r * SCALE * (p.kind === 'wave' ? 0.13 : 1), k > 0.6 ? 3 : k > 0.3 ? 2 : 1, css(k > 0.6 ? '#fffaeb' : k > 0.3 ? '#efdc9f' : '#c8b069'), 0, TAU, k < 0.45 ? 5 : 0);
    } else if (p.streak) line(g, x, y, x - p.vx * 0.022, y - p.vy * 0.022, k > 0.7 ? 2 : 1, css(k > 0.7 ? '#fffaeb' : k > 0.4 ? '#f2be4c' : '#e46b26'));
    else if (!glow) center(g, cloudSprite(0, p.t * 9 | 0, p.r * SCALE, 0.35 + 0.6 * (1 - k)), x, y);
  }
}

export function drawFlashes(g, flashes) {
  for (const b of flashes) {
    const u = b.t / 0.22;
    if (u >= 0.45) continue;
    const x = R(b.x * SCALE), y = R(b.y * SCALE), d = b.r * SCALE * 0.55 * (1 - u * 1.6);
    for (const [a, l, w] of [[0, 1, 3], [Math.PI / 2, 0.8, 3], [0.78, 0.5, 1], [2.35, 0.5, 1]]) {
      const c = Math.cos(a) * d * l, s = Math.sin(a) * d * l;
      line(g, x - c, y - s, x + c, y + s, w, css(u < 0.2 ? '#fffaeb' : '#f2be4c'));
    }
  }
}

// Fires: each has its own buffer, redrawn 15 times a second, shared by the picture and the glow layer.
const buffers = new WeakMap();
export function drawFires(g, fires, t, x0, x1, glow) {
  for (const o of fires) {
    const x = o.x * SCALE, frame = t * 15 | 0;
    if (!(o.k > 0.1) || x < x0 - 30 || x > x1 + 30) continue;
    let q = buffers.get(o);
    if (!q) buffers.set(o, q = { B: new FigureBuffer(46, 56), frame: -1 });
    if (q.frame !== frame) {
      q.frame = frame; q.B.clear(); q.B.ox = -23; q.B.oy = -52;
      for (const [d, h, w] of [[-7, 15, 3.6], [7, 18, 4], [0, 28, 5.6]]) q.B.flame(d, 0, d * 0.02 + Math.sin(t * 5 + o.x + d) * 0.12, -1, h * o.k, w * o.k, RAMPS.fire, t + d + o.x);
      q.B.commit(); q.B.commitGlow();
    }
    g.drawImage(glow ? q.B.glowCanvas : q.B.canvas, R(x) - 23, R(o.y * SCALE) - 52);
  }
}
