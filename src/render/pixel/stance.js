// render/pixel/stance.js - the right arm in a fight: on guard, at work, waiting for its weapon (data/stances.js). Angles in radians as
// the pictures have them: 0 ahead, up is positive. Only reads what it is given; no Canvas.
import { STANCES } from '../../data/stances.js';
import { lerp } from './palette.js';

const RAD = Math.PI / 180, LATE = 1.6; // [s] on guard after the last shot
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), lift = a => wrap(a - 0.7) + 0.7; // an arm goes up the front
// w: 0..1 it has a pose, upper, fore: where its bones point, since: [s] its weapon went off.
export const createStance = () => ({ w: 0, upper: 0, fore: 0, since: 9 });

// used: its weapon goes off now, charging: it is not ready again, guard: there is a fight, aim: [rad].
export function stepStance(g, arms, { used, charging, guard, aim }, h) {
  const all = STANCES[arms];
  g.since = used ? 0 : g.since + h;
  const s = !all ? null : g.since < all.use.time ? all.use : all.charge && charging ? all.charge : guard || charging || g.since < LATE ? all.guard : null;
  g.w = Math.max(0, Math.min(1, g.w + (s ? Math.max(5, s.ease * 0.6) : -3.2) * h));
  if (!s) return;
  const k = g.w < 0.02 + s.ease * 0.6 * h ? 1 : 1 - Math.exp(-s.ease * h), [upper, fore] = s.pose.map(a => a * RAD + (s.aims || 0) * aim);
  g.upper += wrap(upper - g.upper) * k; g.fore += wrap(fore - g.fore) * k;
}
// Turns an arm, whose bones point to `upper` and `fore` now, toward its pose. Returns what to add to both.
export const towards = (g, upper, fore) => { const w = g.w * g.w * (3 - 2 * g.w); return [lerp(0, lift(g.upper - upper), w), lerp(0, lift(g.fore - fore), w)]; };
