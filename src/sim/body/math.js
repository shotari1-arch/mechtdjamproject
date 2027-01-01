// sim/body/math.js - small numeric helpers of the mech body.
export const PI = Math.PI, TAU = PI * 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapPi = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };
export const mod1 = v => v - Math.floor(v);
export const pt = (x = 0, y = 0) => ({ x, y });

// max(0, z) with a rounded corner of half-width w.
export const softPos = (z, w) => (w < 1e-6 ? Math.max(0, z) : z >= w ? z : z <= -w ? 0 : (z + w) ** 2 / (4 * w));

// Three-harmonic Fourier series q at phase p (0..1).
export function cycle(q, p) {
  let v = q[0];
  for (let n = 1; n <= 3; n++) v += q[2 * n - 1] * Math.cos(TAU * n * p) + q[2 * n] * Math.sin(TAU * n * p);
  return v;
}

// Distance from a point to the segment a-b.
export function segmentDistance(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = clamp(((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1e-6), 0, 1);
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
}
