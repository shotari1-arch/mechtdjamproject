// render/pixel/damageMarks.js - what each kind of damage does to a part's map: the mark of a hit, and the break
// that finally separates the part. Coordinates and lengths in game pixels of the part's own frame.
import { DAMAGE, HEAT } from '../../data/damage.js';
import { TAU, clamp, noise, smoothNoise } from './palette.js';
import { IMAGES } from './partImages.js';
import { PUSH } from './damageMap.js';

const BRIGHT = 1, INNER = 2, DEEP = 3; // stripped surfaces: bare metal, machinery, darkness
const darken = (map, k, s) => { const v = clamp(s, 0, 1) * 255; if (v > map.soot[k]) map.soot[k] = v; };

// A hole in the middle of a part shows its dark inside; one that reaches the outline takes a bite out of it.
const open = (map, u, v, r) => { for (let a = 0; a < TAU; a += TAU / 12) if (!map.has(u + Math.cos(a) * r, v + Math.sin(a) * r)) return true; return false; };
function hollow(map, k, bite, depth) { if (bite) map.remove(k); else if (depth < 0.4 || noise(k, 4) > 0.3) map.soot[k] = 255; else { map.bare[k] = INNER; map.tv[k] = -70; } }

// A thin line of bare metal scratched through the paint.
function scratch(map, u, v, angle, length) {
  for (let t = 0; t < length; t += 0.4) map.around(u + Math.cos(angle) * t, v + Math.sin(angle) * t, 0.4, k => { if (!map.bare[k]) map.bare[k] = BRIGHT; });
}
// Points of a jagged line from (u, v): each step wanders around the main direction.
function jagged(u, v, angle, length, wild, rng) {
  const out = [[u, v]];
  for (let t = 0; t < length;) {
    const step = 2 + rng() * 3, a = angle + (rng() - 0.5) * wild;
    u += Math.cos(a) * step; v += Math.sin(a) * step; t += step; out.push([u, v]);
  }
  return out;
}
function along(points, each) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1], [c, d] = points[i], n = Math.ceil(Math.hypot(c - a, d - b) / 0.35);
    for (let t = 0; t <= n; t++) each(a + (c - a) * t / n, b + (d - b) * t / n);
  }
}
// A hairline crack: black with a bright lower lip.
function crack(map, points) {
  along(points, (u, v) => map.around(u, v, 0.45, k => { map.soot[k] = 255; }));
  along(points, (u, v) => map.around(u + 0.3, v - 0.7, 0.35, k => { if (map.soot[k] < 250) map.bare[k] = BRIGHT; }));
}
// A tear all the way through: a gap with ragged bare lips.
function tear(map, points, gap = 0.6) {
  along(points, (u, v) => map.around(u, v, gap + 1.9, (k, x, y, d) => {
    if (d < gap) map.remove(k);
    else if (d < gap + 0.9) map.bare[k] = BRIGHT;
    else if (noise(k, 3) > 0.45 && !map.bare[k]) map.bare[k] = INNER;
  }));
}
const through = map => map.HALF * 1.9; // longer than any way through the part
const across = (map, u, v, angle, wild, rng) => tear(map, [...jagged(u, v, angle + Math.PI, through(map), wild, rng).reverse(), ...jagged(u, v, angle, through(map), wild, rng)]);
// The angle that crosses a part the short way.
const shortWay = map => IMAGES[map.id].across ?? (/^(thigh|shin|torso|hips|head|thruster)/.test(map.id) ? 0 : Math.PI / 2);

export const MARKS = {
  bullet(map, { u, v, rng }) {
    const D = DAMAGE.bullet, r = D.hole * (0.85 + rng() * 0.4), bite = open(map, u, v, r + 0.6);
    map.around(u, v, r + D.soot, (k, x, y, d) => {
      if (d < r) hollow(map, k, bite, 0);
      else if (map.soot[k] === 255) return; // the next hole
      else if (d < r + D.rim) { map.bare[k] = BRIGHT; map.tu[k] = x / d * 70; map.tv[k] = y / d * 70; } // a raised crater lip
      else darken(map, k, 0.5 * (1 - (d - r - D.rim) / (D.soot - D.rim)));
    });
    for (let i = 0; i < D.scratches; i++) { const a = rng() * TAU; scratch(map, u + Math.cos(a) * r * 1.6, v + Math.sin(a) * r * 1.6, a, 1 + rng() * 2.4); }
  },
  shell(map, { u, v, rng, now }) {
    const D = DAMAGE.shell, seed = rng() * 99 | 0, edge = a => D.hole * (0.74 + 0.52 * smoothNoise((a + 4) * 1.9, 0, seed)), bite = open(map, u, v, D.hole * 1.1);
    map.around(u, v, D.hole * 1.3 + D.soot, (k, x, y, d) => {
      const a = Math.atan2(y, x), r = edge(a), petal = smoothNoise((a + 4) * 3.4, 5, seed);
      if (d < r) hollow(map, k, bite, d / r);
      else if (d < r + D.rim) { map.bare[k] = petal > 0.5 ? BRIGHT : INNER; map.tu[k] = x / d * 80; map.tv[k] = y / d * 80; map.warm(k, now + D.heat * (1 - (d - r) / D.rim * 0.6)); }
      else darken(map, k, 0.95 * (1 - (d - r - D.rim) / D.soot) * (0.6 + 0.8 * petal));
    });
    for (let i = 0; i < D.cracks; i++) { const a = (i + rng() * 0.8) / D.cracks * TAU, r = edge(a); crack(map, jagged(u + Math.cos(a) * r, v + Math.sin(a) * r, a, 4 + rng() * 6, 1.3, rng)); }
  },
  // from: where the beam was on the part a moment ago.
  laser(map, { u, v, from, now }) {
    const D = DAMAGE.laser, [a, b] = from || [u, v], n = Math.max(1, Math.ceil(Math.hypot(u - a, v - b) / 0.4));
    for (let t = 1; t <= n; t++) map.around(a + (u - a) * t / n, b + (v - b) * t / n, D.halo, (k, x, y, d) => {
      if (d < D.cut) map.remove(k);
      else if (d < D.core) { map.soot[k] = 255; map.warm(k, now + HEAT.span); }
      else { const q = 1 - (d - D.core) / (D.halo - D.core); darken(map, k, 0.85 * q); map.warm(k, now + HEAT.span * 0.45 * q); }
    });
  },
  blast(map, { u, v, rng, now }) {
    const D = DAMAGE.blast, seed = rng() * 99 | 0, bite = open(map, u, v, D.bite);
    map.around(u, v, D.radius, (k, x, y, d) => {
      const n = smoothNoise(x / 2.6 + 50, y / 2.6 + 50, seed), q = 1 - d / D.radius;
      if (d < D.bite * (0.35 + n)) hollow(map, k, bite, d / D.bite);
      else if (d < D.bite * (0.35 + n) + 1.1) map.bare[k] = INNER;
      darken(map, k, q * 1.25 * (0.45 + n * 0.9)); map.tu[k] = (n - 0.5) * 120 * q; map.tv[k] = (smoothNoise(x / 2.6, y / 2.6 + 9, seed) - 0.5) * 120 * q;
      map.warm(k, now + HEAT.span * 0.5 * (q - 0.45 + (n - 0.5) * 0.5));
    });
    for (let i = 0; i < D.cracks; i++) { const a = (i + rng()) / D.cracks * TAU; crack(map, jagged(u + Math.cos(a) * 5, v + Math.sin(a) * 5, a, 6 + rng() * 9, 1.5, rng)); }
    for (let i = 0; i < D.embers; i++) { const a = rng() * TAU, r = 3 + rng() * D.radius * 0.8; map.around(u + Math.cos(a) * r, v + Math.sin(a) * r, 0.7, k => map.warm(k, now + HEAT.span * (0.5 + rng() * 0.9))); }
  },
  // A hole burnt right through, with a molten rim whose metal runs down. down: where the ground is, in the part's frame.
  plasma(map, { u, v, rng, now, down = [0, -1] }) {
    const D = DAMAGE.plasma, seed = rng() * 99 | 0, span = HEAT.span * 1.5, far = D.hole * 1.2 + D.rim + D.soot;
    for (let i = 0; i < D.drips; i++) { // runs of melted metal, hottest at the end
      const side = ((i + rng()) / D.drips - 0.5) * 1.7 * D.hole, length = D.run * (0.4 + rng() * 0.8);
      for (let t = 0; t < length; t += 0.4) map.around(u + down[1] * side + down[0] * (D.hole * 0.7 + t), v - down[0] * side + down[1] * (D.hole * 0.7 + t), t > length - 1.2 ? 1.1 : 0.7, k => { map.soot[k] = 255; map.warm(k, now + span * (0.55 + 0.5 * t / length), 1); });
    }
    map.around(u, v, far, (k, x, y, d) => {
      const r = D.hole * (0.84 + 0.32 * smoothNoise(x / 3 + 50, y / 3 + 50, seed));
      if (d < r) map.remove(k);
      else if (d < r + D.rim) { map.soot[k] = 255; map.bare[k] = 0; map.warm(k, now + span * (1.15 - 0.5 * (d - r) / D.rim), 1); }
      else { const f = 1 - (d - r - D.rim) / (far - r - D.rim); darken(map, k, 0.95 * f); map.warm(k, now + span * 0.4 * f, 1); }
    });
  },
  // Parallel gashes through the paint along (x, y).
  claw(map, { u, v, x, y, rng }) {
    const D = DAMAGE.claw, tilt = (rng() - 0.5) * 1.2, a = Math.atan2(y, x) + tilt, c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < D.gashes; i++) {
      const o = (i - (D.gashes - 1) / 2) * D.gap, length = D.length * (0.7 + rng() * 0.5);
      for (let t = -length / 2; t < length / 2; t += 0.4) {
        const w = 0.9 * (1 - Math.abs(t) / length * 1.6);
        map.around(u + c * t - s * o, v + s * t + c * o, w + 0.7, (k, p, q, d) => { if (d < w) { map.soot[k] = 255; map.bare[k] = 0; } else if (map.soot[k] < 250) map.bare[k] = BRIGHT; });
      }
    }
  },
  // Fire licks up the part and never cuts it: soot, then blistered paint that burns off to the metal, embers in it. The patches
  // belong to the part, so a fire that goes on makes them grow. up: away from the ground, in the part's frame.
  incendiary(map, { u, v, rng, now, down = [0, -1] }) {
    const D = DAMAGE.incendiary, U = u - down[0] * 3, V = v - down[1] * 3;
    map.around(U, V, D.radius * 1.4, (k, x, y, d) => {
      const n = smoothNoise((U + x) / 2.4 + 50, (V + y) / 2.4 + 50, 17), q = 1 - d / (D.radius * (0.6 + 0.8 * smoothNoise((U + x) / 6 + 50, (V + y) / 6 + 50, 23)));
      if (q <= 0) return;
      const burnt = Math.min(map.soot[k] / 255 + q * D.char * (0.3 + n), 0.3 + q * 2); // the edge is only licked, however long it burns
      map.tu[k] = (n - 0.5) * 90 * q;
      if (burnt > 0.9 && n > D.paint) { map.bare[k] = n > D.paint + 0.12 ? BRIGHT : INNER; map.soot[k] = 110; } // the paint is gone here
      else if (!map.bare[k]) darken(map, k, n < 0.34 ? burnt : Math.min(burnt, 0.9));
      if (n > 0.56) map.warm(k, now + HEAT.span * 0.6 * q * n);
    });
    for (let i = 0; i < D.embers; i++) { const a = rng() * TAU, r = rng() * D.radius; map.around(u + Math.cos(a) * r, v + Math.sin(a) * r, 0.7, k => map.warm(k, now + HEAT.span * (0.3 + rng() * 0.6))); }
  },
  // Soot of a blast next door.
  scorch(map, { u, v, rng }) {
    const r = DAMAGE.blast.radius, seed = rng() * 99 | 0;
    map.around(u, v, r, (k, x, y, d) => darken(map, k, (1 - d / r) * 1.3 * (0.4 + smoothNoise(x / 2.6 + 50, y / 2.6 + 50, seed))));
  },
  // (x, y): direction of the blow.
  crush(map, { u, v, x, y, rng }) {
    const D = DAMAGE.crush, r = D.radius;
    map.around(u, v, r * 1.25, (k, a, b, d) => {
      const g = Math.exp(-((d / r * 1.9) ** 2)), slope = g * d / r * 420; // the surface is carried along the blow; its rim tilts toward the middle
      map.du[k] = clamp(map.du[k] - x * D.depth * g * PUSH, -100, 100); map.dv[k] = clamp(map.dv[k] - y * D.depth * g * PUSH, -100, 100);
      map.tu[k] = clamp(map.tu[k] - a / (d || 1) * slope, -110, 110); map.tv[k] = clamp(map.tv[k] - b / (d || 1) * slope, -110, 110);
      darken(map, k, clamp(g * d / r * 2.1, 0, 0.62)); // the folds of the dent
      if (g > 0.35 && noise(k >> 1, 6) > 0.72) map.bare[k] = BRIGHT; // paint flaked off
    });
    for (let i = 0; i < D.cracks; i++) crack(map, jagged(u + x * 2, v + y * 2, Math.atan2(y, x) + (i - (D.cracks - 1) / 2) * 1.1 + (rng() - 0.5) * 0.4, 7 + rng() * 6, 1.1, rng));
    for (let i = 0; i < 4; i++) scratch(map, u + (rng() - 0.5) * 9, v + (rng() - 0.5) * 9, Math.atan2(y, x) + (rng() - 0.5) * 0.5, 2 + rng() * 4);
  },
};

// The last hit. A beam needs no break: it has already gone through. Fire has none: it only burns.
export const BREAKS = {
  bullet(map, { u, v, rng }) { across(map, u, v, shortWay(map) + (rng() - 0.5) * 0.5, 1.9, rng); },
  shell(map, { u, v, rng }) { const a = rng() * TAU; for (let i = 0; i < 3; i++) tear(map, jagged(u, v, a + i / 3 * TAU + (rng() - 0.5) * 0.5, through(map), 1.1, rng)); },
  crush(map, { u, v, x, y, rng }) { across(map, u + x * 2, v + y * 2, shortWay(map) + (rng() - 0.5) * 0.7, 1.3, rng); },
  laser(map, { u, v, rng, now }) {
    const a = shortWay(map) + (rng() - 0.5) * 0.7, c = Math.cos(a) * through(map), s = Math.sin(a) * through(map);
    MARKS.laser(map, { u: u + c, v: v + s, from: [u - c, v - s], now });
  },
  plasma(map, { u, v, rng, now }) { // melts a band out of the part
    const a = shortWay(map) + (rng() - 0.5) * 0.4, c = Math.cos(a), s = Math.sin(a), seed = rng() * 99 | 0, span = HEAT.span * 1.5;
    map.around(u, v, map.HALF * 1.45, (k, x, y) => {
      const t = x * c + y * s, w = Math.abs(-x * s + y * c), r = DAMAGE.plasma.melt * 0.5 * (0.45 + 1.1 * smoothNoise(t / 3 + 50, 0, seed));
      if (w < r) map.remove(k);
      else if (w < r + 4) { map.soot[k] = 255; map.warm(k, now + span * (1.1 - (w - r) * 0.2), 1); }
    });
  },
  claw(map, { u, v, rng }) { across(map, u, v, shortWay(map) + (rng() - 0.5) * 0.8, 1.6, rng); },
  blast(map, { u, v, rng, now }) { // shatters along the borders between random seeds, denser near the blast
    const { edge } = IMAGES[map.id], seeds = [];
    for (let tries = 0; seeds.length < DAMAGE.blast.pieces && tries < 400; tries++) {
      const a = (rng() - 0.5) * edge, b = (rng() - 0.5) * edge;
      if (map.has(a, b) && seeds.every(s => Math.hypot(s[0] - a, s[1] - b) > edge / 7)) seeds.push([a, b]);
    }
    map.around(0, 0, map.HALF * 1.45, (k, x, y) => {
      let near = 1e9, next = 1e9;
      const wx = x + (smoothNoise(x / 3, y / 3, 7) - 0.5) * 4, wy = y + (smoothNoise(x / 3, y / 3, 8) - 0.5) * 4;
      for (const s of seeds) { const d = Math.hypot(wx - s[0], wy - s[1]); if (d < near) { next = near; near = d; } else if (d < next) next = d; }
      if (next - near < 1.1) map.remove(k);
      else if (next - near < 3) { map.bare[k] = next - near < 2 ? INNER : DEEP; if (noise(k, 1) > 0.6) map.warm(k, now + HEAT.span * 0.4 * noise(k, 2)); }
    });
  },
};
