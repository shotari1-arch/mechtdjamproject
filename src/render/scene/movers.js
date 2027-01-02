// render/scene/movers.js - draws the effects: shards, clouds, particles, cuts, flashes and fires.
import { RAMPS, SCALE, TAU, clamp, css, lerp, makeCanvas } from '../pixel/palette.js';
import { line, ring } from '../pixel/draw.js';
import { FigureBuffer } from '../pixel/figureBuffer.js';
import { cloudSprite, rubbleSprite } from '../pixel/sprites.js';

const R = Math.round, center = (g, k, x, y) => g.drawImage(k, R(x - k.width / 2), R(y - k.height / 2));

export function drawShards(g, o, x0, x1) {
  for (let j = 0; j < o.max; j++) {
    const x = o.x[j] * SCALE;
    if (!o.alive[j] || x < x0 || x > x1) continue;
    center(g, rubbleSprite(o.grain[j] % 5 === 0 ? 5 : o.kind[j], o.r[j] * SCALE, o.angle[j], o.grain[j]), x, o.y[j] * SCALE);
  }
}

// layer: 0 = behind the figures (most dust, half the smoke), 1 = in front, 2 = fire and plasma. Opacity becomes the phase of decay.
export function drawClouds(g, o, x0, x1, layer) {
  for (let i = 0; i < o.max; i++) {
    const u = o.t[i] / o.life[i];
    if (!(u < 1) || (o.kind[i] >= 2 || layer === 2 ? o.kind[i] < 2 || layer !== 2 : (o.kind[i] === 0 ? i % 9 === 0 : i & 1) != layer)) continue;
    const x = o.x[i] * SCALE, r = o.r[i] * SCALE * (o.kind[i] >= 2 ? 0.8 : 0.62);
    if (x < x0 - r || x > x1 + r) continue;
    center(g, cloudSprite(o.kind[i], i >> 1, r, lerp(clamp(0.62 - o.alpha[i] * 0.75, 0, 0.6), 1, u)), x, o.y[i] * SCALE);
  }
}

// A star of fire along the barrel: one long ray, two at its sides and two short ones across.
function muzzleStar(g, x, y, { a, size, turn, cold }, k) {
  const colors = (cold ? ['#2f86c4', '#84e1ed', '#ffffff'] : ['#e46b26', '#f2be4c', '#fffaeb']).map(c => css(c)), L = size * SCALE * (0.55 + 0.45 * k);
  colors.forEach((c, i) => { for (const [at, far, wide] of [[0, 1, 5], [0.5 + turn * 0.2, 0.55, 3], [-0.6 + turn * 0.2, 0.5, 3], [1.5, 0.26, 3], [-1.5, 0.26, 3]]) {
    const q = L * far * (1 - i * 0.24), dx = Math.cos(a + at), dy = Math.sin(a + at), w = Math.max(1, Math.round(wide * L / 22 * (1 - i * 0.3)));
    line(g, x, y, x + dx * q * 0.55, y + dy * q * 0.55, w, c); line(g, x + dx * q * 0.5, y + dy * q * 0.5, x + dx * q, y + dy * q, Math.max(1, w - 2), c);
  } });
}

export function drawParticles(g, list, glow) {
  for (const p of list) {
    const k = 1 - p.t / p.life, x = p.x * SCALE, y = p.y * SCALE;
    if (p.kind === 'muzzle') { muzzleStar(g, x, y, p, k); continue; }
    if (p.kind) {
      if (glow || k < 0.12) continue;
      ring(g, x, y, p.r * SCALE, p.r * SCALE * (p.kind === 'wave' ? 0.13 : 1), k > 0.6 ? 3 : k > 0.3 ? 2 : 1, css(p.cold ? (k > 0.6 ? '#ffffff' : k > 0.3 ? '#84e1ed' : '#2f86c4') : k > 0.6 ? '#fffaeb' : k > 0.3 ? '#efdc9f' : '#c8b069'), 0, TAU, k < 0.45 ? 5 : 0);
    } else if (p.thick) line(g, x, y, x - p.vx * 0.03, y - p.vy * 0.03, k > 0.55 ? 3 : 2, css(k > 0.8 ? '#fffaeb' : k > 0.5 ? '#ffd76a' : k > 0.25 ? '#ff8b2e' : '#c64f21'));
    else if (p.streak) line(g, x, y, x - p.vx * 0.022, y - p.vy * 0.022, k > 0.7 ? 2 : 1, css(p.cold ? (k > 0.7 ? '#ffffff' : k > 0.4 ? '#84e1ed' : '#37a5cd') : k > 0.7 ? '#fffaeb' : k > 0.4 ? '#f2be4c' : '#e46b26'));
    else if (!glow) center(g, cloudSprite(0, p.t * 9 | 0, p.r * SCALE, 0.35 + 0.6 * (1 - k)), x, y);
  }
}

// The path of a blade, a crescent that is widest and brightest where the blade is now. A thrust leaves a spear of light.
export function drawCuts(g, cuts, { time, cut, riposte }) {
  const last = cuts.at(-1);
  cuts.forEach((b, i) => {
    const a = cuts[i - 1], k = 1 - b.t / time, colors = b.hot ? riposte : cut, spot = (q, far) => [(q.x + Math.cos(q.a) * far) * SCALE, (q.y + Math.sin(q.a) * far) * SCALE];
    if (!b.sweeps) {
      if (b !== last) return;
      const from = cuts.find(q => q.swing === b.swing), dx = Math.cos(b.a), dy = Math.sin(b.a), [x1, y1] = spot(b, b.far), [x0, y0] = spot(from, b.near), w = (b.heavy ? 11 : 7) * k;
      for (const [size, c] of [[1, colors[2]], [0.6, colors[1]], [0.25, colors[0]]]) for (let n = -w * size; n <= w * size; n++) { const u = 1 - Math.abs(n) / (w * size + 1); line(g, lerp(x1, x0, 0.15 + 0.7 * u * k) - dy * n, lerp(y1, y0, 0.15 + 0.7 * u * k) + dx * n, lerp(x0, x1, 0.55 + 0.5 * u) - dy * n, lerp(y0, y1, 0.55 + 0.5 * u) + dx * n, 1, css(c)); }
      return;
    }
    if (!a || a.swing !== b.swing) return;
    const turn = Math.atan2(Math.sin(b.a - a.a), Math.cos(b.a - a.a)), n = Math.max(1, Math.ceil((Math.abs(turn) * b.far + Math.hypot(b.x - a.x, b.y - a.y)) * SCALE / 1.5)), deep = (b.heavy ? 0.62 : 0.42) * k;
    for (let j = 0; j <= n; j++) {
      const u = j / n, q = { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), a: a.a + turn * u }, at = r => spot(q, lerp(b.far, b.near, r * deep));
      for (const [r0, r1, c] of [[0.35, 1, colors[2]], [0.1, 0.62, colors[1]], [0, 0.26, colors[0]]]) line(g, ...at(r0), ...at(r1), 2, css(c));
    }
  });
}

export function drawFlashes(g, flashes) {
  for (const b of flashes) {
    const u = b.t / 0.22;
    if (u >= 0.45) continue;
    const x = R(b.x * SCALE), y = R(b.y * SCALE), d = b.r * SCALE * 0.55 * (1 - u * 1.6);
    for (const [a, l, w] of [[0, 1, 3], [Math.PI / 2, 0.8, 3], [0.78, 0.5, 1], [2.35, 0.5, 1]]) {
      const c = Math.cos(a) * d * l, s = Math.sin(a) * d * l;
      line(g, x - c, y - s, x + c, y + s, w, css(u < 0.2 ? '#fffaeb' : b.kind === 6 ? '#3fcbe4' : '#f2be4c'));
    }
  }
}

// What is left of enemies: each piece has a small image, renewed when it changes.
const gibImages = new WeakMap();
export function drawGibs(g, glow, gibs, x0, x1) {
  for (const b of gibs) {
    const o = b.items[0];
    if (b.x < x0 - 60 || b.x > x1 + 60) continue;
    let k = gibImages.get(o);
    if (!k) gibImages.set(o, k = { body: makeCanvas(o.w, o.h), hot: makeCanvas(o.w, o.h), version: -1 });
    if (k.version !== o.version) {
      k.version = o.version;
      for (const [canvas, pixels] of [[k.body, o.pixels], [k.hot, o.glow]]) { const q = canvas.getContext('2d'); q.clearRect(0, 0, o.w, o.h); if (pixels) q.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), o.w, o.h), 0, 0); }
    }
    for (const [q, image] of o.glow ? [[g, k.body], [glow, k.hot]] : [[g, k.body]]) {
      q.save(); q.imageSmoothingEnabled = false; q.translate(R(b.x), R(b.y)); q.rotate(b.turn); q.drawImage(image, R(o.x), R(o.y)); q.restore();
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
