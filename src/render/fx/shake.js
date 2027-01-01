// render/fx/shake.js - screen shake as trauma: events add to it, the offset grows with its square, it fades linearly.
import { clamp, lerp } from '../pixel/palette.js';

const DECAY = 1.7, MAX_OFFSET = 20, FREQUENCY = 20;
function noise1(t, seed) {
  const h = n => { const s = Math.sin((n + seed * 57.31) * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const i = Math.floor(t), f = t - i;
  return lerp(h(i), h(i + 1), f * f * (3 - 2 * f));
}
export class Shake {
  constructor() { this.trauma = 0; this.t = 0; }
  add(amount) { this.trauma = clamp(this.trauma + amount, 0, 1); }
  step(h) { this.t += h; this.trauma = Math.max(0, this.trauma - DECAY * h); }
  get offset() {
    const s = this.trauma ** 2 * MAX_OFFSET, t = this.t * FREQUENCY;
    return { x: s * noise1(t, 1), y: s * noise1(t, 2) };
  }
}
