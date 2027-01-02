// sim/slowTime.js - the slow time of a dash: for a moment everything that is not the mech's own runs at `state.pace`
// (loop.js hands it out). The mech, its shots and its drones keep their time. Values: DASH in data/tuning.js.
import { DASH } from '../data/tuning.js';

const ease = (a, b, t) => { const u = Math.max(0, Math.min(1, t)); return a + (b - a) * u * u * (3 - 2 * u); };

// Starts from whatever pace there is, so a dash in the middle of another one makes no jump.
export function slowTime(state) { state.slow = { t: 0, from: state.pace, ends: false }; }

export function stepSlowTime(state, dt) {
  const s = state.slow;
  if (!s) return;
  const { pace, rampIn, hold, rampOut } = DASH, over = (s.t += dt) - rampIn - hold;
  state.pace = over > 0 ? ease(pace, 1, over / rampOut) : ease(s.from, pace, s.t / rampIn);
  if (over > 0 && !s.ends) { s.ends = true; state.events.push({ type: 'SLOW_END', x: state.mech.x, y: state.mech.y - state.mech.h / 2 }); }
  if (over >= rampOut) { state.pace = 1; state.slow = null; }
}
