// sim/body/ik.js - inverse kinematics: two bones analytically, longer chains by FABRIK.
import { clamp, pt } from './math.js';

// Bones l1, l2 from a toward c; bend (-1..1) picks the side and the depth of the middle joint.
export function solveTwoBone(a, c, l1, l2, bend) {
  let dx = c.x - a.x, dy = c.y - a.y;
  const raw = Math.hypot(dx, dy) || 1e-6;
  const d = clamp(raw, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9995);
  dx /= raw; dy /= raw;
  const ang = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const along = Math.cos(ang) * l1, off = Math.sin(ang) * l1 * bend;
  return {
    mid: pt(a.x + dx * along + dy * off, a.y + dy * along - dx * off),
    end: pt(a.x + dx * d, a.y + dy * d),
  };
}

// Moves the chain in place: pts[0] stays, the last point reaches for the target.
export function solveFabrik(pts, lengths, target, iterations = 8, tol = 0.25) {
  const n = pts.length - 1, bx = pts[0].x, by = pts[0].y;
  const place = (from, to, len) => {
    const dx = to.x - from.x, dy = to.y - from.y, k = len / (Math.hypot(dx, dy) || 1e-6);
    to.x = from.x + dx * k; to.y = from.y + dy * k;
  };
  for (let it = 0; it < iterations; it++) {
    pts[n].x = target.x; pts[n].y = target.y;
    for (let i = n - 1; i >= 0; i--) place(pts[i + 1], pts[i], lengths[i]);
    pts[0].x = bx; pts[0].y = by;
    for (let i = 0; i < n; i++) place(pts[i], pts[i + 1], lengths[i]);
    if (Math.hypot(pts[n].x - target.x, pts[n].y - target.y) < tol) break;
  }
  return pts;
}
